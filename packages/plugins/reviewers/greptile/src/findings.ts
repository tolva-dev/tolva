import type { ModelFinding } from '@tolva/core';
import type { ReviewThreadComment } from '@tolva/forge';

type Severity = ModelFinding['severity'];

const badges: Record<string, Severity> = { P0: 'high', P1: 'high', P2: 'medium', P3: 'low' };
const prefixes: Record<string, Severity> = { syntax: 'high', logic: 'medium', style: 'low' };
const badge = /<img[^>]*\balt="(P\d)"[^>]*>/;
const prefix = /^\*\*(\w+):\*\*\s*/;

/**
 * The severity Greptile gave a comment: a P0 to P3 badge on current comments, a bold `logic:`,
 * `syntax:`, or `style:` prefix on older ones.
 */
export function severityOf(body: string): Severity {
  const priority = badge.exec(body)?.[1];
  if (priority) return badges[priority] ?? 'medium';
  const kind = prefix.exec(body.trim())?.[1]?.toLowerCase();
  return (kind && prefixes[kind]) || 'medium';
}

/** One finding per Greptile comment: its bold heading, else its first sentence, is the title. */
export function findingOf(comment: ReviewThreadComment): ModelFinding[] {
  const lines = textLines(comment.body);
  if (lines.length === 0) return [];
  const heading = /^\*\*(.+)\*\*$/.exec(lines[0] ?? '')?.[1];
  const prose = (heading ? lines.slice(1) : lines).join(' ');
  return [
    {
      path: comment.path,
      line: comment.line ?? 1,
      severity: severityOf(comment.body),
      title: heading ?? /^.+?[.!?](?=\s|$)/.exec(prose)?.[0] ?? 'Greptile comment',
      reasoning: prose.slice(0, 600),
    },
  ];
}

/** The comment's lines without its badge, prefix, code blocks, and HTML. */
function textLines(body: string) {
  return body
    .replace(/```[\s\S]*?```/g, '')
    .split('\n')
    .map(withoutTags)
    .map((line) => line.replace(prefix, '').trim())
    .filter(Boolean);
}

/** The text without HTML tags: `<` starts a tag only before a letter or `/`, so `a <= b` stays. */
function withoutTags(text: string): string {
  return [...text].reduce<{ out: string; inTag: boolean }>(
    (state, char, index) => {
      if (state.inTag) return { out: state.out, inTag: char !== '>' };
      const next = text[index + 1] ?? '';
      if (char === '<' && /[A-Za-z/]/.test(next)) return { out: state.out, inTag: true };
      return { out: state.out + char, inTag: false };
    },
    { out: '', inTag: false },
  ).out;
}
