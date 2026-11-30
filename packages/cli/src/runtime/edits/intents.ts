import { screenIntents, type WriteExpected, type WriteOf, type WriteSource } from '@tolva/core';
import { pullWrite } from '../writer/build.ts';
import { finalReport, type AnyEdit } from './outcome.ts';

/** The `comment` intents of an edit call's final report, as comments on the pull request. */
export function commentWrites(
  pull: { number: number; head: string },
  edit: AnyEdit,
  source: WriteSource,
  expected: WriteExpected = { head: pull.head },
): WriteOf<'comment'>[] {
  const report = finalReport(edit);
  if (!report) return [];
  return screenIntents(report.task.kind, report.intents).kept.flatMap((intent) =>
    intent.kind === 'comment'
      ? [
          pullWrite(
            'comment',
            pull,
            { body: intent.body },
            { ...source, intent: 'comment' },
            expected,
          ),
        ]
      : [],
  );
}
