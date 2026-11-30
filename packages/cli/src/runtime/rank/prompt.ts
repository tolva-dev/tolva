import type { RankUse } from '@tolva/core';
import type { RankRequest } from './rank.ts';

const lists: Readonly<Record<RankUse, string>> = {
  improve: 'Improve candidates: quality rules whose signals tolva can fix, tied on pressure.',
  triage: 'Issues and ideas waiting for a first look.',
  methods: 'Optional verification methods beyond what selection requires.',
};

/** The instructions of a `rank` task: the purpose, the candidates with their facts, and the rules. */
export function rankPrompt(request: RankRequest): string {
  return [
    `Code built this list; order it by what serves the product's purpose most. ${lists[request.use]}`,
    '',
    'Purpose:',
    request.purpose.trim() || '(no purpose file)',
    '',
    'Candidates (id and facts):',
    ...request.candidates.map(
      (candidate) => `- ${candidate.id}: ${JSON.stringify(candidate.facts)}`,
    ),
    '',
    'Put every id above in `result.order` exactly once, first what matters most, and nothing else.',
    'Give a one-line reason for each in `result.reasons`. Do not change, add, or drop candidates.',
    'Use status "blocked" only when the facts are not enough to order them.',
  ].join('\n');
}
