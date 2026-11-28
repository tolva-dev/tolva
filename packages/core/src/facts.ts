import { z } from 'zod';

export const repoFacts = z.object({
  languages: z.array(z.string()),
  packageManagers: z.array(z.string()),
  testRunners: z.array(z.string()),
  ci: z.array(z.string()),
});

export type RepoFacts = z.infer<typeof repoFacts>;
