import { z } from 'zod';

/**
 * `release:` on the default branch: when a release is due, what makes it major, and where its tag
 * and changelog go. Without it the daemon never proposes a release.
 */
export const releasePolicySchema = z.strictObject({
  lines: z.int().positive().optional().describe('Unreleased lines of product code.'),
  changes: z.int().positive().optional().describe('Changes merged since the last release.'),
  days: z.number().positive().optional().describe('Days since the last release tag.'),
  features: z.boolean().optional().describe('A feature completed (goal → invariant); default on.'),
  security: z.boolean().optional().describe('A security fix releases at once; default on.'),
  breaking: z
    .array(z.string())
    .optional()
    .describe(
      'Finding kinds on a merged pull request that make the release major; default `api/breaking-change`.',
    ),
  tagPrefix: z.string().optional().describe('Put before the version in the tag; default `v`.'),
  changelog: z.string().optional().describe('The changelog file; default `CHANGELOG.md`.'),
});

export type ReleasePolicy = z.infer<typeof releasePolicySchema>;

export const defaultTagPrefix = 'v';
/** The finding kinds that make a release major when `release.breaking` is not set. */
export const defaultBreakingKinds: readonly string[] = ['api/breaking-change'];

/** The finding kinds on a merged pull request that make the release major; `[]` turns them off. */
export function breakingKinds(policy: ReleasePolicy): readonly string[] {
  return policy.breaking ?? defaultBreakingKinds;
}
export const defaultChangelog = 'CHANGELOG.md';
