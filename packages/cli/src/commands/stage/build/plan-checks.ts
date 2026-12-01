import type { PlanItem } from './plan-summary.ts';
import type { SpecDraft } from './spec-draft.ts';

/** The most lines one planned item may budget unless per-work-type config says otherwise (#320). */
export const defaultMaxDiffBudget = 500;

type Claim = { feature: string; claim: string };

/** What code holds a plan to besides the spec: the work types, the budget cap, an earlier plan. */
export interface PlanBounds {
  workTypes: readonly string[];
  maxDiffBudget: number;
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
  (items, _spec, { workTypes }) => {
    const item = items.find(({ workType }) => !workTypes.includes(workType ?? ''));
    return item && `\`${item.key}\` has the unknown work type \`${item.workType ?? ''}\``;
  },
  (items, _spec, { maxDiffBudget }) => {
    const item = items.find(({ diffBudget }) => !diffBudget || diffBudget > maxDiffBudget);
    return (
      item && `\`${item.key}\` budgets ${item.diffBudget ?? 0} lines; the most is ${maxDiffBudget}`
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
