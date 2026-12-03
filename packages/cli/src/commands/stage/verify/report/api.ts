import { isBreaking, type ApiChange } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { more, plural, table } from '../../../../runtime/report/markdown.ts';

const title = 'API';
const maxRows = 30;

/** The exported API's changes against the base: breaking ones first, then additions. */
export function apiSection({ outcome }: ReportInput): Section | undefined {
  const api = outcome.api;
  if (!api) return undefined;
  if (api.status === 'skipped')
    return { status: 'none', title, result: 'skipped', body: [`Skipped: ${api.reason ?? ''}`] };
  const breaking = api.changes.filter(isBreaking);
  const added = api.changes.length - breaking.length;
  const ordered = [...breaking, ...api.changes.filter((change) => !isBreaking(change))];
  return {
    status: breaking.length > 0 ? 'fail' : added > 0 ? 'info' : 'pass',
    title,
    result: resultOf(breaking.length, added, outcome.release !== undefined),
    body: [
      ...table(['Change', 'Export', 'Detail'], ordered.slice(0, maxRows).map(changeRow)),
      ...more(ordered.length - maxRows, 'changes'),
      ...(api.changes.length === 0 ? ['No exported function or method changed.'] : []),
    ],
  };
}

function resultOf(breaking: number, added: number, candidate: boolean): string {
  if (breaking + added === 0) return 'no change';
  const against = candidate ? ' since the last release' : '';
  return `${plural(breaking, 'breaking change')}, ${plural(added, 'addition')}${against}`;
}

function changeRow(change: ApiChange): string[] {
  const where = `\`${change.path}:${change.line}\` \`${change.name}\``;
  return [isBreaking(change) ? `breaking: ${change.kind}` : change.kind, where, change.detail];
}
