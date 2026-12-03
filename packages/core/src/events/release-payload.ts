import { z } from 'zod';

const bump = z.enum(['major', 'minor', 'patch']);

/** `release/candidate`: the candidate `stage:release` proposed, on its pull request at its commit. */
export const releaseCandidatePayload = z.object({
  version: z.string(),
  /** The tag the candidate is compared with; absent for a first release. */
  since: z.string().optional(),
  bump,
  /** Why the version moved that far, or that the owner set it. */
  reasons: z.array(z.string()),
  /** The merged pull requests the notes list. */
  pulls: z.array(z.int().positive()),
  /** The manifests whose version it wrote. */
  manifests: z.array(z.string()),
  /** Whether a `draft-release-notes` call wrote the prose. */
  prose: z.boolean(),
});

/** `release/verified`: Verify's release checks on a candidate head, beside its verdict. */
export const releaseVerifiedPayload = z.object({
  version: z.string(),
  since: z.string().optional(),
  pack: z.array(
    z.object({
      id: z.string(),
      status: z.enum(['pass', 'fail', 'skipped']),
      reason: z.string().optional(),
    }),
  ),
});

/** `release/published`: the tag and forge release made for a merged candidate. */
export const releasePublishedPayload = z.object({
  version: z.string(),
  tag: z.string(),
  commit: z.string(),
  url: z.string().optional(),
});
