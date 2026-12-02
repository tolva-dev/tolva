import type {
  EventReader,
  IntentJudgment,
  RunEvent,
  TradeoffOutcome,
  TradeoffPolicy,
} from '@tolva/core';
import type { RecipeSettings } from '../../../../runtime/recipes/settings.ts';

/** The pull request head an intent check is made and recorded for. */
export interface IntentWhere {
  repo: string;
  pull: number;
  head: string;
}

/**
 * Pure: whether to ask a `judge-tradeoff` call: only for a neutral trade-off the owner is asked to
 * decide, only when the base branch's policy (`verify.tradeoff.judge`) or the work type's recipe
 * (an agent for `judge-tradeoff`) turns it on, and never in CI.
 */
export function asksIntent(
  tradeoff: TradeoffOutcome | undefined,
  policy: TradeoffPolicy | undefined,
  settings: RecipeSettings | undefined,
  ci: boolean,
): tradeoff is TradeoffOutcome {
  const enabled = policy?.judge === true || settings?.agents['judge-tradeoff'] !== undefined;
  return !ci && enabled && tradeoff?.decision !== undefined;
}

/** The intent check recorded earlier for the same head, so a head is judged once. */
export function priorIntent(read: EventReader, where: IntentWhere): IntentJudgment | undefined {
  const query = { repo: where.repo, subject: `pull/${where.pull}`, limit: 50 };
  return read({ ...query, kind: 'tradeoff/result' }).flatMap((event) =>
    intentOf(event, where.head),
  )[0];
}

function intentOf(event: RunEvent, head: string): IntentJudgment[] {
  if (event.kind !== 'tradeoff/result' || event.version !== head) return [];
  return event.payload.intent ? [event.payload.intent] : [];
}
