import {
  isGenerated,
  isTestFile,
  outputIfRan,
  type Ecosystem,
  type RuleInput,
} from '@tolva/plugin';
import { scanFloor, type Clone } from './clone.ts';
import { engineClones, engineDuplicates } from './engine.ts';
import { jscpd } from './jscpd.ts';

export const defaults = { minTokens: 50, minLines: 5 };

/**
 * The clones `duplicates/block` reports: from the engine, or from jscpd where the engine did not
 * run, at the module's thresholds, outside generated files and documentation, not only between
 * tests.
 */
export function reviewedClones(input: RuleInput): Clone[] {
  const min = {
    minTokens: limitOf(input.config, 'minTokens'),
    minLines: limitOf(input.config, 'minLines'),
  };
  return measuredClones(input)
    .filter((clone) => clone.tokens >= min.minTokens && clone.lines >= min.minLines)
    .filter((clone) => isReviewed(clone, input.ecosystems));
}

/** Whether a path counts toward the product's own code: not a test, not generated. */
export function isProduct(path: string, { ecosystems }: RuleInput): boolean {
  return !isTestFile(path) && !isGenerated(path, ecosystems);
}

function measuredClones(input: RuleInput): Clone[] {
  const engine = outputIfRan(input, engineDuplicates);
  return engine ? engineClones(engine) : (outputIfRan(input, jscpd) ?? []);
}

/** Data and documentation formats, whose repetition no extraction removes. */
const dataFormats = new Set(['json', 'yaml', 'toml', 'xml', 'markdown', 'csv', 'ini']);
const documentation = /\.(md|mdx|markdown|txt|rst|adoc)$/;

function isReviewed({ format, first, second }: Clone, ecosystems: readonly Ecosystem[]): boolean {
  const sides = [first.path, second.path];
  if (dataFormats.has(format) || sides.some((path) => documentation.test(path))) return false;
  return !sides.some((path) => isGenerated(path, ecosystems)) && !sides.every(isTestFile);
}

/** A module option, never below the floor the providers scanned at. */
function limitOf(config: unknown, key: keyof typeof defaults): number {
  const value = (config as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'number' ? Math.max(value, scanFloor[key]) : defaults[key];
}
