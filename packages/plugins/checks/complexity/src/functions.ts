import { outputIfRan, type RuleInput } from '@tolva/core';
import { codeMetrics, isGenerated, isTestFile, type MeasuredFunction } from '@tolva/plugin';
import { engineFunctions } from './engine.ts';
import { lizard, type FunctionMetrics } from './lizard.ts';

/** Non-test, non-generated functions from the engine, or from lizard where the engine did not run. */
export function measuredFunctions(input: RuleInput): FunctionMetrics[] {
  const engine = outputIfRan(input, codeMetrics);
  const functions = engine ? engineFunctions(engine) : (outputIfRan(input, lizard) ?? []);
  return functions.filter((fn) => isProduct(fn.path, input));
}

/** The engine's non-test, non-generated functions, or undefined where it did not run. */
export function engineMeasured(input: RuleInput): MeasuredFunction[] | undefined {
  return outputIfRan(input, codeMetrics)
    ?.filter((file) => isProduct(file.path, input))
    .flatMap((file) => file.functions);
}

function isProduct(path: string, { ecosystems }: RuleInput): boolean {
  return !isTestFile(path) && !isGenerated(path, ecosystems);
}
