import type { Recipe } from '@tolva/plugin';

/**
 * A release candidate. Code finds the version, collects the merged pull requests, bumps the
 * manifests, and opens the candidate; its one agent step names the bounded call that writes the
 * notes' prose, so `recipes.release` sets that call's agent, guidance, and budget. The runner does
 * not run judgment kinds: `stage:release` makes the call itself, and Verify reads the type to
 * compare the candidate with the last release tag.
 */
export const release: Recipe = {
  id: 'release',
  summary: 'Prepare a release candidate: version, notes, and manifests from the merged changes',
  workTypes: ['release'],
  steps: [
    {
      id: 'notes',
      type: 'agent',
      summary: 'Write the release notes’ prose, one line per merged pull request code collected',
      taskKind: 'draft-release-notes',
    },
  ],
};
