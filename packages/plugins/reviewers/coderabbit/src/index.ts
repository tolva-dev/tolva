import type { ExternalReviewer, Plugin, ReviewOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { coderabbitReview } from './coderabbit.ts';

const coderabbit: ExternalReviewer<Forge, ReviewOutcome> = {
  id: 'coderabbit',
  read: coderabbitReview,
};

export const plugin: Plugin = {
  name: '@tolva/plugin-reviewers-coderabbit',
  reviewers: [coderabbit],
};
export default plugin;
