import { z } from 'zod';
import { aspects } from '../model/aspect.ts';

const weight = z.enum(['critical', 'high', 'normal', 'low']);

export const packageOverridesSchema = z.strictObject({
  modules: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Module options merged over the repository's `modules` for this package only."),
  weights: z
    .partialRecord(z.enum(aspects), weight)
    .optional()
    .describe("Aspect weights over the purpose's, which set this package's tolerances."),
});

export const packagesConfigSchema = z
  .strictObject({
    detect: z
      .boolean()
      .optional()
      .describe(
        'Read the workspaces the ecosystems declare (pnpm, npm, yarn, Cargo, go.work, Gradle, Maven); true by default.',
      ),
    include: z.array(z.string()).optional().describe('Globs of further package directories.'),
    exclude: z.array(z.string()).optional().describe('Globs of directories that are not packages.'),
    overrides: z
      .record(z.string(), packageOverridesSchema)
      .optional()
      .describe('Per package, by name or path: module options and aspect weights.'),
  })
  .describe(
    'Packages below the root, measured and recorded one by one beside the repository; none without this key.',
  );

export type PackagesConfig = z.infer<typeof packagesConfigSchema>;
export type PackageOverrides = z.infer<typeof packageOverridesSchema>;
