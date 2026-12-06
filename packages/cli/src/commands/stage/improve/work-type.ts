import { matchRules, type WorkType } from '@tolva/core';
import { builtins } from '../../../runtime/builtins/index.ts';
import { fixType } from './agent-fix.ts';
import type { Candidate } from './select.ts';

/**
 * Pure but for the rules: the work type of an agent candidate, by the classification rules on its
 * origin and rule, so a bench rule's candidate is `perf-improve`; `signal-fix` otherwise.
 */
export function candidateType(
  candidate: Pick<Candidate, 'rule'>,
  workTypes: readonly WorkType[] = builtins.workTypes,
): string {
  const profile = { origin: 'improve', rule: candidate.rule, labels: [], files: [] };
  const match = matchRules(workTypes, profile);
  return match.kind === 'matched' ? match.workType : fixType;
}
