import { decisionMarker, type DecisionMark } from '../outbound/decision-marker.ts';
import { improveMarker, type ImproveMarker } from '../outbound/improve-marker.ts';
import { releaseMarker } from '../outbound/release-marker.ts';
import { workTypeMarker } from '../outbound/work-type-marker.ts';
import { claimCasesMarker } from '../outbound/claim-cases-marker.ts';
import {
  fingerprintMarker,
  ownMarker,
  reviewMarker,
  reviseBlockedMarker,
  reviseMarker,
  reviseUpdateMarker,
} from '../outbound/markers.ts';
import { outboundText } from '../outbound/outbound.ts';
import type { Write, WriteKind, WriteOf, WritePayloads } from './write.ts';

/** The field limits text is truncated to on its way out. */
export const textLimits = {
  body: 60_000,
  title: 200,
  description: 140,
  annotation: 4_000,
} as const;

/**
 * The write as it leaves the machine: every text field through `outboundText`, then the markers
 * its kind needs, and tolva's own marker on all but an answer. Callers never write markers.
 */
export function renderWrite(write: Write): Write {
  const render = renderers[write.kind] as (payload: unknown) => unknown;
  return { ...write, payload: render(write.payload) } as Write;
}

/**
 * An issue body tolva writes: sanitized content, then `markers` (which a marker function in
 * `outbound/` made), the fingerprint, and tolva's own marker.
 */
export function renderIssueBody(
  body: string,
  fingerprint: string,
  markers: readonly string[] = [],
): string {
  return marked(bodyText(body), ...markers, fingerprintMarker(fingerprint));
}

/** A title as it leaves the machine. */
export function renderTitle(title: string): string {
  return outboundText(title, textLimits.title);
}

type Renderers = { [K in WriteKind]: (payload: WritePayloads[K]) => WritePayloads[K] };

const renderers: Renderers = {
  comment: ({ body, verbatim, ...binding }) => ({
    body: marked(verbatim ? body : bodyText(body), headMarker(binding)),
    ...(binding.head !== undefined && { head: binding.head }),
    ...(binding.base !== undefined && { base: binding.base }),
    ...(verbatim && { verbatim }),
    ...(binding.blocked && { blocked: binding.blocked }),
    ...(binding.update && { update: binding.update }),
  }),
  'summary-comment': ({ marker, body }) => ({ marker, body: marked(bodyText(body)) }),
  answer: ({ body }) => ({ body: bodyText(body) }),
  label: (payload) => payload,
  status: (payload) => ({
    ...payload,
    description: outboundText(payload.description, textLimits.description),
  }),
  'check-run': (payload) => renderCheckRun(payload),
  review: (payload) => renderReview(payload),
  'issue-create': (payload) => ({
    ...payload,
    title: renderTitle(payload.title),
    body: renderIssueBody(payload.body, payload.fingerprint, decisionMarkers(payload.decision)),
  }),
  'issue-update': ({ title, body, ...rest }) => ({
    ...rest,
    ...(title !== undefined && { title: renderTitle(title) }),
    ...(body !== undefined && {
      body: renderIssueBody(body, rest.fingerprint, decisionMarkers(rest.decision)),
    }),
  }),
  'issue-close': (payload) => payload,
  'discussion-summary': ({ body, ...rest }) => ({ ...rest, body: bodyText(body) }),
  'pull-open': ({ improve, workType, cases, release, ...payload }) => ({
    ...payload,
    title: renderTitle(payload.title),
    body: marked(
      bodyText(payload.body),
      ...pullMarkers(improve, workType),
      ...casesMarkers(cases),
      release ? releaseMarker(release) : '',
    ),
    ...(improve && { improve }),
    ...(workType && { workType }),
    ...(cases && { cases }),
    ...(release && { release }),
  }),
  'pull-body': ({ body, head, verbatim }) => ({
    body: marked(verbatim ? body : bodyText(body), reviseMarker(head)),
    head,
    ...(verbatim && { verbatim }),
  }),
  push: (payload) => payload,
  'update-branch': (payload) => payload,
  merge: ({ sha, title }) => ({ sha, title: renderTitle(title) }),
  'pull-close': (payload) => payload,
  release: ({ title, body, ...rest }) => ({
    ...rest,
    title: renderTitle(title),
    body: marked(bodyText(body)),
  }),
};

function renderCheckRun({ title, summary, annotations, ...rest }: WriteOf<'check-run'>['payload']) {
  return {
    ...rest,
    title: renderTitle(title),
    summary: marked(bodyText(summary)),
    annotations: annotations.map(({ title: heading, message, ...place }) => ({
      ...place,
      ...(heading !== undefined && { title: renderTitle(heading) }),
      message: outboundText(message, textLimits.annotation),
    })),
  };
}

function renderReview({ marker, comments, ...rest }: WriteOf<'review'>['payload']) {
  return {
    ...rest,
    body: marked(bodyText(rest.body), marker ? reviewMarker(marker) : ''),
    comments: comments.map((comment) => ({ ...comment, body: marked(bodyText(comment.body)) })),
    ...(marker && { marker }),
  };
}

function pullMarkers(improve: ImproveMarker | undefined, workType: string | undefined): string[] {
  return [improve ? improveMarker(improve) : '', workType ? workTypeMarker(workType) : ''];
}

function casesMarkers(cases: readonly string[] | undefined): string[] {
  return (cases ?? []).map(claimCasesMarker);
}

function decisionMarkers(mark: DecisionMark | undefined): string[] {
  return mark ? [decisionMarker(mark)] : [];
}

function headMarker({ head, base, blocked, update }: Omit<WritePayloads['comment'], 'body'>) {
  if (head === undefined) return '';
  if (blocked) return reviseBlockedMarker(head, base);
  return update ? reviseUpdateMarker(head, base) : reviseMarker(head, base);
}

function bodyText(text: string): string {
  return outboundText(text, textLimits.body);
}

function marked(text: string, ...markers: string[]): string {
  return [text, ...markers.filter(Boolean), ownMarker].join('\n\n');
}
