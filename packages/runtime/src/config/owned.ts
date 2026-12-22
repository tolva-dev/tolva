import { z } from 'zod';

/**
 * `owned:` in `.tolva/config.yml`: how Land settles tolva's own pull requests (Build, Improve) that
 * wait for a decision, instead of leaving them to a person.
 */
export const ownedConfig = z
  .strictObject({
    reverify: z
      .boolean()
      .optional()
      .describe(
        'Bring the base into an own pull request whose decision was asked on an older base, so the current policy and verify code judge it again (default true).',
      ),
    split: z
      .boolean()
      .optional()
      .describe(
        'Close an own pull request over the diff budget so Improve proposes it again with fewer signals, without the cool-down (default true).',
      ),
    decideAfter: z
      .number()
      .positive()
      .nullable()
      .optional()
      .describe(
        'Hours a decision on an own pull request may stay open before Land closes it, records why for Learn, and Improve cools its signals down (default 24; `null` waits for a person).',
      ),
    judge: z
      .boolean()
      .optional()
      .describe(
        'Close an own pull request when the `judge-tradeoff` answer Verify recorded for its head says its intent does not justify the trade-off (default false). The judge never accepts a change.',
      ),
  })
  .optional()
  .describe(
    "How Land settles tolva's own pull requests (Build, Improve) that wait for a decision. Read from the pull request's base branch.",
  );

export type OwnedConfig = NonNullable<z.infer<typeof ownedConfig>>;

/** The settings with their defaults. */
export interface OwnedPolicy {
  reverify: boolean;
  split: boolean;
  /** Milliseconds; undefined waits for a person. */
  decideAfter: number | undefined;
  judge: boolean;
}

export function ownedPolicy(config: OwnedConfig = {}): OwnedPolicy {
  const hours = config.decideAfter === undefined ? 24 : config.decideAfter;
  return {
    reverify: config.reverify ?? true,
    split: config.split ?? true,
    decideAfter: hours === null ? undefined : hours * 3_600_000,
    judge: config.judge ?? false,
  };
}
