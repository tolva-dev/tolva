import type { ModelFinding } from '@tolva/core';
import type { ReviewThreadComment } from '@tolva/forge';

const nitpick = /^\[nitpick\]\s*/i;
const serious =
  /\b(security|vulnerab\w*|injection|xss|secrets?|credentials?|crash\w*|null pointer|race condition|deadlock|data loss|infinite loop|will throw|throws? an?\b|off-by-one|inverted)\b/i;
const cosmetic = /\b(typos?|spelling|misspel\w*|readability|naming|rename|formatting|wording)\b/i;

/**
 * Copilot comments carry no severity label: `[nitpick]` marks a low one, and the wording of the
 * comment decides between the rest.
 */
export function severityOf(prose: string): ModelFinding['severity'] {
  if (nitpick.test(prose)) return 'low';
  if (serious.test(prose)) return 'high';
  return cosmetic.test(prose) ? 'low' : 'medium';
}

/** One finding per Copilot comment: its first sentence is the title, its prose the reasoning. */
export function findingOf(comment: ReviewThreadComment): ModelFinding[] {
  const prose = proseOf(comment.body);
  if (!prose) return [];
  const text = prose.replace(nitpick, '');
  return [
    {
      path: comment.path,
      line: comment.line ?? 1,
      severity: severityOf(prose),
      title: firstSentence(text),
      reasoning: text.slice(0, 600),
    },
  ];
}

/** The comment without its suggestion and code blocks, as one line of prose. */
function proseOf(body: string) {
  return body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstSentence(text: string) {
  const sentence = /^.+?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
  return sentence.length > 120 ? `${sentence.slice(0, 117)}...` : sentence;
}
