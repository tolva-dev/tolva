import {
  repositoryTradeoff,
  type RepositoryTradeoff,
  type RepositoryTradeoffInput,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { renderAspects } from '../../quality/tradeoff/render.ts';

/** The repository trade-off without its points and movers, which `quality:tradeoff` shows. */
export type AspectsSummary = Omit<RepositoryTradeoff, 'points' | 'movers'>;

/** Per-aspect scores over the recorded commits under the repository config's trade-off policy. */
export function aspectsSummary(
  ctx: CommandContext,
  input: Omit<RepositoryTradeoffInput, 'policy'>,
): AspectsSummary {
  const tradeoff = repositoryTradeoff({
    ...input,
    policy: ctx.config.repo?.verify?.tradeoff ?? {},
  });
  const { window, commits, net, band, trend, aspects, payers } = tradeoff;
  return { window, commits, net, class: tradeoff.class, band, trend, aspects, payers };
}

/** The aspects block once two commits are recorded, so there is a move to score. */
export function renderAspectsSummary(summary: AspectsSummary): string[] {
  return summary.commits > 1 ? [renderAspects(summary)] : [];
}
