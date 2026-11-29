import { outputOf, signalOf, type Rule } from '@tolva/core';
import { circleciConfig } from './config.ts';

const legacyVersion = /^version:\s*['"]?2(\.0)?['"]?\s*(#.*)?$/;

export const circleciLegacyConfig: Rule = {
  id: 'ci/circleci-legacy-config',
  summary: 'CircleCI configuration still on version 2.0, which no longer runs',
  aspect: 'reliability',
  severity: 'high',
  uses: [circleciConfig.id],
  brief:
    'Migrate the CircleCI config to version 2.1: set `version: 2.1` and convert the workflows and jobs to the 2.1 syntax, keeping the same jobs, images, steps, and triggers.',
  detect: (input) => {
    const config = outputOf(input, circleciConfig);
    const index = config?.lines.findIndex((line) => legacyVersion.test(line.trim())) ?? -1;
    if (!config || index === -1) return [];
    return [
      signalOf(circleciLegacyConfig, 'circleci', {
        target: { kind: 'file', id: config.path },
        location: { path: config.path, startLine: index + 1 },
        message: 'CircleCI config version 2.0 is no longer supported; migrate to 2.1',
        key: [config.path],
        fixable: 'agent',
      }),
    ];
  },
};
