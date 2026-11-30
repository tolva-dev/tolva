import { tolvaMarkerPrefix } from './markers.ts';

/**
 * The text with every tolva marker removed, through its `-->` or to the end, and other HTML
 * comments kept: for code, where a comment is shown as text but a marker would still be read as
 * tolva's. One pass, checked as it is written, so a removal cannot join the pieces of a new marker.
 */
export function withoutMarkers(text: string): string {
  const out: string[] = [];
  let index = 0;
  while (index < text.length) {
    out.push(text.charAt(index));
    index += 1;
    if (!endsWithPrefix(out)) continue;
    out.length -= tolvaMarkerPrefix.length;
    const end = text.indexOf('-->', index);
    index = end < 0 ? text.length : end + 3;
  }
  return out.join('');
}

function endsWithPrefix(out: readonly string[]): boolean {
  if (out.at(-1) !== ':' || out.length < tolvaMarkerPrefix.length) return false;
  return out.slice(-tolvaMarkerPrefix.length).join('') === tolvaMarkerPrefix;
}
