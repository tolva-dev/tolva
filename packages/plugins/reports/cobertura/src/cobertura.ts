import type { FileCoverage } from '@tolva/plugin';

/**
 * Per-file line coverage from Cobertura XML; classes of one file (as in Java) are merged. Relative
 * file names are joined to the first `<source>`, as PHPUnit writes them relative to the source root.
 */
export function parseCobertura(xml: string): FileCoverage[] {
  const byFile = new Map<string, Map<number, number>>();
  const source = firstSource(xml);
  xml
    .split('<class ')
    .slice(1)
    .forEach((chunk) => {
      const filename = attribute(chunk.slice(0, chunk.indexOf('>')), 'filename');
      if (!filename) return;
      const lines = byFile.get(filename) ?? new Map<number, number>();
      chunk
        .slice(0, endOfClass(chunk))
        .split('<line ')
        .slice(1)
        .forEach((line) => {
          const number = Number(attribute(line, 'number'));
          const hits = Number(attribute(line, 'hits'));
          if (Number.isInteger(number))
            lines.set(number, Math.max(lines.get(number) ?? 0, hits || 0));
        });
      byFile.set(filename, lines);
    });
  return [...byFile.entries()].map(([path, lines]) => toCoverage(withSource(path, source), lines));
}

function firstSource(xml: string): string | undefined {
  const start = xml.indexOf('<source>');
  if (start === -1) return undefined;
  const from = start + '<source>'.length;
  const end = xml.indexOf('<', from);
  const source = withoutTrailingSlashes(xml.slice(from, end === -1 ? undefined : end).trim());
  return source || undefined;
}

function withoutTrailingSlashes(path: string): string {
  const end = [...path].findLastIndex((char) => char !== '/' && char !== '\\');
  return path.slice(0, end + 1);
}

function withSource(path: string, source: string | undefined): string {
  return source && !/^([\\/]|[A-Za-z]:)/.test(path) ? `${source}/${path}` : path;
}

function toCoverage(path: string, lines: Map<number, number>): FileCoverage {
  const entries = [...lines.entries()].toSorted(([a], [b]) => a - b);
  const covered = entries.filter(([, hits]) => hits > 0).map(([line]) => line);
  const uncovered = entries.filter(([, hits]) => hits === 0).map(([line]) => line);
  return { path, found: entries.length, hit: covered.length, uncovered, covered };
}

function endOfClass(chunk: string): number {
  const end = chunk.indexOf('</class>');
  return end === -1 ? chunk.length : end;
}

function attribute(tag: string, name: string): string | undefined {
  const start = tag.indexOf(`${name}="`);
  if (start === -1) return undefined;
  const from = start + name.length + 2;
  return tag.slice(from, tag.indexOf('"', from));
}
