import type { Forge } from '@tolva/forge';
import { pickedRunnerIds } from '../../../runtime/agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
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
import { runPass, type Loop } from './pass.ts';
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
}

const knownLoops: Loop[] = [
  'record',
  'review',
  'revise',
  'land',
  'learn',
  'improve',
  'decisions',
  'triage',
  'build',
  'cases',
  'promote',
  'release',
];
const defaultLoops: Loop[] = ['record', 'review', 'revise', 'land'];
const defaultInterval = 300;
const defaultPoll = 60;

export interface DaemonDependencies {
  clone(root: string, slug: string, url: string): Promise<string>;
  forgeFor(path: string, env: Record<string, string | undefined>): Promise<Forge>;
  openLog: RunLogOpener;
  /** How notifiers reach the owner's channels; the global fetch when omitted. */
  fetch?: typeof fetch;
}

const defaults: DaemonDependencies = {
  clone: ensureClone,
  forgeFor: originForge,
  openLog: openDefaultRunLog,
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
    },
    run: async (ctx) => ({
      result: await daemon(ctx, dependencies),
      effects: [],
      exitCode: exitCodes.ok,
    }),
    render: ({ passes }) => `Stopped after ${passes} pass(es)`,
  };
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
  const server = port > 0 ? await startHealth(port, health, interval) : undefined;
  const deps = {
    repositories,
    loops,
    jobs,
    dryRun: ctx.dryRun,
    agentRunners: pickedRunnerIds(ctx, registry.agents),
    clone: (slug: string) => dependencies.clone(root, slug, cloneUrlOf(slug, registry.forges)),
    forgeFor: (path: string) => dependencies.forgeFor(path, ctx.env),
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
      if (event.event === 'error') health.errors += 1;
      logEvent(print, record, event);
    },
    stopping: stop.stopping,
  };
  const admit = createAdmit(
    {
      read: runLog.query,
      budget: ctx.config.owner?.agents?.budget,
      writes: ctx.config.owner?.writes?.limits,
      machine: ctx.config.owner?.scheduler?.budget,
      now: () => new Date(),
    },
    { record: eventRecorder(record).record, log: deps.log },
  );
  const recordings = (before: number) => pruneRecordings(recordingsPath(ctx.env, ctx.home), before);
  const retained = { prune: (before: string) => runLog.prune(before), recordings };
  const prune = retention(retained, ctx.config.owner?.runLog?.retentionDays);
  const watch = createWatch({ forgeFor: deps.forgeFor, log: deps.log });
  const passDeps = { ...deps, admit, comments: watch.comments };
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
    passed: (count) =>
      Object.assign(health, {
        passes: count,
        lastPassAt: new Date().toISOString(),
        stopping: stop.stopping(),
      }),
  });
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

function parsePositive(name: string, value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1)
    throw new CliError(`--${name} must be a positive integer`);
  return number;
}

function parseSeconds(name: string, value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0)
    throw new CliError(`--${name} must be a number of seconds, 0 or more`);
  return number;
}

function parseLoops(value: unknown): Loop[] {
  const loops = (typeof value === 'string' ? value : defaultLoops.join(','))
    .split(',')
    .map((loop) => loop.trim());
  const unknown = loops.filter((loop) => !knownLoops.includes(loop as Loop));
  if (unknown.length > 0)
    throw new CliError(`unknown loops: ${unknown.join(', ')}; use ${knownLoops.join(', ')}`);
  return loops as Loop[];
}
