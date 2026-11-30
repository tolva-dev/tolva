import type { CoverageCommand } from '@tolva/plugin';

/** `go test` writes its own cover profile, which the `go-coverprofile` format reads. */
export const goCoverageCommand: CoverageCommand = {
  id: 'go',
  applies: async (facts) => facts.packageManagers.includes('gomod'),
  commands: (directory) => [
    { command: 'go', args: ['test', `-coverprofile=${directory}/cover.out`, './...'] },
  ],
};
