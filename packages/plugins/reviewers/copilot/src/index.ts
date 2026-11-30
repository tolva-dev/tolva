import type { ExternalReviewer, Plugin, ReviewOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { copilotReview } from './copilot.ts';

const copilot: ExternalReviewer<Forge, ReviewOutcome> = {
  id: 'copilot',
  read: copilotReview,
};

export const plugin: Plugin = {
  name: '@tolva/plugin-reviewers-copilot',
  reviewers: [copilot],
};
export default plugin;
