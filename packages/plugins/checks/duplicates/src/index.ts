import { signalOf, type Module, type Plugin, type Rule } from '@tolva/plugin';
import type { BlockSide, Clone } from './clone.ts';
import { engineDuplicates } from './engine.ts';
import { jscpd } from './jscpd.ts';
import { defaults, reviewedClones } from './reviewed.ts';
import { duplicatedLines, duplicatedRatio } from './values.ts';

export { scanFloor, type BlockSide, type Clone } from './clone.ts';
export {
  engineClones,
  engineDuplicates,
  engineDuplicatesTool,
  parseEngineDuplicates,
  type CloneGroup,
  type ComparedFile,
  type EngineDuplicates,
} from './engine.ts';
export { jscpd, jscpdTool, parseJscpdReport } from './jscpd.ts';
export { duplicatedLines, duplicatedRatio } from './values.ts';

export const duplicateBlock: Rule = {
  id: 'duplicates/block',
  summary:
    'Blocks of code repeated in two places (modules.duplicates.minTokens, default 50, and minLines, default 5)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [engineDuplicates.id, jscpd.id],
  thresholds: [
    { key: 'minTokens', default: defaults.minTokens },
    { key: 'minLines', default: defaults.minLines },
  ],
  brief:
    'The same block of code appears in both locations. Extract it into one well-named function or module that both call, placed where both can import it. Keep behavior and public signatures unchanged.',
  detect: (input) => reviewedClones(input).map(cloneSignal),
};

export const duplicates: Module = {
  id: 'duplicates',
  summary: 'Duplicated code, found by tolva-metrics, or by jscpd without it and in other languages',
  appliesTo: (facts) => facts.languages.length > 0,
  providers: [engineDuplicates, jscpd],
  rules: [duplicateBlock, duplicatedLines, duplicatedRatio],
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

function place(side: BlockSide): string {
  return `${side.path}:${side.startLine}-${side.endLine}`;
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-duplicates', modules: [duplicates] };

export default plugin;
