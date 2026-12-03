import {
  tolvaMetricsTool,
  type Provider,
  type RepoFacts,
  type ToolRequirement,
} from '@tolva/plugin';
import { scanFloor, type BlockSide, type Clone } from './clone.ts';

/** A block tolva-metrics found repeated: the first location, then each copy of it. */
export interface CloneGroup {
  language: string;
  tokens: number;
  /** Lines of the first location. */
  lines: number;
  /** The lines of the first location, joined by `\n`. */
  fragment: string;
  locations: { path: string; start: number; end: number }[];
}

/** One file the engine compared and how many of its lines are inside any location of a group. */
export interface ComparedFile {
  path: string;
  language: string;
  lines: number;
  tokens: number;
  duplicated: number;
}

export interface EngineDuplicates {
  groups: CloneGroup[];
  files: ComparedFile[];
}

/** tolva-metrics' duplicate detection over the checkout, at the scan floor jscpd runs at. */
export const engineDuplicatesTool: ToolRequirement = {
  ...tolvaMetricsTool,
  run: [
    'duplicates',
    '--min-tokens',
    String(scanFloor.minTokens),
    '--min-lines',
    String(scanFloor.minLines),
    '--root',
    '{root}',
  ],
};

/** Clone groups from tolva's engine, where it covers every language of the repository. */
export const engineDuplicates: Provider<EngineDuplicates> = {
  id: 'tolva-metrics-duplicates',
  appliesTo: (facts) => coversLanguages(facts),
  requires: { tools: [engineDuplicatesTool] },
  run: async ({ tools }) => parseEngineDuplicates((await tools.run(engineDuplicatesTool)).stdout),
};

/** The groups and files of the engine's JSON report; a schema it does not know is an error. */
export function parseEngineDuplicates(text: string): EngineDuplicates {
  const report = JSON.parse(text) as { schema?: unknown } & Partial<EngineDuplicates>;
  if (report.schema !== schema)
    throw new Error(`tolva-metrics duplicates schema ${String(report.schema)} is not ${schema}`);
  return { groups: report.groups ?? [], files: report.files ?? [] };
}

/** Each group as the pairs jscpd reports: its first location with every copy. */
export function engineClones({ groups }: EngineDuplicates): Clone[] {
  return groups.flatMap((group) => {
    const [first, ...copies] = group.locations.map(sideOf);
    if (first === undefined) return [];
    const { language: format, lines, tokens, fragment } = group;
    return copies.map((second) => ({ format, lines, tokens, first, second, fragment }));
  });
}

const schema = 1;

/**
 * The languages the engine has tables for, as facts name them, and those no duplicate check reads
 * (shell, Semgrep rules); in any other language jscpd finds the duplicates instead.
 */
const covered = new Set(['javascript', 'typescript', 'python', 'go', 'rust', 'jvm', 'ruby']);
const ignored = new Set(['shell', 'semgrep']);

function coversLanguages({ languages }: RepoFacts): boolean {
  return languages.every((language) => covered.has(language) || ignored.has(language));
}

function sideOf({ path, start, end }: CloneGroup['locations'][number]): BlockSide {
  return { path, startLine: start, endLine: end };
}
