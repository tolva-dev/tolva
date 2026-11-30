import type { CoverageCommand } from '@tolva/plugin';

/**
 * cargo-llvm-cov, run as its own executable (as cargo runs a subcommand) so that it is skipped
 * when it is not installed rather than failing as `cargo llvm-cov`; the lockfile stays as committed.
 */
export const llvmCovCoverageCommand: CoverageCommand = {
  id: 'rust-llvm-cov',
  applies: async (facts) => facts.packageManagers.includes('cargo'),
  commands: (directory) => [
    {
      command: 'cargo-llvm-cov',
      args: ['llvm-cov', '--locked', '--lcov', '--output-path', `${directory}/lcov.info`],
    },
  ],
};
