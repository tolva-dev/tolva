import { blocks, type Block } from './fences.ts';
import { withoutMarkers } from './marker-strip.ts';
import { proseSegments } from './prose.ts';
import type { Segment } from './prose-scan.ts';

/**
 * Renders text bound for GitHub, and truncates it to the limit. In prose, HTML comments are removed
 * so no one can forge tolva's markers, and @mentions are wrapped in code so nobody is pinged. Code
 * (fenced blocks and inline spans) is left as written, comments included, except tolva's markers,
 * which are removed everywhere because readers find them in the raw text.
 */
export function outboundText(text: string, limit: number): string {
  return truncate(blocks(text).flatMap(segmentsOf), limit);
}

/**
 * The text with every HTML comment removed, an unterminated one through to the end. A comment
 * opener left by the removal is escaped so it renders as text.
 */
export function withoutComments(text: string): string {
  const [first = '', ...pieces] = text.split('<!--');
  const kept = pieces.map((piece) => {
    const end = piece.indexOf('-->');
    return end < 0 ? '' : piece.slice(end + 3);
  });
  return [first, ...kept].join('').replaceAll('<!--', '&lt;!--');
}

const ellipsis = '…';

function segmentsOf(block: Block): Segment[] {
  if (block.kind === 'prose') return proseSegments(block.text);
  return [{ text: withoutMarkers(block.text), whole: false }];
}

function truncate(parts: Segment[], limit: number): string {
  const whole = parts.map((part) => part.text).join('');
  if (whole.length <= limit) return whole;
  const room = Math.max(limit - ellipsis.length, 0);
  const kept = parts.reduce(
    (text, part) => {
      if (text.done) return text;
      const fits = text.value.length + part.text.length <= room;
      if (fits) return { value: text.value + part.text, done: false };
      const cut = part.whole ? '' : part.text.slice(0, room - text.value.length);
      return { value: text.value + cut, done: true };
    },
    { value: '', done: false },
  );
  return kept.value + ellipsis;
}
