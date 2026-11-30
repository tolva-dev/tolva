import { defaultDeadline, readDecisionMark, topicOf, type Topic } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { decisionLabel } from '../../repo/decisions/body.ts';

/**
 * The earliest default deadline among the repository's open, unresolved decision issues whose topic
 * is a built-in one or one of `topics`.
 */
export async function decisionDeadline(
  forge: ForgeView,
  topics: readonly Topic[] = [],
): Promise<string | undefined> {
  const issues = await forge.openIssues(decisionLabel);
  return earliest(issues.map((issue) => deadlineOf(issue.body, topics)));
}

/** Pure: when the decision asked in this issue body defaults, from its mark and its topic. */
export function deadlineOf(body: string, topics: readonly Topic[] = []): string | undefined {
  const mark = readDecisionMark(body);
  if (!mark || mark.resolved || !mark.topic) return undefined;
  const topic = topicOf(mark.topic, topics);
  return topic && defaultDeadline(topic, mark.since);
}

function earliest(deadlines: (string | undefined)[]): string | undefined {
  return deadlines
    .filter((deadline) => deadline !== undefined)
    .toSorted()
    .at(0);
}
