import type { Forge, ForgeView, ForgeWriteMethod } from '@tolva/plugin';

export const holdLabel = 'tolva:hold';

/** The forge methods that change something; only the writer holds them. */
export const forgeWriteMethods = [
  'createPullRequest',
  'setStatus',
  'setCheckRun',
  'upsertComment',
  'updateBranch',
  'merge',
  'closePullRequest',
  'addLabels',
  'removeLabel',
  'ensureLabels',
  'createIssue',
  'updateIssue',
  'createReview',
  'comment',
  'updateBody',
  'createRelease',
  'pushTarget',
] as const satisfies readonly (keyof Forge & ForgeWriteMethod)[];

type Unlisted = Exclude<ForgeWriteMethod, (typeof forgeWriteMethods)[number]>;

/** Every write method of the published `Forge` is listed above. */
export const everyWriteListed: [Unlisted] extends [never] ? true : false = true;

/** The forge without its write methods, so a write cannot be made through it at run time either. */
export function readOnly(forge: ForgeView): ForgeView {
  const writes: readonly string[] = forgeWriteMethods;
  return Object.fromEntries(
    Object.entries(forge).filter(([key]) => !writes.includes(key)),
  ) as unknown as ForgeView;
}
