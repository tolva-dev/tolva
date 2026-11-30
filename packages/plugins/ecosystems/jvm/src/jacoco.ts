import { reportArtifacts, type FileCoverage, type ReportFormat } from '@tolva/plugin';

/** JaCoCo XML (also what Kover writes), read as line coverage of the coverage artifact. */
export const jacocoXml: ReportFormat<FileCoverage> = {
  id: 'jacoco',
  artifact: reportArtifacts.coverage,
  sniff: (path, text) =>
    path.endsWith('.xml') && text.includes('<report') && text.includes('<sourcefile'),
  parse: parseJacoco,
};

/**
 * Per-file line coverage from JaCoCo XML: a line is covered when any of its instructions ran.
 * Paths are the package directory and file name (`com/example/Cart.java`), as readers match
 * them to the source sets in the repository.
 */
export function parseJacoco(xml: string): FileCoverage[] {
  return xml
    .split('<package ')
    .slice(1)
    .flatMap((chunk) => {
      const name = attribute(chunk.slice(0, chunk.indexOf('>')), 'name') ?? '';
      return chunk
        .split('<sourcefile ')
        .slice(1)
        .map((source) => sourceCoverage(name, source));
    });
}

function sourceCoverage(directory: string, chunk: string): FileCoverage {
  const file = attribute(chunk.slice(0, chunk.indexOf('>')), 'name') ?? '';
  const end = chunk.indexOf('</sourcefile>');
  const lines = chunk
    .slice(0, end === -1 ? undefined : end)
    .split('<line ')
    .slice(1)
    .map((line) => [Number(attribute(line, 'nr')), Number(attribute(line, 'ci'))] as const)
    .filter(([number]) => Number.isInteger(number));
  const covered = lines.filter(([, hits]) => hits > 0).map(([number]) => number);
  const uncovered = lines.filter(([, hits]) => !(hits > 0)).map(([number]) => number);
  const path = directory ? `${directory}/${file}` : file;
  return { path, found: lines.length, hit: covered.length, uncovered, covered };
}

function attribute(tag: string, name: string): string | undefined {
  const start = tag.indexOf(` ${name}="`);
  if (start === -1) return tag.startsWith(`${name}="`) ? valueAt(tag, name.length + 2) : undefined;
  return valueAt(tag, start + name.length + 3);
}

function valueAt(tag: string, from: number): string {
  return tag.slice(from, tag.indexOf('"', from));
}
