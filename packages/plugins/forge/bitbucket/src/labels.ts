/**
 * Bitbucket has no labels, so tolva keeps them in a Markdown comment line at the end of a pull
 * request's description or an issue's content, which Bitbucket does not render:
 * `[//]: # (tolva-labels: tolva:idea, tolva:hold)`.
 */
const line = /^\[\/\/\]: # \(tolva-labels:([^)]*)\)[ \t]*$/m;
const lines = new RegExp(line.source, 'gm');

/** The labels a description carries. */
export function labelsOf(text: string | null | undefined): string[] {
  const found = line.exec(text ?? '')?.[1] ?? '';
  return found
    .split(',')
    .map((label) => label.trim())
    .filter(Boolean);
}

/** The description without its labels line, as people wrote it. */
export function withoutLabels(text: string | null | undefined): string {
  return (text ?? '').replace(lines, '').trimEnd();
}

/** The description carrying exactly these labels, after what people wrote. */
export function withLabels(text: string | null | undefined, labels: readonly string[]): string {
  const body = withoutLabels(text);
  const unique = [...new Set(labels)];
  if (unique.length === 0) return body;
  return `${body}\n\n[//]: # (tolva-labels: ${unique.join(', ')})`;
}
