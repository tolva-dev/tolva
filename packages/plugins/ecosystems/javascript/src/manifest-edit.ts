/**
 * The package.json text without `name` in `field`, keeping the order of the other keys, the
 * indentation, and the final newline; undefined when the package is not listed there.
 */
export function withoutDependency(text: string, field: string, name: string): string | undefined {
  const manifest = JSON.parse(text) as Record<string, unknown>;
  const section = manifest[field];
  if (!isRecord(section) || !(name in section)) return undefined;
  const rest = Object.fromEntries(Object.entries(section).filter(([key]) => key !== name));
  const edited = { ...manifest, [field]: rest };
  const newline = text.endsWith('\n') ? '\n' : '';
  return `${JSON.stringify(edited, null, indentOf(text))}${newline}`;
}

function indentOf(text: string): string {
  return /^([ \t]+)"/m.exec(text)?.[1] ?? '  ';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
