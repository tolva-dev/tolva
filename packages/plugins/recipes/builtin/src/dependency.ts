import type { Recipe } from '@tolva/plugin';

/**
 * An update bot's dependency update. Its one step names the judgment `stage:review` already makes
 * on it, so the work type's settings (agents, guidance, budget) reach that call; the recipe runner
 * does not run judgment kinds (#316), and no stage that runs recipes binds it.
 */
export const dependencyUpdate: Recipe = {
  id: 'dependency-update',
  summary: 'Review an update bot’s dependency update against its upstream change',
  workTypes: ['dependency-update'],
  steps: [
    {
      id: 'review',
      type: 'agent',
      summary: 'Review the update with the upstream facts; the review’s refutation decides',
      taskKind: 'dependency-review',
    },
  ],
};
