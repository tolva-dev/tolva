import { areasOf, decideLand, updateTypeOf, type LandRule } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { basePolicy } from '../../policy.ts';
import { originForge } from '../../forge.ts';
import { originOf } from '../verify/origin.ts';
import { nextStep, type LandStep } from './steps.ts';
import { heldBy } from '../../hold.ts';

export interface LandResult {
  number: number;
  head: string;
  step: LandStep;
  rule: number | null;
  merged?: string;
  error?: string;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export const needsHumanLabel = 'tolva:needs-human';
const marker = '<!-- tolva:land -->';

export function landCommand(forgeFor: ForgeFactory = originForge) {
  const command: Command<LandResult> = {
    name: 'stage:land',
    aliases: ['land'],
    scope: 'github',
    summary: 'Merge a pull request verified on its current base, as the land rules allow',
    options: {},
    run: (ctx) => land(ctx, forgeFor),
    render: renderLand,
  };
  return command;
}

async function land(context: CommandContext, forgeFor: ForgeFactory) {
  const number = Number(context.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:land <pull request number>');
  const forge = await forgeFor(context.cwd, context.env);
  const pull = await forge.pullRequest(number);
  const held = await heldBy(forge);
  if (held) {
    const result = {
      number,
      head: pull.headSha,
      step: { state: 'held' as const, reason: held },
      rule: null,
    };
    return { result, effects: [], exitCode: exitCodes.waiting };
  }
  const ctx = await basePolicy(context, pull.baseRef);
  const verified = (await forge.checks(pull.headSha)).some(
    (c) => c.name === 'tolva/verify' && c.conclusion === 'success',
  );
  const facts = await factsOf(pull, forge, ctx.config.repo?.areas);
  const rules = [...(ctx.config.repo?.land ?? []), ...(ctx.config.owner?.land ?? [])] as LandRule[];
  const decision = decideLand(rules, facts);
  const step = nextStep(pull, verified, decision, facts.origin === 'dependency');
  const base = { number, head: pull.headSha, step, rule: decision.rule };
  if (!step.action) return { result: base, effects: [], exitCode: exitCodes.waiting };
  if (ctx.dryRun)
    return {
      result: base,
      effects: [{ kind: step.action, target: `#${number}`, applied: false }],
      exitCode: exitCodes.waiting,
    };
  return act(forge, pull, step, base);
}

async function act(forge: Forge, pull: PullRequestDetails, step: LandStep, base: LandResult) {
  const target = `#${pull.number}`;
  if (step.action === 'update') {
    await forge.updateBranch(pull.number, pull.headSha);
    return {
      result: base,
      effects: [{ kind: 'update-branch', target, applied: true }],
      exitCode: exitCodes.waiting,
    };
  }
  if (step.action === 'escalate') {
    await forge.addLabels(pull.number, [needsHumanLabel]);
    const url = await forge.upsertComment(
      pull.number,
      marker,
      `tolva cannot land this pull request: ${step.reason}.`,
    );
    const effects = [
      { kind: 'label', target, applied: true, ref: needsHumanLabel },
      { kind: 'comment', target, applied: true, ref: url },
    ];
    return { result: base, effects, exitCode: exitCodes.waiting };
  }
  const merged = await forge.merge(
    pull.number,
    pull.headSha,
    `Merge pull request #${pull.number} from ${pull.headRef}`,
  );
  if (!merged.merged)
    return {
      result: { ...base, error: merged.message },
      effects: [],
      exitCode: exitCodes.negative,
    };
  const result = { ...base, merged: merged.sha ?? '' };
  return {
    result,
    effects: [{ kind: 'merge', target, applied: true, ref: merged.sha ?? '' }],
    exitCode: exitCodes.ok,
  };
}

async function factsOf(
  pull: PullRequestDetails,
  forge: Forge,
  areas: Record<string, string[]> | undefined,
) {
  const changed = areas ? await forge.changedFiles(pull.number) : [];
  return {
    origin: originOf(pull),
    update: updateTypeOf(pull.title),
    author: pull.author,
    labels: pull.labels,
    areas: areas ? areasOf(changed, areas) : [],
  };
}

function renderLand(result: LandResult): string {
  const head = `#${result.number} @ ${result.head.slice(0, 7)}: ${result.step.state} (${result.step.reason})`;
  if (result.error) return `${head}\nMerge failed: ${result.error}`;
  return result.merged ? `${head}\nMerged as ${result.merged.slice(0, 7)}` : head;
}
