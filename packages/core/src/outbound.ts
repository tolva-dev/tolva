/**
 * Renders text bound for GitHub: removes HTML comments so no one can forge tolva's markers,
 * turns @mentions into code spans so nobody is pinged, and truncates to the limit.
 */
export function outboundText(text: string, limit: number): string {
  return truncate(segments(withoutComments(text)), limit);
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

interface Segment {
  text: string;
  /** A code span that must not be cut, or the mention would come back. */
  whole: boolean;
}

const ellipsis = '…';

function segments(text: string): Segment[] {
  const [first = '', ...pieces] = text.split('@');
  return pieces.reduce<Segment[]>(
    (all, piece) => {
      const previous = all.at(-1)?.text ?? '';
      const handle = mentionable(previous) ? leadingHandle(piece) : '';
      const mention = handle ? [{ text: `\`@${handle}\``, whole: true }] : [];
      const rest = handle ? piece.slice(handle.length) : `@${piece}`;
      return [...all, ...mention, { text: rest, whole: false }];
    },
    [{ text: first, whole: false }],
  );
}

function mentionable(before: string): boolean {
  const last = before.at(-1);
  return last === undefined || !isHandleChar(last);
}

function leadingHandle(text: string): string {
  const end = [...text].findIndex((char) => !(isHandleChar(char) || char === '/'));
  const handle = end < 0 ? text : text.slice(0, end);
  return handle.endsWith('/') ? handle.slice(0, -1) : handle;
}

function isHandleChar(char: string): boolean {
  return (
    (char >= 'a' && char <= 'z') ||
    (char >= 'A' && char <= 'Z') ||
    (char >= '0' && char <= '9') ||
    char === '-' ||
    char === '_'
  );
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
