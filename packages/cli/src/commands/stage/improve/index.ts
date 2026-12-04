import type { Agent, RunProcess } from '@tolva/agents';
import {
  testFiles,
  type AgentRunner,
  type Effect,
  type ForgeProvider,
  type Module,
} from '@tolva/core';
import { slugOf, type Forge } from '@tolva/forge';
import { pickAgents, taskAgent, type AgentChoice } from '../../../runtime/agents.ts';
import { recipeSettings } from '../../../runtime/recipes/settings.ts';
import { fixType } from './agent-fix.ts';
import {
  exitCodes,
  type Command,
  type CommandContext,
  type ExitCode,
} from '../../../runtime/cli/command.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { applyCandidate, type Applied } from './apply.ts';
import { gatherInputs, planIn } from './plan.ts';
import { branchFor, type Candidate } from './select.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { builtinModules, builtinPlugins } from '../../../runtime/builtins/index.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { plannedProposal } from '../../../runtime/writer/proposal.ts';
import { repositoryWork, withSubjectLock } from '../../../runtime/locks/subject.ts';

export interface ImproveView {
  rule?: string;
  branch?: string;
  fixer?: Candidate['fixer'];
  signals?: string[];
  /** Improve's score of the chosen candidate; the daemon reads it as the item's `score`. */
  score?: number;
  /** The chosen candidate's hotspot score; the daemon reads it as the item's `hotspot`. */
  hotspot?: number;
  outcome: Applied['outcome'] | 'planned' | 'idle';
  detail: string;
  url?: string;
}

export type AgentFactory = (
  ctx: CommandContext,
  runners: readonly AgentRunner<Agent>[],
  forges?: readonly ForgeProvider[],
  choice?: AgentChoice,
) => Agent | undefined;

export function improveCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
  agentFor: AgentFactory = defaultAgent,
  run?: RunProcess,
) {
  const command: Command<ImproveView> = {
    name: 'stage:improve',
    aliases: ['improve'],
    scope: 'forge',
    summary: 'Open one pull request that fixes the most pressing signals of one rule',
    options: {},
    run: (ctx) =>
      withSubjectLock(ctx.env, repositoryWork, forgeFor, async (locked) =>
        improve(await onDefaultBranch(ctx, locked, modules), { agentFor, run }),
      ),
    render: (view) =>
      [view.rule && `${view.rule} → ${view.branch}`, `${view.outcome}: ${view.detail}`, view.url]
        .filter(Boolean)
        .join('\n'),
  };
  return command;
}

interface Prepared {
  ctx: CommandContext;
  tolva: Forge;
  registry: Registry;
}

/** The default branch's policy, the registry it configures, and the forge both were read through. */
async function onDefaultBranch(
  context: CommandContext,
  forgeFor: ForgeFactory,
  modules: Module[],
): Promise<Prepared> {
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await defaultPolicy(context, tolva);
  return { ctx, tolva, registry: await loadRegistry(ctx, builtinPlugins(modules)) };
}

async function improve(
  { ctx, tolva, registry: { modules, agents, ecosystems, forges } }: Prepared,
  { agentFor, run }: { agentFor: AgentFactory; run?: RunProcess | undefined },
) {
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const held = await heldBy(forge);
  if (held)
    return {
      result: { outcome: 'held', detail: held } satisfies ImproveView,
      effects: [],
      exitCode: exitCodes.waiting,
    };
  const inputs = await gatherInputs(ctx, forge);
  const agent = agentFor(ctx, agents, forges);
  const fixer = agentFor(ctx, agents, forges, recipeSettings(ctx, fixType).agents['fix-signals']);
  const { effects = [], ...view } = await withWorktree(
    ctx.cwd,
    `origin/${inputs.base}`,
    async (path): Promise<ImproveView & { effects?: Effect[] }> => {
      const { candidate, score, hotspot, reason } = await planIn(path, inputs, {
        ctx,
        modules,
        agent,
        repo: slugOf(forge.repo),
      });
      if (!candidate) return { outcome: 'idle', detail: reason ?? 'nothing to improve' };
      const chosen = {
        ...describe(candidate),
        ...(score !== undefined && { score }),
        ...(hotspot !== undefined && { hotspot }),
      };
      if (ctx.dryRun)
        return {
          ...chosen,
          outcome: 'planned',
          detail: 'would fix the signals and open a pull request',
          effects: plannedProposal(branchFor(candidate.rule)),
        };
      const applied = await applyCandidate(path, candidate, {
        ctx,
        modules,
        forge,
        writer,
        base: inputs.base,
        agent: fixer,
        isTest: testFiles(ecosystems),
        run,
      });
      return { ...chosen, ...applied };
    },
  );
  return { result: view, effects, exitCode: exitCodeOf(view.outcome) };
}

function exitCodeOf(outcome: ImproveView['outcome']): ExitCode {
  if (outcome === 'held' || outcome === 'stale') return exitCodes.waiting;
  return ['opened', 'planned', 'idle'].includes(outcome) ? exitCodes.ok : exitCodes.negative;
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

const defaultAgent: AgentFactory = (ctx, runners, forges, choice) => {
  try {
    return taskAgent(pickAgents(ctx, runners, forges), choice);
  } catch {
    return undefined;
  }
};
