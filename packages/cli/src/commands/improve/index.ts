import type { Agent } from '@tolva/agents';
import type { AgentRunner, Module } from '@tolva/core';
import { builtinModules } from '@tolva/modules';
import { pickAgents } from '../../agents.ts';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { originForge } from '../../forge.ts';
import { withWorktree } from '../../worktree.ts';
import type { ForgeFactory } from '../fix/index.ts';
import { applyCandidate, type Applied } from './apply.ts';
import { gatherInputs, planIn } from './plan.ts';
import { branchFor, type Candidate } from './select.ts';
import { loadRegistry } from '../../plugins.ts';
import { builtinPlugins } from '../../runtime/builtins/index.ts';
import type { Registry } from '../../runtime/registry.ts';
import { heldBy } from '../../hold.ts';

export interface ImproveView {
  rule?: string;
  branch?: string;
  fixer?: Candidate['fixer'];
  signals?: string[];
  outcome: Applied['outcome'] | 'planned' | 'idle' | 'held';
  detail: string;
  url?: string;
}

export type AgentFactory = (
  ctx: CommandContext,
  runners?: AgentRunner<Agent>[],
) => Agent | undefined;

export function improveCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  agentFor: AgentFactory = defaultAgent,
) {
  const command: Command<ImproveView> = {
    name: 'stage:improve',
    aliases: ['improve'],
    scope: 'github',
    summary: 'Open one pull request that fixes the most pressing signals of one rule',
    options: {},
    run: async (ctx) =>
      improve(ctx, await loadRegistry(ctx, builtinPlugins(modules)), forgeFor, agentFor),
    render: (view) =>
      [view.rule && `${view.rule} → ${view.branch}`, `${view.outcome}: ${view.detail}`, view.url]
        .filter(Boolean)
        .join('\n'),
  };
  return command;
}

async function improve(
  ctx: CommandContext,
  { modules, agents }: Registry,
  forgeFor: ForgeFactory,
  agentFor: AgentFactory,
) {
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const held = await heldBy(forge);
  if (held)
    return {
      result: { outcome: 'held', detail: held } satisfies ImproveView,
      effects: [],
      exitCode: exitCodes.waiting,
    };
  const inputs = await gatherInputs(ctx, forge);
  const agent = agentFor(ctx, agents);
  const view = await withWorktree(
    ctx.cwd,
    `origin/${inputs.base}`,
    async (path): Promise<ImproveView> => {
      const { candidate, reason } = await planIn(path, inputs, {
        ctx,
        modules,
        agents: agent !== undefined,
      });
      if (!candidate) return { outcome: 'idle', detail: reason ?? 'nothing to improve' };
      if (ctx.dryRun)
        return {
          ...describe(candidate),
          outcome: 'planned',
          detail: 'would fix the signals and open a pull request',
        };
      const applied = await applyCandidate(path, candidate, {
        ctx,
        modules,
        forge,
        base: inputs.base,
        agent,
      });
      return { ...describe(candidate), ...applied };
    },
  );
  const proposed = view.outcome === 'opened' || view.outcome === 'planned';
  const effects = proposed
    ? [{ kind: 'pull-request', target: view.branch ?? '', applied: view.outcome === 'opened' }]
    : [];
  const exitCode = proposed || view.outcome === 'idle' ? exitCodes.ok : exitCodes.negative;
  return { result: view, effects, exitCode };
}

function describe(candidate: Candidate) {
  const signals = candidate.signals.map((signal) => signal.fingerprint);
  return {
    rule: candidate.rule,
    branch: branchFor(candidate.rule),
    fixer: candidate.fixer,
    signals,
  };
}

const defaultAgent: AgentFactory = (ctx, runners) => {
  try {
    return pickAgents(ctx, runners).reviewer;
  } catch {
    return undefined;
  }
};
