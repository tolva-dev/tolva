import type { ExternalReviewer, Plugin, ReviewOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { greptileReview } from './greptile.ts';

const greptile: ExternalReviewer<Forge, ReviewOutcome> = {
  id: 'greptile',
  read: greptileReview,
};

export const plugin: Plugin = {
  name: '@tolva/plugin-reviewers-greptile',
  reviewers: [greptile],
};
export default plugin;
