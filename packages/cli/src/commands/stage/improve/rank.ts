import type { Agent } from '@tolva/agents';
import {
  rankEnabled,
  rankMax,
  ranked,
  tiedLead,
  type Purpose,
  type RankCandidate,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { git } from '../../../runtime/git/git.ts';
import { rankFact } from '../../../runtime/rank/rank.ts';
import { pressureOf, type Candidate } from './select.ts';

export interface ImproveRank {
  ctx: CommandContext;
  agent: Agent | undefined;
  repo: string;
  /** The worktree of the base the candidates were measured on. */
  path: string;
  purpose: Purpose | undefined;
}

/**
 * The eligible candidates, with those tied on pressure at the top reordered by a recorded `rank`
 * result when `scheduler.rank.improve` is on; otherwise, or on any failure, as Improve scored them.
 */
export async function rankedCandidates(
  eligible: Candidate[],
  context: ImproveRank,
): Promise<Candidate[]> {
  const policy = context.ctx.config.repo?.scheduler?.rank;
  if (!rankEnabled(policy, 'improve')) return eligible;
  const lead = tiedLead(eligible, pressureOf, rankMax(policy));
  if (lead.length === 0) return eligible;
  const version = (await git(context.path, ['rev-parse', 'HEAD'])).trim();
  const request = {
    use: 'improve' as const,
    repo: context.repo,
    version,
    purpose: purposeText(context.purpose),
    candidates: lead.map(rankCandidate),
  };
  const fact = await rankFact(request, {
    ctx: context.ctx,
    agent: context.agent,
    cwd: context.path,
  });
  return ranked(eligible, (candidate) => candidate.rule, fact);
}

function rankCandidate(candidate: Candidate): RankCandidate {
  const severities = candidate.signals.map((signal) => signal.severity);
  return {
    id: candidate.rule,
    facts: {
      summary: candidate.summary,
      module: candidate.module,
      weight: candidate.weight,
      status: candidate.status,
      indicator: candidate.value,
      signals: candidate.signals.length,
      severities: [...new Set(severities)].toSorted(),
      fixer: candidate.fixer,
      ...(candidate.hotspot !== undefined && { hotspot: candidate.hotspot }),
    },
  };
}

function purposeText(purpose: Purpose | undefined): string {
  if (!purpose) return '';
  const qualities = Object.entries(purpose.weights).map(
    ([aspect, weight]) => `${aspect}: ${weight}`,
  );
  return [purpose.summary, qualities.length > 0 ? `Qualities: ${qualities.join(', ')}` : '']
    .filter(Boolean)
    .join('\n');
}
