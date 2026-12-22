import type { IntentRules, WriteExpected, WriteOf, WriteSource } from '@tolva/core';
import { pullWrite } from '../writer/build.ts';
import { screenedIntents, type AnyEdit } from './outcome.ts';

/** The `comment` intents the rules let an edit call perform, as comments on the pull request. */
export function commentWrites(
  pull: { number: number; head: string },
  edit: AnyEdit,
  { source, rules }: { source: WriteSource; rules: IntentRules },
  expected: WriteExpected = { head: pull.head },
): WriteOf<'comment'>[] {
  const intent = { ...source, intent: 'comment' };
  return screenedIntents(edit, rules).perform.flatMap((each) =>
    each.kind === 'comment'
      ? [pullWrite('comment', pull, { body: each.body }, intent, expected)]
      : [],
  );
}
