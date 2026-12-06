import { definePlugin } from '@tolva/plugin';
import { bugfix } from './bugfix.ts';
import { dependencyUpdate } from './dependency.ts';
import { implement, improveFix } from './edits.ts';
import { perf } from './perf.ts';
import { refactor } from './refactor.ts';
import { release } from './release.ts';
import { taskKinds } from './task-kinds.ts';
import { workTypes } from './work-types.ts';

export {
  bugfix,
  dependencyUpdate,
  implement,
  improveFix,
  perf,
  refactor,
  release,
  taskKinds,
  workTypes,
};

/** tolva's own work types, the task kinds of its agent contract, and the recipes that do them. */
export const plugin = definePlugin({
  name: '@tolva/plugin-recipes-builtin',
  workTypes,
  taskKinds,
  recipes: [implement, improveFix, perf, bugfix, refactor, dependencyUpdate, release],
});
export default plugin;
