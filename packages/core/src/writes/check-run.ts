import type { FindingEffect, Judged } from '../judgment/verdicts.ts';
import type { Annotation, WriteOf } from './write.ts';

/** The findings that name a line, as annotations: blocking ones first. */
export function findingAnnotations(findings: readonly Judged[]): Annotation[] {
  return [...findings]
    .sort((a, b) => effectOrder[a.effect] - effectOrder[b.effect])
    .flatMap((finding) => {
      const { path, line } = finding.evidence ?? {};
      if (!path || !line) return [];
      const { severity, check: title, message } = finding;
      return [{ path, line, severity, title, message }];
    });
}

/** The check run as the commit status a credential without check runs posts instead. */
export function checkRunAsStatus(write: WriteOf<'check-run'>): WriteOf<'status'> {
  const { sha, name: context, conclusion: state, title: description } = write.payload;
  return { ...write, kind: 'status', payload: { sha, context, state, description } };
}

/** The check run with no more annotations than the forge takes on one run. */
export function capAnnotations(
  write: WriteOf<'check-run'>,
  limit: number | undefined,
): WriteOf<'check-run'> {
  if (limit === undefined || write.payload.annotations.length <= limit) return write;
  const annotations = write.payload.annotations.slice(0, limit);
  return { ...write, payload: { ...write.payload, annotations } };
}

const effectOrder: Record<FindingEffect, number> = { reject: 0, block: 1, decide: 2, inform: 3 };
