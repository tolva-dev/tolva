import { outputIfRan, type RuleInput } from '@tolva/core';
import { codeMetrics, isGenerated, isTestFile } from '@tolva/plugin';
import { engineFunctions } from './engine.ts';
import { lizard, type FunctionMetrics } from './lizard.ts';

/** Non-test, non-generated functions from the engine, or from lizard where the engine did not run. */
export function measuredFunctions(input: RuleInput): FunctionMetrics[] {
  const engine = outputIfRan(input, codeMetrics);
  const functions = engine ? engineFunctions(engine) : (outputIfRan(input, lizard) ?? []);
  return functions.filter((fn) => isProduct(fn.path, input));
}

function isProduct(path: string, { ecosystems }: RuleInput): boolean {
  return !isTestFile(path) && !isGenerated(path, ecosystems);
}
