import type { PlanItem } from './plan-summary.ts';
import type { SpecDraft } from './spec-draft.ts';

/** The most lines one planned item may budget unless its work type's `diffLines` says otherwise. */
export const defaultMaxDiffBudget = 500;

type Claim = { feature: string; claim: string };

/** What code holds a plan to besides the spec: each work type's budget cap, an earlier plan. */
export interface PlanBounds {
  /** The most lines an item may budget, by registered work type. */
  caps: Readonly<Record<string, number>>;
  /** Items of an earlier plan that merged, whose claims already hold. */
  done: readonly { key: string; claims: readonly Claim[] }[];
  /** Items of an earlier plan that went over their budget and must be split under new keys. */
  over: readonly { key: string }[];
}

type PlanCheck = (
  items: readonly PlanItem[],
  spec: SpecDraft,
  bounds: PlanBounds,
) => string | undefined;

/** Pure: why a plan does not hold together, or undefined when it does. */
export function planFlaw(
  items: readonly PlanItem[],
  spec: SpecDraft,
  bounds: PlanBounds,
): string | undefined {
  return planChecks.reduce<string | undefined>(
    (flaw, check) => flaw ?? check(items, spec, bounds),
    undefined,
  );
}

const planChecks: PlanCheck[] = [
  (items) => {
    const keys = items.map((item) => item.key);
    const twice = keys.find((key, index) => keys.indexOf(key) !== index);
    return twice && `the plan names \`${twice}\` twice`;
  },
  (items) => {
    const keys = new Set(items.map((item) => item.key));
    const item = items.find((each) => each.dependsOn.some((key) => !keys.has(key)));
    return item && `\`${item.key}\` depends on an item that is not in the plan`;
  },
  (items) => {
    const keys = items.map((item) => item.key);
    const early = items.find((item, index) =>
      item.dependsOn.some((key) => !keys.slice(0, index).includes(key)),
    );
    return early && `\`${early.key}\` depends on an item that does not come before it (a cycle)`;
  },
  (items, spec) => {
    const claims = new Set(spec.acceptanceClaims.map(claimText));
    const stray = items
      .flatMap((item) => item.featureClaims)
      .find((c) => !claims.has(claimText(c)));
    return stray && `\`${stray.feature}\` claim "${stray.claim}" is not in the approved spec`;
  },
  (items, spec, { done }) => {
    const covered = new Set(
      [...items.flatMap((i) => i.featureClaims), ...done.flatMap((d) => d.claims)].map(claimText),
    );
    const missing = spec.acceptanceClaims.find((claim) => !covered.has(claimText(claim)));
    return missing && `\`${missing.feature}\` claim "${missing.claim}" belongs to no item`;
  },
  (items, _spec, { caps }) => {
    const item = items.find(({ workType }) => !Object.hasOwn(caps, workType ?? ''));
    return item && `\`${item.key}\` has the unknown work type \`${item.workType ?? ''}\``;
  },
  (items, _spec, { caps }) => {
    const capOf = ({ workType }: PlanItem) => caps[workType ?? ''] ?? 0;
    const item = items.find((each) => !each.diffBudget || each.diffBudget > capOf(each));
    return (
      item && `\`${item.key}\` budgets ${item.diffBudget ?? 0} lines; the most is ${capOf(item)}`
    );
  },
  (items, _spec, { done, over }) => {
    const earlier = new Set([...done, ...over].map(({ key }) => key));
    const item = items.find(({ key }) => earlier.has(key));
    return item && `\`${item.key}\` is an earlier item, merged or over its budget; plan new keys`;
  },
];

function claimText({ feature, claim }: Claim): string {
  return `${feature}\u0000${claim}`;
}
