import { isBreaking, type ApiChange, type ReleaseCheck } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';

const title = 'API';
const maxRows = 30;

/** The exported API's changes against the base: public breaking ones first, internal ones after. */
export function apiSection({ outcome }: ReportInput): Section | undefined {
  const api = outcome.api;
  if (!api) return undefined;
  if (api.status === 'skipped')
    return { status: 'none', title, result: 'skipped', body: [`Skipped: ${api.reason ?? ''}`] };
  const ordered = [...api.changes].sort((a, b) => rank(a) - rank(b));
  const breaking = ordered.filter((change) => rank(change) === 0).length;
  return {
    status: breaking > 0 ? 'fail' : ordered.length > 0 || api.unmeasured?.length ? 'info' : 'pass',
    title,
    result: `${resultOf(ordered, sinceRelease(outcome.release))}${partial(api.unmeasured)}`,
    body: [
      ...table(['Change', 'Export', 'Detail'], ordered.slice(0, maxRows).map(changeRow)),
      ...more(ordered.length - maxRows, 'changes'),
      ...(ordered.length === 0 ? ['No exported function or method changed.'] : []),
      ...unmeasuredLines(api.unmeasured ?? []),
    ],
  };
}

/** Public breaking, internal breaking, public additions, internal additions. */
function rank(change: ApiChange): number {
  return (isBreaking(change) ? 0 : 2) + (change.public ? 0 : 1);
}

function resultOf(changes: readonly ApiChange[], candidate: boolean): string {
  if (changes.length === 0) return 'no change';
  const count = (wanted: number) => changes.filter((change) => rank(change) === wanted).length;
  const parts = [
    plural(count(0), 'breaking change'),
    ...(count(1) > 0 ? [plural(count(1), 'internal change')] : []),
    plural(count(2), 'addition'),
  ];
  return `${parts.join(', ')}${candidate ? ' since the last release' : ''}`;
}

/** Compared with the last release tag: a candidate with a tag that was resolved. */
function sinceRelease(release: ReleaseCheck | undefined): boolean {
  return release?.since !== undefined && release.tagMissing !== true;
}

function partial(unmeasured: readonly string[] | undefined): string {
  return unmeasured?.length ? ` (${plural(unmeasured.length, 'file')} not measured)` : '';
}

/** The files the engine could not read at the base or the head, which the diff did not judge. */
function unmeasuredLines(unmeasured: readonly string[]): string[] {
  if (unmeasured.length === 0) return [];
  const listed = unmeasured.slice(0, maxRows).map((path) => `\`${path}\``);
  return [
    `Not measured, so not compared or judged: the engine could not read or parse ${plural(unmeasured.length, 'file')} at the base or the head: ${listed.join(', ')}.`,
    ...more(unmeasured.length - maxRows, 'files'),
  ];
}

function changeRow(change: ApiChange): string[] {
  const where = `\`${change.path}:${change.line}\` \`${change.name}\``;
  const scope = change.public ? '' : ' (internal)';
  const label = isBreaking(change) ? `breaking: ${change.kind}` : change.kind;
  return [`${label}${scope}`, where, change.detail];
}
