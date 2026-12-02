import { codeMetrics, type Provider, type ToolRequirement } from '@tolva/plugin';

/** One function as tolva-metrics or lizard measured it; `path` is relative to the repository root. */
export interface FunctionMetrics {
  path: string;
  name: string;
  startLine: number;
  endLine: number;
  /** Lines of code without comments and blank lines. */
  nloc: number;
  /** Cyclomatic complexity. */
  ccn: number;
  parameters: number;
}

export const lizardTool: ToolRequirement = {
  name: 'lizard',
  version: '1.26.1',
  launcher: 'uvx',
  run: ['--csv', '{root}'],
};

/** Every function lizard finds in the commit, from its CSV output, where tolva-metrics cannot run. */
export const lizard: Provider<FunctionMetrics[]> = {
  id: 'lizard',
  requires: { tools: [lizardTool] },
  fallbackFor: codeMetrics.id,
  run: async ({ tools }) => parseLizardCsv((await tools.run(lizardTool)).stdout),
};

/** Rows of `lizard --csv`: nloc, ccn, tokens, parameters, length, location, file, name, signature, start, end. */
export function parseLizardCsv(text: string): FunctionMetrics[] {
  return text
    .split('\n')
    .map(csvFields)
    .filter((fields) => fields.length >= 11 && /^\d+$/.test(fields[1] ?? ''))
    .map((fields) => ({
      path: (fields[6] ?? '').replace(/^\.\//, ''),
      name: fields[7] ?? '',
      startLine: Number(fields[9]),
      endLine: Number(fields[10]),
      nloc: Number(fields[0]),
      ccn: Number(fields[1]),
      parameters: Number(fields[3]),
    }));
}

/** The fields of one CSV line; double quotes enclose fields and `""` escapes a quote. */
export function csvFields(line: string): string[] {
  const trimmed = line.trim();
  if (trimmed === '') return [];
  const pattern = /(?:^|,)("(?:[^"]|"")*"|[^,]*)/g;
  return [...trimmed.matchAll(pattern)].map((match) => unquote(match[1] ?? ''));
}

function unquote(field: string): string {
  return field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field;
}
