import type { Forge } from '@tolva/forge';
import { pickedRunnerIds } from '../../../runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import {
  daemonStatusPath,
  readDaemonStatus,
  writeDaemonStatus,
  type DaemonStatus,
} from '../../../runtime/daemon/status-file.ts';
import { cloneUrlOf, originForge } from '../../../runtime/forge/forge.ts';
import { eventRecorder, guardedSink, type EventSink } from '../../../runtime/history/events.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { ownerRegistry } from '../../../runtime/plugins.ts';
import { createAdmit } from './admit.ts';
import { uncoveredCount } from './cases-due.ts';
import { recordCommand } from './command-run.ts';
import { cloneHead, cloneRoot, ensureClone } from './clone.ts';
import { healthState, startHealth } from './health.ts';
import { channelsOf, daemonNotify } from './notifications.ts';
import { runLoop } from './loop.ts';
import { runPass } from './pass.ts';
import { drainDaemon, processAlive, type Drained } from './drain.ts';
import { observeDaemon } from './observe.ts';
import { parseLoops, parsePositive, parseSeconds } from './options.ts';
import { retention } from './retention.ts';
import { createWatch } from './watch.ts';
import {
  proposeClaims,
  recordRuntime,
  releasePolicy,
  repoLimits,
  schedulerPolicy,
} from './repo-config.ts';
import { releaseWork } from './release-due.ts';
import { stopSignal } from '../../../runtime/cli/stop.ts';
import { recordingsPath } from '../../../runtime/recordings/location.ts';
import { pruneRecordings } from '../../../runtime/recordings/prune.ts';

export interface DaemonResult {
  passes: number;
  /** With `--drain`: the daemon asked to drain, and how long it took to exit. */
  drained?: Drained;
}

const defaultInterval = 300;
const defaultPoll = 60;

export interface DaemonDependencies {
  clone(root: string, slug: string, url: string): Promise<string>;
  forgeFor(path: string, env: Record<string, string | undefined>): Promise<Forge>;
  openLog: RunLogOpener;
  /** Writes the status file `operate:status` and `--drain` read. */
  writeStatus(path: string, status: DaemonStatus): Promise<void>;
  /** How notifiers reach the owner's channels; the global fetch when omitted. */
  fetch?: typeof fetch;
}

const defaults: DaemonDependencies = {
  clone: ensureClone,
  forgeFor: originForge,
  openLog: openDefaultRunLog,
  writeStatus: writeDaemonStatus,
};

export const daemonCommand: Command<DaemonResult> = daemonCommandWith(defaults);

export function daemonCommandWith(dependencies: DaemonDependencies): Command<DaemonResult> {
  return {
    name: 'operate:daemon',
    aliases: [],
    scope: 'process',
    summary: 'Review and land pull requests of the configured repositories continuously',
    options: {
      once: { type: 'boolean' },
      interval: { type: 'string' },
      poll: { type: 'string' },
      loops: { type: 'string' },
      jobs: { type: 'string' },
      health: { type: 'string' },
      drain: { type: 'boolean' },
    },
    run: async (ctx) => ({
      result: ctx.values.drain ? await drain(ctx) : await daemon(ctx, dependencies),
      effects: [],
      exitCode: exitCodes.ok,
    }),
    render: renderDaemon,
  };
}

function renderDaemon({ passes, drained }: DaemonResult): string {
  if (!drained) return `Stopped after ${passes} pass(es)`;
  if (drained.pid === null) return 'No daemon is running';
  return `Drained daemon ${drained.pid} in ${Math.round(drained.waitedMs / 1000)}s`;
}

async function drain(ctx: CommandContext): Promise<DaemonResult> {
  const path = daemonStatusPath(ctx.env, ctx.home);
  const stop = stopSignal();
  const drained = await drainDaemon({
    read: () => readDaemonStatus(path),
    signal: (pid) => process.kill(pid, 'SIGTERM'),
    alive: (pid) => !stop.stopping() && processAlive(pid),
    wait: stop.wait,
    now: Date.now,
  });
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
  const channels = channelsOf(ctx.config.owner?.notifications, registry.notifiers);
  const runLog = dependencies.openLog(ctx.env, ctx.home, registry.events);
  const print = (event: Record<string, unknown>) =>
    ctx.print(JSON.stringify({ at: new Date().toISOString(), ...event }));
  const record = guardedSink(
    (event) => runLog.append(event),
    (message) => print({ event: 'error', message }),
  );
  const health = healthState();
  const owner = ctx.config.owner;
  const deps = {
    repositories,
    loops,
    jobs,
    dryRun: ctx.dryRun,
    agentRunners: pickedRunnerIds(ctx, registry.agents),
    clone: (slug: string) => dependencies.clone(root, slug, cloneUrlOf(slug, registry.forges)),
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
      timed(() => ctx.invoke(argv, cwd, { events: record, history: runLog.query })),
    log: (event: Record<string, unknown>) => {
      logEvent(print, record, event);
      if (event.event === 'error') observed.tracker.update({ errors: (health.errors += 1) });
    },
    stopping: stop.stopping,
  };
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
  const admit = observed.tracker.admitting(
    createAdmit(
      {
        read: runLog.query,
        budget: owner?.agents?.budget,
        writes: owner?.writes?.limits,
        machine: owner?.scheduler?.budget,
        quotaReserve: owner?.scheduler?.quota?.reserve,
        now: () => new Date(),
      },
      { record: eventRecorder(record).record, log: deps.log },
    ),
  );
  const recordings = (before: number) => pruneRecordings(recordingsPath(ctx.env, ctx.home), before);
  const retained = { prune: (before: string) => runLog.prune(before), recordings };
  const prune = retention(retained, ctx.config.owner?.runLog?.retentionDays);
  const watch = createWatch({ forgeFor: deps.forgeFor, log: deps.log });
  const passDeps = { ...deps, admit, comments: watch.comments, queueWatch: observed.queueWatch };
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
    sweep: () => {
      const pruned = prune();
      if (pruned) deps.log(pruned);
      return notified(runPass(passDeps));
    },
    triggered: (triggered) => notified(runPass(passDeps, triggered)),
    passed: (count) => {
      const lastPassAt = new Date().toISOString();
      Object.assign(health, { passes: count, lastPassAt, stopping: stop.stopping() });
      observed.tracker.update({ passes: count, lastPassAt });
    },
  });
  await observed.heartbeat.stop({ state: 'stopped' });
  stop.dispose();
  server?.close();
  runLog.close();
  return { passes };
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
