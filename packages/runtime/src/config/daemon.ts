import { z } from 'zod';

const rebuildStep = z.strictObject({
  when: z
    .array(z.string())
    .min(1)
    .describe('Globs of changed paths, relative to the repository root, that call for this step.'),
  run: z.string().describe('A shell command run at the repository root.'),
});

/** `daemon:` in `.tolva/config.yml`: what a daemon running from a checkout of this repository rebuilds. */
export const daemonConfig = z
  .strictObject({
    rebuild: z
      .array(rebuildStep)
      .optional()
      .describe(
        'Steps `operate:daemon --self-update` runs, in order, in its own checkout of this repository once it moved to a new default-branch commit, each when a changed path matches one of its globs; read from that commit only.',
      ),
  })
  .optional();

export type RebuildStep = z.infer<typeof rebuildStep>;
