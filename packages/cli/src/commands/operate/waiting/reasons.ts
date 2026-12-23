/** Why a pull request waits for a person, in the order one is shown when several apply. */
export const waitingReasons = ['decision', 'needs-human', 'conflict', 'manual', 'stale'] as const;

export type WaitingReason = (typeof waitingReasons)[number];

/** How many days a pull request's head may stay the same before it counts as stale. */
export const staleDays = 3;

/** Each group's heading. */
export const reasonTitles: Record<WaitingReason, string> = {
  decision: 'A Verify decision',
  'needs-human': 'Labelled tolva:needs-human',
  conflict: 'A conflict Revise cannot resolve',
  manual: 'No land rule lets tolva merge it',
  stale: `Unchanged for ${staleDays} days or more`,
};

/** What the owner does about a pull request waiting for this reason. */
export function actionFor(reason: WaitingReason, number: number): string {
  return actions[reason](number);
}

const actions: Record<WaitingReason, (number: number) => string> = {
  decision: (number) =>
    `answer it on the Decisions page, or with tolva stage:decide ${number} <verb>`,
  'needs-human': () =>
    "read tolva's comment on it, fix what it names, then remove the tolva:needs-human label",
  conflict: () => 'merge its base into it, resolve the conflicts, and push',
  manual: () => 'review and merge it on the forge, or add a land rule that lets tolva merge it',
  stale: () => 'see why nothing moved it: push a fix, merge it, or close it',
};
