import {
  readWorkTypeMarker,
  type Classification,
  type EventReader,
  type RunEvent,
} from '@tolva/core';
import { slugOf } from '@tolva/forge';
import { textDigest } from './judge.ts';
import type { PullTypeInput } from './classify.ts';

type Classified = Extract<RunEvent, { kind: 'work/classified' }>;

/** Records `work/classified` on the pull request unless this head already has the same one. */
export function recordOnce(input: PullTypeInput, classification: Classification, recipe: string) {
  const { ctx, forge, pull, head, profile } = input;
  const repo = slugOf(forge.repo);
  const subject = { kind: 'pull' as const, number: pull.number };
  const earlier = classifiedOn(ctx.events.query, repo, `pull/${pull.number}`);
  const same = earlier.some(
    ({ version, payload }) =>
      version === head &&
      payload.workType === classification.workType &&
      payload.source === classification.source,
  );
  if (same) return;
  const digest = classification.source === 'judgment' && profile.text && textDigest(profile.text);
  const payload = { ...classification, recipe, ...(digest && { digest }) };
  ctx.events.record({ repo, subject, version: head, kind: 'work/classified', payload });
}

/**
 * The work type a Build pull request was built as: the work-type marker the writer put in its
 * body, else the type the planned issue it implements (`Implements #N`) was last classified as.
 * Both are read only from tolva's own Build branches; undefined for other origins.
 */
export function plannedOf(
  read: EventReader,
  repo: string,
  pull: { body: string },
  origin: string,
): string | undefined {
  if (origin !== 'build') return undefined;
  const issue = /^Implements #(\d+)\b/m.exec(pull.body)?.[1];
  return (
    readWorkTypeMarker(pull.body) ??
    (issue && classifiedOn(read, repo, `issue/${issue}`)[0]?.payload.workType)
  );
}

function classifiedOn(read: EventReader, repo: string, subject: string): Classified[] {
  return read({ repo, kind: 'work/classified', subject, limit: 50 }).filter(
    (event): event is Classified => event.kind === 'work/classified',
  );
}
