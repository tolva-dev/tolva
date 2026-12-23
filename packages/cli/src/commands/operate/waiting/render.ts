import { reasonTitles } from './reasons.ts';
import { byReason, type WaitingPull } from './waiting.ts';

/** The waiting pull requests as text, one section per reason; nothing when none waits. */
export function waitingLines(waiting: readonly WaitingPull[] = []): string[] {
  if (waiting.length === 0) return [];
  return [
    `Waiting for you (${waiting.length}):`,
    ...byReason(waiting).flatMap(([reason, pulls]) => [
      `  ${reasonTitles[reason]}:`,
      ...pulls.flatMap((pull) => [
        `    ${pull.repo}#${pull.number} since ${pull.since}: ${pull.detail}`,
        `      ${pull.action}`,
      ]),
    ]),
  ];
}
