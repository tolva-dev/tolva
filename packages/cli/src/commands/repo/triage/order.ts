import type { Agent } from '@tolva/agents';
import { rankEnabled, rankMax, ranked, type RankCandidate } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { rankFact } from '../../../runtime/rank/rank.ts';

/** How much of an idea's body a `rank` candidate carries. */
const excerptLimit = 300;

export interface IdeaOrder {
  ctx: CommandContext;
  agent: Agent;
  repo: string;
  version: string;
  purpose: string;
}

/**
 * The untriaged ideas, oldest first, with the leading ones reordered by a recorded `rank` result
 * when `scheduler.rank.triage` is on; otherwise, or on any failure, oldest first.
 */
export async function orderedIdeas(ideas: Issue[], order: IdeaOrder): Promise<Issue[]> {
  const policy = order.ctx.config.repo?.scheduler?.rank;
  const lead = ideas.slice(0, rankMax(policy));
  if (!rankEnabled(policy, 'triage') || lead.length < 2) return ideas;
  const { ctx, agent, repo, version, purpose } = order;
  const request = {
    use: 'triage' as const,
    repo,
    version,
    purpose,
    candidates: lead.map(candidate),
  };
  const fact = await rankFact(request, { ctx, agent, cwd: ctx.cwd });
  return ranked(ideas, (idea) => String(idea.number), fact);
}

function candidate(idea: Issue): RankCandidate {
  return {
    id: String(idea.number),
    facts: { title: idea.title, labels: idea.labels, body: idea.body.slice(0, excerptLimit) },
  };
}
