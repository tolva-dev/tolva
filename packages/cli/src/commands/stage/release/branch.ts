/** The branch a release candidate is proposed from; one candidate at a time. */
export const releaseBranch = 'tolva/release/next';

/** Whether a pull request comes from tolva's release branch, the only one whose marker counts. */
export function isReleaseBranch(headRef: string): boolean {
  return headRef === releaseBranch;
}
