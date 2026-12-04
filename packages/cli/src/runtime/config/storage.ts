import { z } from 'zod';

const budget = z
  .strictObject({
    maxSizeMb: z
      .number()
      .positive()
      .describe('The most the store may hold; the least recently written entries go first.'),
    maxAgeDays: z
      .number()
      .positive()
      .describe('Entries not written for this many days are removed.'),
  })
  .partial();

/** `storage` in the owner config: how much disk each of tolva's stores on this machine may use. */
export const storageConfig = z
  .strictObject({
    tools: budget.describe(
      'Cached tool outputs (`tolva/tools` in the cache directory); 1024 MB and 30 days by default.',
    ),
    releases: budget.describe(
      'Cached package release dates (`tolva/releases` in the cache directory); 64 MB and 30 days by default.',
    ),
    recordings: budget.describe(
      'Runtime verification recordings; 4096 MB and `runLog.retentionDays` (90) by default.',
    ),
    clones: z
      .strictObject({ keepUnlisted: z.boolean() })
      .partial()
      .describe(
        "The daemon's clones: a clone of a repository no longer in `repositories` is removed unless `keepUnlisted` is set.",
      ),
    temp: z
      .strictObject({ maxAgeHours: z.number().positive() })
      .partial()
      .describe(
        'Run directories under the temp root (`$TOLVA_TMP`, else `tolva-<uid>` in the system temp directory): one whose process is gone is removed, and one untouched for `maxAgeHours` (24) even when its pid is alive again.',
      ),
  })
  .partial()
  .optional()
  .describe('Disk budgets per store, enforced on each daemon sweep and by `operate:prune`.');
