import {
  isGenerated,
  isTestFile,
  outputOf,
  signalOf,
  type Ecosystem,
  type Module,
  type Plugin,
  type Rule,
} from '@tolva/plugin';
import { jscpd, jscpdTool, scanFloor, type BlockSide, type Clone } from './jscpd.ts';

export { jscpd, jscpdTool, parseJscpdReport, type BlockSide, type Clone } from './jscpd.ts';

const defaults = { minTokens: 50, minLines: 5 };

export const duplicateBlock: Rule = {
  id: 'duplicates/block',
  summary:
    'Blocks of code repeated in two places (modules.duplicates.minTokens, default 50, and minLines, default 5)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [jscpd.id],
  thresholds: [
    { key: 'minTokens', default: defaults.minTokens },
    { key: 'minLines', default: defaults.minLines },
  ],
  brief:
    'The same block of code appears in both locations. Extract it into one well-named function or module that both call, placed where both can import it. Keep behavior and public signatures unchanged.',
  detect: (input) => {
    const min = {
      minTokens: limitOf(input.config, 'minTokens'),
      minLines: limitOf(input.config, 'minLines'),
    };
    return outputOf(input, jscpd)
      .filter((clone) => clone.tokens >= min.minTokens && clone.lines >= min.minLines)
      .filter((clone) => isReviewed(clone, input.ecosystems))
      .map(cloneSignal);
  },
};

export const duplicates: Module = {
  id: 'duplicates',
  summary: 'Duplicated code in any language, found by jscpd',
  appliesTo: (facts) => facts.languages.length > 0,
  requires: { tools: [jscpdTool] },
  providers: [jscpd],
  rules: [duplicateBlock],
};

function cloneSignal(clone: Clone) {
  const { first, second } = clone;
  return signalOf(duplicateBlock, 'duplicates', {
    target: { kind: 'clone', id: `${first.path}#${second.path}` },
    location: { path: first.path, startLine: first.startLine, endLine: first.endLine },
    message: `${place(first)} duplicates ${place(second)} (${clone.lines} lines, ${clone.tokens} tokens)`,
    value: { format: clone.format, lines: clone.lines, tokens: clone.tokens, first, second },
    key: [first.path, second.path, clone.fragment],
    fixable: 'agent',
  });
}

/** Data and documentation formats, whose repetition no extraction removes. */
const dataFormats = new Set(['json', 'yaml', 'toml', 'xml', 'markdown', 'csv', 'ini']);
const documentation = /\.(md|mdx|markdown|txt|rst|adoc)$/;

/** Code clones outside generated files and documentation, and not only between tests. */
function isReviewed({ format, first, second }: Clone, ecosystems: readonly Ecosystem[]): boolean {
  const sides = [first.path, second.path];
  if (dataFormats.has(format) || sides.some((path) => documentation.test(path))) return false;
  return !sides.some((path) => isGenerated(path, ecosystems)) && !sides.every(isTestFile);
}

function place(side: BlockSide): string {
  return `${side.path}:${side.startLine}-${side.endLine}`;
}

/** A module option, never below the floor jscpd scanned at. */
function limitOf(config: unknown, key: keyof typeof defaults): number {
  const value = (config as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'number' ? Math.max(value, scanFloor[key]) : defaults[key];
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-duplicates', modules: [duplicates] };

export default plugin;
