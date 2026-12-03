import type { Provider, ToolRequirement } from '@tolva/plugin';
import { scanFloor, type BlockSide, type Clone } from './clone.ts';
import { engineDuplicates } from './engine.ts';

/** jscpd at a pinned version over the checkout; it parses source text and runs nothing from it. */
export const jscpdTool: ToolRequirement = {
  name: 'jscpd',
  version: '5.4.3',
  launcher: 'npx',
  run: [
    '--min-tokens',
    String(scanFloor.minTokens),
    '--min-lines',
    String(scanFloor.minLines),
    '--reporters',
    'json',
    '--output',
    '{output}',
    '--absolute',
    '--silent',
    '--no-tips',
    '{root}',
  ],
};

export const reportFile = 'jscpd-report.json';

/** Every clone jscpd finds in the commit, where tolva-metrics cannot run. */
export const jscpd: Provider<Clone[]> = {
  id: 'jscpd',
  requires: { tools: [jscpdTool] },
  fallbackFor: engineDuplicates.id,
  run: async ({ tools }) => {
    const report = (await tools.run(jscpdTool)).files.get(reportFile);
    if (report === undefined) throw new Error(`jscpd wrote no ${reportFile}`);
    return parseJscpdReport(report);
  },
};

interface JscpdSide {
  name: string;
  start: number;
  end: number;
}

interface JscpdDuplicate {
  format: string;
  lines: number;
  tokens: number;
  fragment?: string;
  firstFile: JscpdSide;
  secondFile: JscpdSide;
}

/** The `duplicates` of jscpd's JSON report. */
export function parseJscpdReport(text: string): Clone[] {
  const report = JSON.parse(text) as { duplicates?: JscpdDuplicate[] };
  return (report.duplicates ?? []).map((duplicate) => ({
    format: duplicate.format,
    lines: duplicate.lines,
    tokens: duplicate.tokens,
    first: sideOf(duplicate.firstFile),
    second: sideOf(duplicate.secondFile),
    fragment: duplicate.fragment ?? '',
  }));
}

function sideOf(side: JscpdSide): BlockSide {
  return { path: side.name.replace(/^\.\//, ''), startLine: side.start, endLine: side.end };
}
