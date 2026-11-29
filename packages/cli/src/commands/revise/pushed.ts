import type { Agent } from '@tolva/agents';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import { pickAgents } from '../../agents.ts';
import { exitCodes, type CommandContext, type ExitCode } from '../../command.ts';
import { needsHumanLabel } from '../land/index.ts';
import { originOf } from '../verify/origin.ts';
import { pushRepair, type PushMode } from './push.ts';

export interface PushedResult {
  result: { number: number; head: string; repair: string; reason: string };
  effects: { kind: string; target: string; applied: boolean; ref?: string }[];
  exitCode: ExitCode;
}

export const reviseMarker = (head: string) => `<!-- tolva:revise ${head} -->`;
const defaultPush = ['build', 'improve'];
const defaultAttempts = 3;

export type RepairAgent = (ctx: CommandContext) => Agent | undefined;

export const defaultRepairAgent: RepairAgent = (ctx) => {
  try {
    return pickAgents(ctx.config.owner?.agents?.order, ctx.system).reviewer;
  } catch {
    return undefined;
  }
};

export async function pushedRevise(
  ctx: CommandContext,
  forge: Forge,
  pull: PullRequestDetails,
  repairAgent: RepairAgent = defaultRepairAgent,
) {
  const settings = ctx.config.repo?.revise ?? {};
  const sameRepository = pull.headRepo === `${forge.repo.owner}/${forge.repo.name}`;
  if (!(settings.push ?? defaultPush).includes(originOf(pull)) || !sameRepository) return undefined;
  const say = (
    repair: string,
    reason: string,
    exitCode: ExitCode = exitCodes.ok,
    effects: PushedResult['effects'] = [],
  ) =>
    ({
      result: { number: pull.number, head: pull.headSha, repair, reason },
      effects,
      exitCode,
    }) satisfies PushedResult;
  const comments = await forge.comments(pull.number);
  if (comments.some((comment) => comment.includes(reviseMarker(pull.headSha))))
    return say('none', 'already revised this head');
  if (
    comments.filter((comment) => comment.includes('<!-- tolva:revise ')).length >=
    (settings.attempts ?? defaultAttempts)
  ) {
    if (!ctx.dryRun)
      await escalate(
        forge,
        pull.number,
        'tolva gave up revising this pull request after repeated attempts.',
      );
    return say('escalate', 'attempt limit reached', exitCodes.waiting);
  }
  const mode = await modeFor(forge, pull);
  if (!mode) return say('none', 'nothing to repair');
  if (mode === 'fix' && !settings.fix?.length && !settings.test) {
    return say('none', 'neither revise.fix nor revise.test is configured');
  }
  if (ctx.dryRun)
    return say('push', `would ${mode}`, exitCodes.waiting, [
      { kind: 'push', target: pull.headRef, applied: false },
    ]);
  const outcome = await pushRepair(ctx.cwd, pull, mode, {
    fix: settings.fix ?? [],
    lockfile: settings.lockfile,
    test: settings.test,
    agent: repairAgent(ctx),
  });
  await forge.comment(
    pull.number,
    `tolva revise (${mode}): ${outcome.detail}.\n\n${reviseMarker(pull.headSha)}`,
  );
  if (outcome.outcome === 'conflict')
    await escalate(forge, pull.number, `tolva could not resolve the conflict: ${outcome.detail}.`);
  const effects = outcome.sha
    ? [{ kind: 'push', target: pull.headRef, applied: true, ref: outcome.sha }]
    : [];
  return say(
    outcome.outcome === 'pushed' ? 'push' : outcome.outcome,
    outcome.detail,
    exitCodes.waiting,
    effects,
  );
}

async function modeFor(forge: Forge, pull: PullRequestDetails): Promise<PushMode | undefined> {
  if (pull.mergeableState === 'dirty') return 'merge';
  const checks = await forge.checks(pull.headSha);
  return checks.some((check) => check.name !== 'tolva/review' && check.conclusion === 'failure')
    ? 'fix'
    : undefined;
}

async function escalate(forge: Forge, number: number, message: string) {
  await forge.addLabels(number, [needsHumanLabel]);
  await forge.upsertComment(number, '<!-- tolva:revise-escalation -->', message);
}
