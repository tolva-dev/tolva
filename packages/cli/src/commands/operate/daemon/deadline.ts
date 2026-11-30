import { defaultDeadline, readDecisionMark, topicOf } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { decisionLabel } from '../../repo/decisions/body.ts';

/** The earliest default deadline among the repository's open, unresolved decision issues. */
export async function decisionDeadline(forge: ForgeView): Promise<string | undefined> {
  const issues = await forge.openIssues(decisionLabel);
  return earliest(issues.map((issue) => deadlineOf(issue.body)));
}

/** Pure: when the decision asked in this issue body defaults, from its mark and its topic. */
export function deadlineOf(body: string): string | undefined {
  const mark = readDecisionMark(body);
  if (!mark || mark.resolved || !mark.topic) return undefined;
  const topic = topicOf(mark.topic);
  return topic && defaultDeadline(topic, mark.since);
}

function earliest(deadlines: (string | undefined)[]): string | undefined {
  return deadlines
    .filter((deadline) => deadline !== undefined)
    .toSorted()
    .at(0);
}
