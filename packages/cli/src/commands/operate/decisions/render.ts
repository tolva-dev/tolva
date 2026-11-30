import type { DecisionsView } from './index.ts';
import type { OpenEntry } from './live.ts';

/** One block per open decision: where, the question, and the verbs `stage:decide` takes. */
export function renderDecisions({ decisions }: DecisionsView): string {
  if (decisions.length === 0) return 'No decision waits for the owner.';
  return decisions.map(blockOf).join('\n\n');
}

function blockOf(entry: OpenEntry): string {
  const verbs = entry.choices.map(({ verb, argument }) => (argument ? `${verb} [argument]` : verb));
  const note =
    entry.live === 'unchecked' ? [`  not checked on the forge: ${entry.note ?? ''}`] : [];
  return [
    `${entry.repo}#${entry.number} ${entry.topic} (asked ${entry.askedAt})`,
    `  ${entry.question}`,
    `  answer: tolva stage:decide ${entry.number} ${verbs.join(' | ')}`,
    ...note,
  ].join('\n');
}
