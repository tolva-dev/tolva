import type { ExternalReviewer, Plugin, ReviewOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { coderabbitReview } from '../../commands/review/external/coderabbit.ts';
import { bots } from './bots.ts';

const coderabbit: ExternalReviewer<Forge, ReviewOutcome> = {
  id: 'coderabbit',
  read: coderabbitReview,
};

/** The reviewers and update bots that still live in the cli until they move to packages/plugins. */
export const cliPlugin: Plugin = { name: '@tolva/cli', reviewers: [coderabbit], bots };
