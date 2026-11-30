import type { AgentReport } from '@tolva/agents';
import { revisionOf } from '@tolva/core';

export type PlanItem = AgentReport<'plan-spec'>['result']['items'][number];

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
  const start = summary.search(headingPattern);
  const before = (start < 0 ? summary : summary.slice(0, start)).trim();
  return [before, planSection(items, numbers)].filter(Boolean).join('\n\n');
}

/** Pure: the plan a running summary lists, as `withPlan` lays it out; issue numbers are not read. */
export function planIn(summary: string): PlanItem[] | undefined {
  const start = summary.search(headingPattern);
  if (start < 0) return undefined;
  const items = readLines(summary.slice(start).split('\n').slice(2));
  return items && items.length > 0 ? items : undefined;
}

/** The item with its fields in one order, so a plan read back digests as the one written. */
function canonical({ key, title, body, featureClaims, dependsOn }: PlanItem): PlanItem {
  const claims = featureClaims.map(({ feature, claim }) => ({ feature, claim }));
  return { key, title, body, featureClaims: claims, dependsOn: [...dependsOn] };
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
    ...claims,
    ...(after === '' ? [] : [`  - Depends on: ${after}`]),
    ...body,
  ].join('\n');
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

function readDetail({ item, body }: ReadItem, line: string): ReadItem | undefined {
  const claim = /^ {2}- Makes pass: `([a-z0-9][a-z0-9-]*)`: (.+)$/.exec(line);
  const featureClaims = [
    ...item.featureClaims,
    { feature: claim?.[1] ?? '', claim: claim?.[2] ?? '' },
  ];
  if (claim) return { item: { ...item, featureClaims }, body };
  const after = /^ {2}- Depends on: (.+)$/.exec(line);
  if (after) return { item: { ...item, dependsOn: keysIn(after[1] ?? '') }, body };
  const quoted = /^ {2}>(?: (.*))?$/.exec(line);
  return quoted ? { item, body: [...body, quoted[1] ?? ''] } : undefined;
}

function newItem(key: string, title: string): PlanItem {
  return { key, title, body: '', featureClaims: [], dependsOn: [] };
}

function keysIn(text: string): string[] {
  return text.split(', ').map((key) => key.replace(/^`|`$/g, ''));
}
