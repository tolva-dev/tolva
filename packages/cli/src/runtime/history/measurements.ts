import {
  indicatorEvents,
  repositorySubject,
  snapshotEvent,
  subjectText,
  type CheckReport,
  type MeasurementScope,
} from '@tolva/core';
import { slugOf } from '@tolva/forge';
import { originOf } from '../forge/forge.ts';
import type { Registry } from '../registry.ts';
import { gitOrUndefined } from '../git/git.ts';
import type { EventRecorder } from './events.ts';

/** `signal/snapshot` and one `indicator/value` per indicator; the set only on a new digest. */
export function recordMeasurement(
  events: EventRecorder,
  scope: MeasurementScope,
  report: CheckReport,
): void {
  const subject = subjectText(scope.subject);
  const [last] = events.query({ repo: scope.repo, kind: 'signal/snapshot', subject, limit: 1 });
  const previous = last?.kind === 'signal/snapshot' ? last.payload.digest : undefined;
  [snapshotEvent(scope, report, previous), ...indicatorEvents(scope, report)].forEach(
    events.record,
  );
}

/** The repository at HEAD, named by origin; none outside a repository with a known forge. */
export async function repositoryScope(
  root: string,
  forges?: Registry['forges'],
): Promise<MeasurementScope | undefined> {
  const origin = await originOf(root, forges).catch(() => undefined);
  if (!origin) return undefined;
  const head = await gitOrUndefined(root, ['rev-parse', 'HEAD']);
  return { repo: slugOf(origin.repo), subject: repositorySubject, version: head?.trim() ?? null };
}
