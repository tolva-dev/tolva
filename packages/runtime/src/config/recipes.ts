import { z } from 'zod';

const agentChoice = z
  .strictObject({
    agent: z.string().min(1).optional(),
    model: z.string().min(1).optional(),
  })
  .describe('A runner id from `agents.order`, optionally with a model the runner passes on.');

const panelMember = z.union([z.string().min(1), agentChoice]);

const attemptsConfig = z
  .union([
    z.strictObject({ retry: z.number().int().positive() }),
    z.strictObject({ bestOf: z.number().int().min(2) }),
    z.strictObject({ panel: z.array(panelMember).min(2) }),
    z.strictObject({ climb: z.number().int().positive() }),
  ])
  .describe(
    'One attempt strategy per task kind, named by its key: `retry: 2`, `bestOf: 3`, `panel: [a, b]`, `climb: 3`.',
  );

const workBudget = z
  .strictObject({ calls: z.number().int().nonnegative(), costUsd: z.number().nonnegative() })
  .partial()
  .describe('What one work of the type may spend on model calls, over all its tasks and attempts.');

/** A file under `.tolva/`, read from the base branch commit the config was read from. */
const guidancePath = z
  .string()
  .regex(/^\.tolva\/[^\0]+$/, 'must be a file under .tolva/')
  .refine((path) => !path.split('/').includes('..'), 'must not leave .tolva/');

const recipeSettings = {
  agents: z.record(z.string(), agentChoice),
  attempts: z.record(z.string(), attemptsConfig),
  budget: workBudget,
  diffLines: z
    .number()
    .int()
    .positive()
    .describe('Changed lines of product code one work of the type may produce.'),
};

/** `recipes.<workType>` in `.tolva/config.yml`; `guidance` is a file path. */
export const repoRecipesConfig = z
  .record(z.string(), z.strictObject({ guidance: guidancePath, ...recipeSettings }).partial())
  .optional();

/** `recipes.<workType>` in the owner config; `guidance` is the text itself. */
export const ownerRecipesConfig = z
  .record(z.string(), z.strictObject({ guidance: z.string(), ...recipeSettings }).partial())
  .optional();

export type AgentChoiceConfig = z.infer<typeof agentChoice>;
export type AttemptsConfig = z.infer<typeof attemptsConfig>;
export type RepoRecipesConfig = NonNullable<z.infer<typeof repoRecipesConfig>>;
export type OwnerRecipesConfig = NonNullable<z.infer<typeof ownerRecipesConfig>>;

/** Each work type's guidance file in the repository config, by work type. */
export function guidancePaths(recipes: RepoRecipesConfig | undefined): Record<string, string> {
  return Object.fromEntries(
    Object.entries(recipes ?? {}).flatMap(([type, { guidance }]) =>
      guidance ? [[type, guidance]] : [],
    ),
  );
}
