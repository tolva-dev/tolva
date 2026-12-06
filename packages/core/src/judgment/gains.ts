import type { BehaviorFile } from '../contracts/plugin.ts';
import type { FeatureOutcome } from '../model/feature-diff.ts';

/** What a change can add: entry points, behavior tests, and declared claims promoted. */
export const gainKinds = ['command', 'flag', 'route', 'test', 'claim'] as const;
export type GainKind = (typeof gainKinds)[number];

/** One entry point, test, or claim the head has and the base had not, or the reverse. */
export interface GainItem {
  kind: GainKind;
  name: string;
  path: string;
  line: number;
}

/** The gains of the head against the base; skipped where the engine could not read them. */
export interface GainsOutcome {
  status: 'measured' | 'skipped';
  added: GainItem[];
  removed: GainItem[];
  /** Files either tree could not parse: their entry points and tests are not compared. */
  unmeasured?: string[];
  /** Why the gains were not measured. */
  reason?: string;
}

export interface GainCount {
  kind: GainKind;
  added: number;
  removed: number;
}

export const isEntryPoint = (item: GainItem) => ['command', 'flag', 'route'].includes(item.kind);

/**
 * The entry points and tests `head` has beyond `base`, and the reverse, compared by kind and name
 * over the whole tree, so a moved test or route is neither; files `unmeasured` are left out.
 */
export function diffBehavior(
  base: readonly BehaviorFile[],
  head: readonly BehaviorFile[],
  unmeasured: ReadonlySet<string> = new Set(),
): Pick<GainsOutcome, 'added' | 'removed'> {
  const [before, after] = [itemsOf(base, unmeasured), itemsOf(head, unmeasured)];
  return { added: beyond(after, before), removed: beyond(before, after) };
}

/** The gains with the claims the change promoted from goal to invariant. */
export function withClaims(gains: GainsOutcome, features?: FeatureOutcome): GainsOutcome {
  const promoted = (features?.changes ?? [])
    .filter((change) => change.kind === 'status' && change.to === 'invariant')
    .map((change) => claim(change.id));
  return { ...gains, added: [...gains.added, ...promoted] };
}

/** Added and removed per kind, for the kinds that moved, in `gainKinds` order. */
export function gainCounts(gains: GainsOutcome | undefined): GainCount[] {
  const count = (items: readonly GainItem[] = [], kind: GainKind) =>
    items.filter((item) => item.kind === kind).length;
  return gainKinds
    .map((kind) => ({
      kind,
      added: count(gains?.added, kind),
      removed: count(gains?.removed, kind),
    }))
    .filter((each) => each.added > 0 || each.removed > 0);
}

/** The measured gains: every entry point, behavior test, and claim added. */
export function gainUnits(gains: GainsOutcome | undefined): number {
  return gains?.status === 'measured' ? gains.added.length : 0;
}

/** How the report names each kind. */
export const gainKindLabels: Record<GainKind, string> = {
  command: 'commands',
  flag: 'flags',
  route: 'routes',
  test: 'behavior tests',
  claim: 'claims',
};

/** `commands +2, routes +1 −1`. */
export function gainSummary(counts: readonly GainCount[]): string {
  const moved = (each: GainCount) =>
    [each.added > 0 && `+${each.added}`, each.removed > 0 && `−${each.removed}`].filter(Boolean);
  return counts.map((each) => `${gainKindLabels[each.kind]} ${moved(each).join(' ')}`).join(', ');
}

function itemsOf(files: readonly BehaviorFile[], unmeasured: ReadonlySet<string>): GainItem[] {
  return files
    .filter((file) => !unmeasured.has(file.path))
    .flatMap(({ path, entries = [], tests = [] }) => [
      ...entries.map(({ kind, name, line }) => ({ kind, name, path, line })),
      ...tests.map(({ name, line }) => ({ kind: 'test' as const, name, path, line })),
    ]);
}

/** The items of `side` beyond as many of the same kind and name as `other` has. */
function beyond(side: readonly GainItem[], other: readonly GainItem[]): GainItem[] {
  const left = Map.groupBy(other, keyOf);
  return side.filter((item) => {
    const same = left.get(keyOf(item));
    return !same?.pop();
  });
}

const keyOf = (item: GainItem) => `${item.kind} ${item.name}`;

function claim(id: string): GainItem {
  return { kind: 'claim', name: id, path: `.tolva/features/${id}.md`, line: 1 };
}
