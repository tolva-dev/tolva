import { isBreaking, type ApiChange } from '@tolva/core';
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
    status: breaking > 0 ? 'fail' : ordered.length > 0 ? 'info' : 'pass',
    title,
    result: resultOf(ordered, outcome.release !== undefined),
    body: [
      ...table(['Change', 'Export', 'Detail'], ordered.slice(0, maxRows).map(changeRow)),
      ...more(ordered.length - maxRows, 'changes'),
      ...(ordered.length === 0 ? ['No exported function or method changed.'] : []),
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

function changeRow(change: ApiChange): string[] {
  const where = `\`${change.path}:${change.line}\` \`${change.name}\``;
  const scope = change.public ? '' : ' (internal)';
  const label = isBreaking(change) ? `breaking: ${change.kind}` : change.kind;
  return [`${label}${scope}`, where, change.detail];
}
