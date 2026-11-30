import { landLabels, progressOn, type LandProgress } from '@tolva/core';
import type { LandSnapshot } from './snapshot.ts';
import type { LandState, LandStep } from './steps.ts';

/**
 * The progress label a pull request in this step carries, or none. Between steps (mergeability
 * being computed, or the head verified again after an update) it keeps the one it has.
 */
export function progressFor(step: LandStep, snapshot: LandSnapshot): string | undefined {
  if (isProgress(step.state)) return landLabels[step.state];
  return settling(step.state, snapshot) ? progressOn(snapshot.labels) : undefined;
}

function isProgress(state: LandState): state is LandProgress {
  return state in landLabels;
}

function settling(state: LandState, snapshot: LandSnapshot): boolean {
  return state === 'pending' || (state === 'unverified' && snapshot.verifying);
}
