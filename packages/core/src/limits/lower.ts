/** The owner's limit lowered by the repository's: a repository may tighten a limit, never raise it. */
export function lowered(owner: number | undefined, repo: number | undefined): number | undefined {
  if (repo === undefined) return owner;
  return owner === undefined ? repo : Math.min(owner, repo);
}
