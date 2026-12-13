import { workSubjectText } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { pickedRunnerIds } from '@tolva/runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import {
  daemonStatusPath,
  readDaemonStatus,
  writeDaemonStatus,
  type DaemonStatus,
  type RunningItem,
} from '@tolva/runtime/daemon/status-file.ts';
import { originForge } from '@tolva/runtime/forge/forge.ts';
import { repositorySource } from '@tolva/runtime/forge/repositories.ts';
import { eventRecorder, guardedSink, type EventSink } from '@tolva/runtime/history/events.ts';
import { openDefaultRunLog, type RunLogOpener } from '@tolva/runtime/history/run-log.ts';
import { ownerRegistry } from '@tolva/runtime/plugins.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import { createAdmit } from './admit.ts';
import { uncoveredCount } from './cases-due.ts';
import { recordCommand } from './command-run.ts';
import { cloneHead, cloneRoot, ensureClone } from './clone.ts';
import { pruneCloneRefs } from './refs.ts';
import { daemonLockPath, lockDaemon } from '@tolva/runtime/daemon/daemon-lock.ts';
import type { HeldLock } from '@tolva/runtime/locks/lock-file.ts';
import { passFetchedVariable } from '@tolva/runtime/git/fetch.ts';
import { holdSubject, type Release } from '@tolva/runtime/locks/subject.ts';
import { releasePluginRevisions } from '@tolva/runtime/plugin-revision/materialize.ts';
import { healthState, startHealth } from './health.ts';
import { channelsOf, daemonNotify } from './notifications.ts';
import { runLoop } from './loop.ts';
import { runPass } from './pass.ts';
import { defaultDrainTimeoutMs, drainDaemon, type Drained } from './drain.ts';
import { processAlive } from '@tolva/runtime/daemon/process.ts';
import { observeDaemon } from './observe.ts';
import { parseLoops, parsePositive, parseSeconds } from './options.ts';
import { retention } from './retention.ts';
import { settledItems } from './settled.ts';
import { createWatch } from './watch.ts';
import { listenForWebhooks, webhookIntakes } from './webhook-intakes.ts';
import {
  proposeClaims,
  recordRuntime,
  releasePolicy,
  repoLimits,
  schedulerPolicy,
} from './repo-config.ts';
import { releaseWork } from './release-due.ts';
import { stopSignal } from '@tolva/runtime/cli/stop.ts';
import { storageSweep } from './storage.ts';
import { commandSpecs } from '../../../command-specs.ts';

export interface DaemonResult {
  passes: number;
  /** With `--drain`: the daemon asked to drain, how long it took, and what it left stuck. */
  drained?: Drained;
  /** Items reported stuck that had not settled when the daemon stopped; it exits without them. */
  stuck?: RunningItem[];
}

const defaultInterval = 300;
const defaultPoll = 60;

export interface DaemonDependencies {
  clone(root: string, slug: string, url: string): Promise<string>;
  /** Takes the daemon lock, so only one daemon runs; none is taken without it. */
  lock?(env: Record<string, string | undefined>, home: string): Promise<HeldLock>;
  /** Holds a subject's lock while its item runs (`holdSubject`); items run unlocked without it. */
  holdSubject?(key: string, env: Record<string, string | undefined>): Promise<Release>;
  /** Removes refs and branches no open pull request needs from a clone; nothing without it. */
  pruneRefs?(path: string, open: readonly number[]): Promise<string[]>;
  forgeFor(path: string, env: Record<string, string | undefined>): Promise<Forge>;
  openLog: RunLogOpener;
  /** Writes the status file `operate:status` and `--drain` read. */
  writeStatus(path: string, status: DaemonStatus): Promise<void>;
  /** Ends the process even though stuck items still run in it; a bounded exit, not a hang. */
  abandon?(): void;
  /** How notifiers reach the owner's channels; the global fetch when omitted. */
  fetch?: typeof fetch;
}

const defaults: DaemonDependencies = {
  clone: ensureClone,
  lock: (env, home) => lockDaemon(daemonLockPath(env, home)),
  pruneRefs: pruneCloneRefs,
  holdSubject,
  forgeFor: originForge,
  openLog: openDefaultRunLog,
  writeStatus: writeDaemonStatus,
  abandon: () => setTimeout(() => process.exit(), 5000).unref(),
};

export const daemonCommand: Command<DaemonResult> = daemonCommandWith(defaults);

export function daemonCommandWith(dependencies: DaemonDependencies): Command<DaemonResult> {
  return {
    ...commandSpecs['operate:daemon'],
    run: async (ctx) => {
      const result = ctx.values.drain ? await drain(ctx) : await daemon(ctx, dependencies);
      const timedOut = result.drained?.exited === false;
      return { result, effects: [], exitCode: timedOut ? exitCodes.negative : exitCodes.ok };
    },
    render: renderDaemon,
  };
}

function renderDaemon({ passes, drained, stuck = [] }: DaemonResult): string {
  const left = (items: RunningItem[]) =>
    items.length === 0 ? '' : `; stuck: ${items.map(itemText).join(', ')}`;
  if (!drained) return `Stopped after ${passes} pass(es)${left(stuck)}`;
  if (drained.pid === null) return 'No daemon is running';
  const seconds = Math.round(drained.waitedMs / 1000);
  const how = drained.exited ? 'Drained daemon' : 'Gave up waiting for daemon';
  return `${how} ${drained.pid} after ${seconds}s${left(drained.stuck)}`;
}

function itemText(item: RunningItem): string {
  return `${item.kind} ${workSubjectText(item.repo, item.subject)}`;
}

async function drain(ctx: CommandContext): Promise<DaemonResult> {
  const path = daemonStatusPath(ctx.env, ctx.home);
  const stop = stopSignal();
  const timeout = parseSeconds('timeout', ctx.values.timeout, defaultDrainTimeoutMs / 1000);
  const drained = await drainDaemon(
    {
      read: () => readDaemonStatus(path),
      signal: (pid) => process.kill(pid, 'SIGTERM'),
      alive: (pid) => !stop.stopping() && processAlive(pid),
      wait: stop.wait,
      now: Date.now,
    },
    timeout * 1000,
  );
  stop.dispose();
  return { passes: 0, drained };
}

async function daemon(
  ctx: CommandContext,
  dependencies: DaemonDependencies,
): Promise<DaemonResult> {
  const repositories = ctx.config.owner?.repositories ?? [];
  if (repositories.length === 0)
    throw new CliError('no repositories in the owner configuration (~/.config/tolva/config.yml)');
  const loops = parseLoops(ctx.values.loops);
  const jobs = parsePositive('jobs', ctx.values.jobs, 1);
  const interval = Number(ctx.values.interval ?? defaultInterval) * 1000;
  const poll = parseSeconds('poll', ctx.values.poll, defaultPoll) * 1000;
  const stop = stopSignal();
  const root = cloneRoot(ctx.env, ctx.home);
  const port = parsePositive('health', ctx.values.health, 0);
  const registry = await ownerRegistry(ctx);
  const sources = cloneSources(repositories, registry.forges);
  const webhooks = await webhookIntakes(ctx, registry.forges);
  const channels = channelsOf(ctx.config.owner?.notifications, registry.notifiers);
  const lock = await dependencies.lock?.(ctx.env, ctx.home);
  try {
    return await serveDaemon(ctx, dependencies, {
      ...{ loops, jobs, interval, poll, port, stop, root },
      ...{ registry, sources, webhooks, channels },
    });
  } finally {
    await lock?.release();
  }
}

interface DaemonSetup {
  loops: ReturnType<typeof parseLoops>;
  jobs: number;
  interval: number;
  poll: number;
  port: number;
  stop: ReturnType<typeof stopSignal>;
  root: string;
  registry: Awaited<ReturnType<typeof ownerRegistry>>;
  sources: Map<string, string>;
  webhooks: Awaited<ReturnType<typeof webhookIntakes>>;
  channels: ReturnType<typeof channelsOf>;
}

type RunLog = ReturnType<RunLogOpener>;
type Print = (event: Record<string, unknown>) => void;
type Observed = ReturnType<typeof observeDaemon>;

/** Runs the passes under the daemon lock, then stops what the daemon started. */
async function serveDaemon(
  ctx: CommandContext,
  dependencies: DaemonDependencies,
  setup: DaemonSetup,
): Promise<DaemonResult> {
  const { loops, jobs, interval, poll, port, stop, registry, webhooks, channels } = setup;
  const runLog = dependencies.openLog(ctx.env, ctx.home, registry.events);
  const { print, record } = runLogSinks(ctx, runLog);
  const health = healthState();
  const owner = ctx.config.owner;
  const deps = passDependencies(ctx, dependencies, {
    ...{ setup, runLog, record, print, health },
    observing: () => observed,
  });
  const observed = observeDaemon({
    settings: { pid: process.pid, loops, jobs, intervalMs: interval, pollMs: poll },
    deadlines: owner?.scheduler?.deadlines,
    stopping: stop.stopping,
    write: (status) => dependencies.writeStatus(daemonStatusPath(ctx.env, ctx.home), status),
    record: eventRecorder(record).record,
    log: deps.log,
  });
  const server =
    port > 0 ? await startHealth(port, health, interval, observed.tracker.snapshot) : undefined;
  const admit = observed.tracker.admitting(daemonAdmit(ctx, runLog, record, deps.log));
  const retained = { prune: (before: string) => runLog.prune(before) };
  const prune = retention(retained, ctx.config.owner?.runLog?.retentionDays);
  const storage = storageSweep({
    ...{ env: ctx.env, home: ctx.home, owner },
    ...{ record: eventRecorder(record).record, log: deps.log },
  });
  const watch = createWatch({ forgeFor: deps.forgeFor, log: deps.log, wake: stop.nudge });
  const hooks = await listenForWebhooks(webhooks, watch.receive, deps.log);
  const passDeps = {
    ...{ ...deps, admit, comments: watch.comments },
    ...{ queueWatch: observed.queueWatch, reserved: observed.reserved },
    ...((poll > 0 || webhooks) && { settled: settledItems() }),
  };
  const notified = daemonNotify({
    config: ctx.config.owner?.notifications,
    channels,
    ...{ read: runLog.query, record: eventRecorder(record).record, log: deps.log },
    ...{ dryRun: ctx.dryRun, fetch: dependencies.fetch ?? fetch },
  });
  const passes = await runLoop({
    once: Boolean(ctx.values.once),
    intervalMs: interval,
    pollMs: poll,
    stopping: stop.stopping,
    wait: stop.wait,
    watch,
    sweep: async () => {
      const pruned = prune();
      if (pruned) deps.log(pruned);
      await storage();
      const swept = await notified(runPass(passDeps));
      releaseWhenIdle(observed.tracker.snapshot());
      return swept;
    },
    triggered: (triggered) => notified(runPass(passDeps, triggered)),
    passed: (count) => {
      const lastPassAt = new Date().toISOString();
      Object.assign(health, { passes: count, lastPassAt, stopping: stop.stopping() });
      observed.tracker.update({ passes: count, lastPassAt });
    },
  });
  const stuck = await stopDaemon(dependencies, observed, deps.log, { stop, server, hooks, runLog });
  return { passes, ...(stuck.length > 0 && { stuck }) };
}

/** Prints each event as a JSON line, and records events to the run log, printing what fails. */
function runLogSinks(ctx: CommandContext, runLog: RunLog): { print: Print; record: EventSink } {
  const print: Print = (event) =>
    ctx.print(JSON.stringify({ at: new Date().toISOString(), ...event }));
  const record = guardedSink(
    (event) => runLog.append(event),
    (message) => print({ event: 'error', message }),
  );
  return { print, record };
}

/** Stops the heartbeat and what the daemon started; items still stuck are left to `abandon`. */
async function stopDaemon(
  dependencies: DaemonDependencies,
  observed: Observed,
  log: Print,
  started: {
    stop: DaemonSetup['stop'];
    server: Awaited<ReturnType<typeof startHealth>> | undefined;
    hooks: Awaited<ReturnType<typeof listenForWebhooks>>;
    runLog: RunLog;
  },
) {
  await observed.heartbeat.stop({ state: 'stopped' });
  const stuck = observed.tracker.snapshot().stuck;
  if (stuck.length > 0) {
    log({ event: 'stopped', stuck });
    dependencies.abandon?.();
  }
  started.stop.dispose();
  started.server?.close();
  started.hooks?.close();
  started.runLog.close();
  return stuck;
}

/** What each pass reads and runs with; `observing` reaches the observer, built after these. */
function passDependencies(
  ctx: CommandContext,
  dependencies: DaemonDependencies,
  run: {
    setup: DaemonSetup;
    runLog: RunLog;
    record: EventSink;
    print: Print;
    health: ReturnType<typeof healthState>;
    observing: () => Observed;
  },
) {
  const { setup, runLog, record, print, health, observing } = run;
  const { loops, jobs, stop, root, registry, sources } = setup;
  const passEnv = { ...ctx.env, [passFetchedVariable]: '1' };
  const hold = dependencies.holdSubject;
  return {
    repositories: [...sources.keys()],
    loops,
    jobs,
    dryRun: ctx.dryRun,
    agentRunners: pickedRunnerIds(ctx, registry.agents),
    clone: (slug: string) => dependencies.clone(root, slug, sources.get(slug) ?? slug),
    ...(dependencies.pruneRefs && { pruneRefs: dependencies.pruneRefs }),
    forgeFor: async (path: string) =>
      observing().tracked(path, await dependencies.forgeFor(path, ctx.env)),
    readPolicy: schedulerPolicy,
    readLimits: repoLimits,
    ...(loops.includes('record') && {
      readRecordRuntime: (path: string) => recordRuntime(path, ctx.config.owner),
    }),
    decisions: loops.includes('decisions'),
    triage: loops.includes('triage'),
    build: loops.includes('build'),
    ...(loops.includes('cases') && {
      readUncovered: uncoveredCount,
      readProposeClaims: proposeClaims,
    }),
    ...(loops.includes('release') && {
      readRelease: async (path: string, forge: Forge) =>
        releaseWork(path, forge, {
          policy: await releasePolicy(path),
          ecosystems: registry.ecosystems,
        }),
    }),
    readHead: cloneHead,
    topics: registry.topics,
    read: runLog.query,
    runCommand: (argv: string[], cwd: string) =>
      timed(() => ctx.invoke(argv, cwd, { events: record, history: runLog.query, env: passEnv })),
    log: (event: Record<string, unknown>) => {
      logEvent(print, record, event);
      if (event.event === 'error') observing().tracker.update({ errors: (health.errors += 1) });
    },
    stopping: stop.stopping,
    ...(hold && { holdSubject: (key: string) => hold(key, ctx.env) }),
  };
}

/** Admits work within the owner's agent, write, machine, and quota budgets. */
function daemonAdmit(ctx: CommandContext, runLog: RunLog, record: EventSink, log: Print) {
  const owner = ctx.config.owner;
  return createAdmit(
    {
      read: runLog.query,
      budget: owner?.agents?.budget,
      writes: owner?.writes?.limits,
      machine: owner?.scheduler?.budget,
      quotaReserve: owner?.scheduler?.quota?.reserve,
      subscription: owner?.agents?.limits?.subscription,
      now: () => new Date(),
    },
    { record: eventRecorder(record).record, log },
  );
}

/** Plugin revisions materialized for the pass are released once no item still runs. */
function releaseWhenIdle({ running, stuck }: Pick<DaemonStatus, 'running' | 'stuck'>): void {
  if (running.length === 0 && stuck.length === 0) releasePluginRevisions();
}

function logEvent(
  print: (event: Record<string, unknown>) => void,
  record: EventSink,
  event: Record<string, unknown>,
) {
  print(event);
  if (event.event === 'command') recordCommand(record, event);
}

async function timed<T extends object>(
  running: () => Promise<T>,
): Promise<T & { durationMs: number }> {
  const started = Date.now();
  return { ...(await running()), durationMs: Date.now() - started };
}

/** Each configured repository's slug and where it is cloned from, read before the first sweep. */
function cloneSources(entries: readonly string[], forges: Registry['forges']): Map<string, string> {
  return new Map(
    entries.map((entry) => repositorySource(entry, forges)).map(({ slug, url }) => [slug, url]),
  );
}
