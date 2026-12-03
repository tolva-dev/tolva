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
    .describe('Finding kinds on a merged pull request that make the release major.'),
  tagPrefix: z.string().optional().describe('Put before the version in the tag; default `v`.'),
  changelog: z.string().optional().describe('The changelog file; default `CHANGELOG.md`.'),
});

export type ReleasePolicy = z.infer<typeof releasePolicySchema>;

export const defaultTagPrefix = 'v';
export const defaultChangelog = 'CHANGELOG.md';
