import type { FileCoverage } from './lcov.ts';

/** Per-file line coverage from Cobertura XML; classes of one file (as in Java) are merged. */
export function parseCobertura(xml: string): FileCoverage[] {
  const byFile = new Map<string, Map<number, number>>();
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
  return [...byFile.entries()].map(([path, lines]) => toCoverage(path, lines));
}

export function isCobertura(name: string, text: string): boolean {
  return name.endsWith('.xml') && text.includes('<coverage');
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
