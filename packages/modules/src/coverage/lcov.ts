import { isCobertura, parseCobertura } from './cobertura.ts';

export interface FileCoverage {
  path: string;
  found: number;
  hit: number;
  uncovered: number[];
  covered: number[];
}

export function parseLcov(text: string): FileCoverage[] {
  return text
    .split('end_of_record')
    .map((record) => record.trim())
    .filter((record) => record.includes('SF:'))
    .map(parseRecord);
}

function parseRecord(record: string): FileCoverage {
  const lines = record.split('\n').map((line) => line.trim());
  const field = (name: string) =>
    lines.find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1);
  const hits = lines
    .filter((line) => line.startsWith('DA:'))
    .map((line) => line.slice(3).split(',').map(Number) as [number, number]);
  const uncovered = hits.filter(([, count]) => count === 0).map(([line]) => line);
  const covered = hits.filter(([, count]) => count > 0).map(([line]) => line);
  const found = Number(field('LF') ?? hits.length);
  const hit = Number(field('LH') ?? hits.length - uncovered.length);
  return { path: field('SF') ?? '', found, hit, uncovered, covered };
}

export function relativeTo(path: string, files: ReadonlySet<string>): string | undefined {
  const segments = path.replaceAll('\\', '/').split('/').filter(Boolean);
  return segments
    .map((_, index) => segments.slice(index).join('/'))
    .find((candidate) => files.has(candidate));
}

/** Coverage records of every report in an artifact: lcov `.info` files and Cobertura XML. */
export function coverageRecords(artifact: ReadonlyMap<string, string>): FileCoverage[] {
  return [...artifact.entries()].flatMap(([name, text]) => {
    if (name.endsWith('.info')) return parseLcov(text);
    return isCobertura(name, text) ? parseCobertura(text) : [];
  });
}
