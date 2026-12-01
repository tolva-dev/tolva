import type { AgentReport } from '@tolva/agents';
import { revisionOf } from '@tolva/core';

type ReportedItem = AgentReport<'plan-spec'>['result']['items'][number];

/** A plan item; a plan recorded before items had a work type and a diff budget lacks them. */
export type PlanItem = Omit<ReportedItem, 'workType' | 'diffBudget'> &
  Partial<Pick<ReportedItem, 'workType' | 'diffBudget'>>;

/** Pure: the digest that names a plan, kept in the idea's discussion mark. */
export function planRevision(items: readonly PlanItem[]): string {
  return revisionOf(JSON.stringify(items.map(canonical))).slice(0, 12);
}

/** Pure: the running summary with its plan section, put last, replacing an earlier one. */
export function withPlan(
  summary: string,
  items: readonly PlanItem[],
  numbers: ReadonlyMap<string, number> = new Map(),
): string {
  return [withoutPlan(summary), planSection(items, numbers)].filter(Boolean).join('\n\n');
}

/** Pure: the running summary without its plan section, so the idea is planned again. */
export function withoutPlan(summary: string): string {
  const start = summary.search(headingPattern);
  return (start < 0 ? summary : summary.slice(0, start)).trim();
}

/** Pure: the plan a running summary lists, as `withPlan` lays it out; issue numbers are not read. */
export function planIn(summary: string): PlanItem[] | undefined {
  const start = summary.search(headingPattern);
  if (start < 0) return undefined;
  const items = readLines(summary.slice(start).split('\n').slice(2));
  return items && items.length > 0 ? items : undefined;
}

/** The item with its fields in one order, so a plan read back digests as the one written. */
function canonical(item: PlanItem): PlanItem {
  const { key, title, body, featureClaims, dependsOn, workType, diffBudget } = item;
  const claims = featureClaims.map(({ feature, claim }) => ({ feature, claim }));
  return {
    ...{ key, title, body, featureClaims: claims, dependsOn: [...dependsOn] },
    ...(workType !== undefined && { workType }),
    ...(diffBudget !== undefined && { diffBudget }),
  };
}

const headingPattern = /^\*\*Plan\*\* · revision `[0-9a-f]+`$/m;

function planSection(items: readonly PlanItem[], numbers: ReadonlyMap<string, number>): string {
  const heading = `**Plan** · revision \`${planRevision(items)}\``;
  return [heading, items.map((item) => itemLines(item, numbers.get(item.key))).join('\n')].join(
    '\n\n',
  );
}

function itemLines(item: PlanItem, number: number | undefined): string {
  const issue = number === undefined ? '' : ` · #${number}`;
  const claims = item.featureClaims.map(
    ({ feature, claim }) => `  - Makes pass: \`${feature}\`: ${claim}`,
  );
  const after = item.dependsOn.map((key) => `\`${key}\``).join(', ');
  const body = item.body.split('\n').map((line) => `  >${line === '' ? '' : ` ${line}`}`);
  return [
    `- [ ] \`${item.key}\`: ${item.title}${issue}`,
    ...typeLines(item),
    ...claims,
    ...(after === '' ? [] : [`  - Depends on: ${after}`]),
    ...body,
  ].join('\n');
}

function typeLines({ workType, diffBudget }: PlanItem): string[] {
  if (workType === undefined || diffBudget === undefined) return [];
  return [`  - Work type: \`${workType}\` · diff budget ${diffBudget} lines`];
}

interface ReadItem {
  item: PlanItem;
  body: string[];
}

function readLines(lines: readonly string[]): PlanItem[] | undefined {
  const read = lines.reduce<ReadItem[] | undefined>(readLine, []);
  return read?.map(({ item, body }) => ({ ...item, body: body.join('\n') }));
}

function readLine(items: ReadItem[] | undefined, line: string): ReadItem[] | undefined {
  if (!items) return undefined;
  const head = /^- \[[ x]\] `([a-z0-9][a-z0-9-]*)`: (.*?)(?: · #\d+)?$/.exec(line);
  if (head) return [...items, { item: newItem(head[1] ?? '', head[2] ?? ''), body: [] }];
  const last = items.at(-1);
  const changed = last && readDetail(last, line);
  if (changed) return [...items.slice(0, -1), changed];
  return line.trim() === '' ? items : undefined;
}

function readDetail(read: ReadItem, line: string): ReadItem | undefined {
  return detailReaders.reduce<ReadItem | undefined>(
    (found, reader) => found ?? reader(read, line) ?? undefined,
    undefined,
  );
}

const detailReaders: ((read: ReadItem, line: string) => ReadItem | null)[] = [
  ({ item, body }, line) => {
    const claim = /^ {2}- Makes pass: `([a-z0-9][a-z0-9-]*)`: (.+)$/.exec(line);
    const added = { feature: claim?.[1] ?? '', claim: claim?.[2] ?? '' };
    return claim && { item: { ...item, featureClaims: [...item.featureClaims, added] }, body };
  },
  ({ item, body }, line) => {
    const typed = /^ {2}- Work type: `([a-z0-9][a-z0-9:-]*)` · diff budget (\d+) lines$/.exec(line);
    const diffBudget = Number(typed?.[2]);
    return typed && { item: { ...item, workType: typed[1] ?? '', diffBudget }, body };
  },
  ({ item, body }, line) => {
    const after = /^ {2}- Depends on: (.+)$/.exec(line);
    return after && { item: { ...item, dependsOn: keysIn(after[1] ?? '') }, body };
  },
  ({ item, body }, line) => {
    const quoted = /^ {2}>(?: (.*))?$/.exec(line);
    return quoted && { item, body: [...body, quoted[1] ?? ''] };
  },
];

function newItem(key: string, title: string): PlanItem {
  return { key, title, body: '', featureClaims: [], dependsOn: [] };
}

function keysIn(text: string): string[] {
  return text.split(', ').map((key) => key.replace(/^`|`$/g, ''));
}
