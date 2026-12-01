import type { InvestigateSetupResult } from '@tolva/plugin';
import { plainCommandIssue } from './drafted-cases.ts';

/** A smoke check as `verify.runtime.smoke` takes it. */
export interface SuggestedSmokeCheck {
  name: string;
  run: string;
  expect?: { stdout: string };
}

export interface CheckedSetup {
  setup?: string;
  smoke: SuggestedSmokeCheck[];
  /** Each investigated command left out, with why. */
  rejected: string[];
}

/** The investigated setup and smoke checks whose commands are plain local lines and texts one line. */
export function checkInvestigatedSetup(result: InvestigateSetupResult): CheckedSetup {
  const setupIssue = result.setup === null ? undefined : plainCommandIssue(result.setup);
  const smoke = result.smoke.map((check) => ({ check, issue: smokeIssue(check) }));
  return {
    ...(result.setup !== null && !setupIssue && { setup: result.setup.trim() }),
    smoke: smoke.flatMap(({ check, issue }) => (issue ? [] : [smokeCheckOf(check)])),
    rejected: [
      ...(setupIssue ? [`setup "${result.setup}": ${setupIssue}`] : []),
      ...smoke.flatMap(({ check, issue }) => (issue ? [`smoke "${check.run}": ${issue}`] : [])),
    ],
  };
}

type InvestigatedCheck = InvestigateSetupResult['smoke'][number];

function smokeIssue(check: InvestigatedCheck): string | undefined {
  if (!isTextLine(check.name)) return `its name is not one line of up to ${textLimit} characters`;
  if (check.stdout !== null && !isTextLine(check.stdout))
    return `its expected stdout is not one line of up to ${textLimit} characters`;
  return plainCommandIssue(check.run);
}

const textLimit = 80;

function isTextLine(text: string): boolean {
  return text.trim() !== '' && text.length <= textLimit && !/[\r\n\0]/.test(text);
}

function smokeCheckOf({ name, run, stdout }: InvestigatedCheck): SuggestedSmokeCheck {
  return { name: name.trim(), run: run.trim(), ...(stdout && { expect: { stdout } }) };
}
