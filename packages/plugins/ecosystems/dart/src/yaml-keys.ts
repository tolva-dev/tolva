/** One key of a YAML block mapping and the lines nested under it. */
export interface YamlEntry {
  key: string;
  lines: string[];
}

/**
 * The entries of the top-level mapping `section:` in a YAML text, keys at the indentation of the
 * first one: enough for pubspec files, which nest plain block mappings.
 */
export function sectionEntries(text: string, section: string): YamlEntry[] {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => new RegExp(`^${section}:\\s*(#.*)?$`).test(line));
  if (start === -1) return [];
  const body = lines.slice(start + 1);
  const end = body.findIndex((line) => /^\S/.test(line) && !line.startsWith('#'));
  const block = body.slice(0, end === -1 ? undefined : end).filter((line) => line.trim() !== '');
  const indent = /^ */.exec(block[0] ?? '')?.[0].length ?? 0;
  return block.reduce<YamlEntry[]>((entries, line) => {
    const key = new RegExp(`^ {${indent}}([\\w.-]+):`).exec(line)?.[1];
    if (key !== undefined) return [...entries, { key, lines: [] }];
    entries.at(-1)?.lines.push(line);
    return entries;
  }, []);
}
