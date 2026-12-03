import {
  codeMetrics,
  measuredProductFiles,
  signalOf,
  type MeasuredFile,
  type Rule,
  type RuleInput,
} from '@tolva/plugin';
import { defaultOf, limitOf } from './options.ts';

const thresholds = [
  { key: 'maxFunctions', default: defaultOf('maxFunctions') },
  { key: 'maxExports', default: defaultOf('maxExports') },
];

export const godFile: Rule = {
  id: 'smells/god-file',
  summary:
    'Non-test source files with more named functions (modules.smells.maxFunctions, default 50) or exported functions (modules.smells.maxExports, default 30) than the budget',
  aspect: 'maintainability',
  severity: 'low',
  uses: [codeMetrics.id],
  thresholds,
  brief:
    'Split this file into smaller modules along its existing responsibilities. Move code without changing behavior, keep the public exports working, and update imports.',
  detect: (input) =>
    godFilesOf(input).map(({ file, named, exported }) =>
      signalOf(godFile, 'smells', {
        target: { kind: 'file', id: file.path },
        location: { path: file.path, startLine: 1 },
        message: `${named} named and ${exported} exported functions, over the budget of ${limitOf(input.config, 'maxFunctions')} and ${limitOf(input.config, 'maxExports')}`,
        value: { functions: named, exported },
        key: [file.path],
        fixable: 'agent',
      }),
    ),
};

export const godFiles: Rule = {
  id: 'smells/god-files',
  summary:
    'Non-test source files over the function or export budget of smells/god-file (raw value)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [codeMetrics.id],
  thresholds,
  detect: () => [],
  metric: {
    direction: 'down',
    unit: 'files',
    informational: true,
    value: (input) => (measuredProductFiles(input) ? godFilesOf(input).length : undefined),
  },
};

interface GodFile {
  file: MeasuredFile;
  named: number;
  exported: number;
}

/** Non-test files over either budget, with their counts. */
function godFilesOf(input: RuleInput): GodFile[] {
  const [maxFunctions, maxExports] = [
    limitOf(input.config, 'maxFunctions'),
    limitOf(input.config, 'maxExports'),
  ];
  return (measuredProductFiles(input) ?? [])
    .map((file) => ({
      file,
      named: file.functions.filter((fn) => fn.name !== '(anonymous)').length,
      exported: file.functions.filter((fn) => fn.exported).length,
    }))
    .filter(({ named, exported }) => named > maxFunctions || exported > maxExports);
}
