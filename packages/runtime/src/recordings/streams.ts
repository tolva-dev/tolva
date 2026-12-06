/** The most of one stream a recording keeps; the end is kept, where failures usually are. */
export const maxStreamBytes = 64 * 1024;

/** Pure: the text's last `max` bytes, with a first line saying how much was cut. */
export function cappedStream(text: string, max: number = maxStreamBytes): string {
  const bytes = Buffer.from(text, 'utf8');
  if (bytes.length <= max) return text;
  const kept = bytes
    .subarray(bytes.length - max)
    .toString('utf8')
    .replace(/^�+/, '');
  return `[tolva: first ${bytes.length - max} bytes cut]\n${kept}`;
}
