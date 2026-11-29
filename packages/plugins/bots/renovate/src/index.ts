import type { Plugin, UpdateBot } from '@tolva/plugin';
import { renovateConfig } from './config.ts';

const rebaseCheck = /- \[ \] (<!-- rebase-check -->)/;

/** Renovate rebases when the unticked `rebase-check` box in its body is ticked. */
export const renovate: UpdateBot = {
  id: 'renovate',
  owns: (pull) => pull.author === 'renovate[bot]',
  rebase: (pull) =>
    rebaseCheck.test(pull.body)
      ? {
          kind: 'body',
          body: pull.body.replace(rebaseCheck, '- [x] $1'),
          reason: 'conflicts with its base; asked Renovate to rebase',
        }
      : undefined,
  config: renovateConfig,
};

export const plugin: Plugin = { name: '@tolva/plugin-bots-renovate', bots: [renovate] };
export default plugin;
