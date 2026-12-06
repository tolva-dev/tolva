import type { IntentRules, RecipeResult } from '@tolva/core';
import { stepEdit } from '../../../runtime/recipes/agent.ts';
import type { RecipeOutcome } from '../../../runtime/recipes/run.ts';
import { fixOutcome, type FixOutcome } from './agent-fix.ts';
import type { Fixed } from './fix-outcome.ts';

/**
 * Pure apart from reading the outcome: the climb's edit as a fix when every gate passed; a gate
 * that stopped the recipe after a kept climb leaves it unfixed with that gate's detail.
 */
export function perfOutcome(
  outcome: RecipeOutcome,
  evidence: RecipeResult,
  rules: IntentRules,
): FixOutcome {
  const climbed = outcome.steps.find((step) => step.step === 'climb');
  if (!climbed?.output)
    return { ok: false, outcome: 'unfixed', detail: stopped(outcome), evidence };
  const fixed = fixOutcome(stepEdit<'fix-signals', Fixed>(outcome, 'climb'), rules);
  if (fixed.ok && outcome.status === 'failed')
    return { ok: false, outcome: 'unfixed', detail: stopped(outcome), evidence };
  return { ...fixed, evidence };
}

function stopped(outcome: RecipeOutcome): string {
  if (outcome.status === 'passed') return 'the recipe ran no climb';
  const step = outcome.steps.find((each) => each.step === outcome.stoppedAt);
  return `the ${outcome.stoppedAt} gate failed: ${step?.detail ?? 'no detail'}`;
}
