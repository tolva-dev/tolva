/**
 * The @mention starting at `index`, such as `@owner` or `@org/team`, or '' when there is none
 * there: no handle follows, or the `@` sits inside a word like an email address.
 */
export function mentionAt(text: string, index: number): string {
  if (index > 0 && isHandleChar(text.charAt(index - 1))) return '';
  let end = index + 1;
  while (end < text.length && (isHandleChar(text.charAt(end)) || text[end] === '/')) end += 1;
  const handle = text.slice(index + 1, end).replace(/\/$/, '');
  return handle ? `@${handle}` : '';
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
