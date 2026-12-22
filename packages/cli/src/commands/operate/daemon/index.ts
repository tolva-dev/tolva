import type { Forge } from '@tolva/forge';
import { pickedRunnerIds } from '@tolva/runtime/agents.ts';
import {
  exitCodes,
  type Command,
  type CommandContext,
  type ExitCode,
} from '@tolva/runtime/cli/command.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import {
  daemonStatusPath,
  readDaemonStatus,
  writeDaemonStatus,
  type DaemonStatus,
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
import { storageSweep, storageTimer } from './storage.ts';
import { commandSpecs } from '../../../command-specs.ts';
import { drainCommand } from './drain-command.ts';
import { startLifecycle, type LifecycleDependencies } from './lifecycle-start.ts';
import { renderDaemon, updateOf, type DaemonResult } from './result.ts';
import { serviceCommand } from './service/command.ts';
import { supervisorOf } from './service/supervisor.ts';
import { execText } from './update/exec.ts';
import { findUpdateFor } from './update/find.ts';
import { relaunch } from './update/relaunch.ts';

export type { DaemonResult } from './result.ts';

const defaultInterval = 300;
const defaultPoll = 60;

export interface DaemonDependencies extends LifecycleDependencies {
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
  findUpdate: (ctx, registry) =>
    findUpdateFor({
      ...{ script: process.argv[1] ?? '', env: ctx.env, home: ctx.home, exec: execText },
      repositories: ctx.config.owner?.repositories ?? [],
      registries: registry.ecosystems.flatMap((ecosystem) => ecosystem.releaseHistories ?? []),
    }),
  relaunch: (plan) => relaunch(plan),
  fatal: process,
};

export const daemonCommand: Command<DaemonResult> = daemonCommandWith(defaults);

export function daemonCommandWith(dependencies: DaemonDependencies): Command<DaemonResult> {
  return {
    ...commandSpecs['operate:daemon'],
    run: async (ctx) => {
      if (ctx.values['install-service'])
        return {
          result: { passes: 0, service: await serviceCommand(ctx) },
          effects: [],
          exitCode: exitCodes.ok,
        };
      const result = ctx.values.drain ? await drainCommand(ctx) : await daemon(ctx, dependencies);
      const timedOut = result.drained?.exited === false;
      const exitCode = result.update ? restarted(ctx, dependencies) : exitCodes.ok;
      return { result, effects: [], exitCode: timedOut ? exitCodes.negative : exitCode };
    },
    render: renderDaemon,
  };
}

/** Starts the daemon that follows a self-update: the same invocation, on the new code. */
function restarted(ctx: CommandContext, dependencies: DaemonDependencies): ExitCode {
  const args = [...process.execArgv, ...process.argv.slice(1)];
  const plan = { supervisor: supervisorOf(ctx.env), execPath: process.execPath, args };
  return dependencies.relaunch?.({ ...plan, cwd: process.cwd(), env: process.env }) ?? exitCodes.ok;
}

async function daemon(
  ctx: CommandContext,
  dependencies: DaemonDependencies,
): Promise<DaemonResult> {
  const setup = await prepare(ctx);
  const lock = await dependencies.lock?.(ctx.env, ctx.home);
  const previous = await readDaemonStatus(daemonStatusPath(ctx.env, ctx.home));
  try {
    const session = openSession(ctx, dependencies, setup);
    const services = await startServices(ctx, dependencies, setup, session);
    return await serve(ctx, dependencies, { setup, session, services, previous });
  } finally {
    await lock?.release();
  }
}

/** The options and configuration, all read before the daemon lock is taken. */
async function prepare(ctx: CommandContext) {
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
  return {
    ...{ loops, jobs, interval, poll, stop, root, port },
    ...{ registry, sources, webhooks, channels },
  };
}

type Setup = Awaited<ReturnType<typeof prepare>>;

/** Opens the run log and starts observing; what every pass of this daemon works with. */
function openSession(ctx: CommandContext, dependencies: DaemonDependencies, setup: Setup) {
  const { loops, jobs, interval, poll, stop, root, registry, sources } = setup;
  const runLog = dependencies.openLog(ctx.env, ctx.home, registry.events);
  const print = (event: Record<string, unknown>) =>
    ctx.print(JSON.stringify({ at: new Date().toISOString(), ...event }));
  const record = guardedSink(
    (event) => runLog.append(event),
    (message) => print({ event: 'error', message }),
  );
  const health = healthState();
  const passEnv = { ...ctx.env, [passFetchedVariable]: '1' };
  const hold = dependencies.holdSubject;
  const deps = {
    repositories: [...sources.keys()],
    loops,
    jobs,
    dryRun: ctx.dryRun,
    agentRunners: pickedRunnerIds(ctx, registry.agents),
    clone: (slug: string) => dependencies.clone(root, slug, sources.get(slug) ?? slug),
    ...(dependencies.pruneRefs && { pruneRefs: dependencies.pruneRefs }),
    forgeFor: async (path: string) =>
      observed.tracked(path, await dependencies.forgeFor(path, ctx.env)),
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
      if (event.event === 'error') observed.tracker.update({ errors: (health.errors += 1) });
    },
    stopping: stop.stopping,
    ...(hold && { holdSubject: (key: string) => hold(key, ctx.env) }),
  };
  const observed = observeDaemon({
    settings: {
      ...{ pid: process.pid, loops, jobs, intervalMs: interval, pollMs: poll },
      supervisor: supervisorOf(ctx.env),
    },
    deadlines: ctx.config.owner?.scheduler?.deadlines,
    stopping: stop.stopping,
    write: (status) => dependencies.writeStatus(daemonStatusPath(ctx.env, ctx.home), status),
    record: eventRecorder(record).record,
    log: deps.log,
  });
  return { runLog, record, health, deps, observed };
}

type Session = ReturnType<typeof openSession>;

/** The servers, admission, upkeep, watch, and notifications the loop runs with. */
async function startServices(
  ctx: CommandContext,
  dependencies: DaemonDependencies,
  setup: Setup,
  { runLog, record, health, deps, observed }: Session,
) {
  const { interval, poll, stop, port, webhooks, channels } = setup;
  const owner = ctx.config.owner;
  const server =
    port > 0 ? await startHealth(port, health, interval, observed.tracker.snapshot) : undefined;
  const admit = observed.tracker.admitting(
    createAdmit(
      {
        read: runLog.query,
        budget: owner?.agents?.budget,
        writes: owner?.writes?.limits,
        machine: owner?.scheduler?.budget,
        quotaReserve: owner?.scheduler?.quota?.reserve,
        subscription: owner?.agents?.limits?.subscription,
        now: () => new Date(),
      },
      { record: eventRecorder(record).record, log: deps.log },
    ),
  );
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
  return { server, prune, storage, watch, hooks, passDeps, notified };
}

interface Started {
  setup: Setup;
  session: Session;
  services: Awaited<ReturnType<typeof startServices>>;
  previous: DaemonStatus | undefined;
}

/** Runs passes until the daemon stops, then shuts down what it started. */
async function serve(
  ctx: CommandContext,
  dependencies: DaemonDependencies,
  { setup, session, services, previous }: Started,
): Promise<DaemonResult> {
  const { interval, poll, stop, registry } = setup;
  const { runLog, record, health, deps, observed } = session;
  const { server, prune, storage, watch, hooks, passDeps, notified } = services;
  const lifecycle = await startLifecycle(ctx, registry, dependencies, {
    ...{ previous, read: runLog.query, record: eventRecorder(record).record, log: deps.log },
    ...{ stop, tracker: observed.tracker, notify: () => notified(Promise.resolve()) },
  });
  const stopStorage = storageTimer(storage);
  const passes = await runLoop({
    once: Boolean(ctx.values.once),
    intervalMs: interval,
    pollMs: poll,
    stopping: stop.stopping,
    wait: stop.wait,
    watch,
    sweep: async () => {
      await lifecycle.check();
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
  }).finally(() => {
    stopStorage();
    lifecycle.dispose();
  });
  const exit = await lifecycle.finish();
  await observed.heartbeat.stop({ state: 'stopped' });
  const stuck = observed.tracker.snapshot().stuck;
  if (stuck.length > 0) {
    deps.log({ event: 'stopped', stuck });
    dependencies.abandon?.();
  }
  stop.dispose();
  server?.close();
  hooks?.close();
  runLog.close();
  return {
    passes,
    ...(stuck.length > 0 && { stuck }),
    ...updateOf(exit),
  };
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
