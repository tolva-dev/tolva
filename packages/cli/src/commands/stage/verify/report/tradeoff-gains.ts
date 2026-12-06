import {
  gainCounts,
  gainKindLabels,
  gainKinds,
  gainSummary,
  type GainCount,
  type GainItem,
  type GainsOutcome,
} from '@tolva/core';
import { at, type Links } from '../../../../runtime/report/links.ts';
import { capped, table } from '../../../../runtime/report/markdown.ts';

const maxItems = 10;

/** The gains beside the deltas: per kind counts, then each added and removed, placed. */
export function gainLines(links: Links, gains: GainsOutcome | undefined): string[] {
  if (!gains) return [];
  if (gains.status === 'skipped') return ['', `**Gains:** not measured (${gains.reason}).`];
  const counts = gainCounts(gains);
  if (counts.length === 0)
    return ['', '**Gains:** no entry point, behavior test, or claim added or removed.'];
  const head = (item: GainItem) => `- added ${named(item)} at ${at(links, item.path, item.line)}`;
  const base = (item: GainItem) => `- removed ${named(item)} (was \`${item.path}:${item.line}\`)`;
  return [
    '',
    `**Gains:** ${gainSummary(counts)}.`,
    '',
    ...table(['Gain', 'Added', 'Removed'], counts.map(countRow)),
    '',
    ...capped(byKind(gains.added), maxItems, head, 'added'),
    ...capped(byKind(gains.removed), maxItems, base, 'removed'),
  ];
}

/** Entry points first, then tests and claims, as `gainKinds` orders them. */
function byKind(items: readonly GainItem[]): GainItem[] {
  return [...items].sort((a, b) => gainKinds.indexOf(a.kind) - gainKinds.indexOf(b.kind));
}

function countRow({ kind, added, removed }: GainCount): string[] {
  return [gainKindLabels[kind], `+${added}`, removed > 0 ? `−${removed}` : '0'];
}

function named({ kind, name }: GainItem): string {
  return `${kind} \`${name}\``;
}
