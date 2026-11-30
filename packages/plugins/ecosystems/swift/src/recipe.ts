import { ciComment, ciRun, ciScript, ciStep, type CiRecipe, type FileSystem } from '@tolva/plugin';

const setupSwift = 'swift-actions/setup-swift';
const junit = 'reports/junit.xml';
const lcov = 'reports/lcov.info';

/** `swift test` writes xUnit (JUnit) and a profile that llvm-cov exports as lcov, on Linux runners. */
export const swiftRecipe: CiRecipe = {
  id: 'swift',
  applies: async (facts) => facts.packageManagers.includes('swiftpm'),
  actions: [setupSwift],
  reports: async () => ({ lcov, junit }),
  steps: async (fs, _facts, pin) => [
    ...(await toolchain(fs, pin)),
    ...ciRun(
      'Test with JUnit and coverage',
      `mkdir -p reports && swift test --parallel --enable-code-coverage --xunit-output ${junit}`,
    ),
    ...exportLcov,
  ],
};

const exportLcov = ciScript('Export coverage as lcov', [
  'bin="$(swift build --show-bin-path)"',
  `tests="$(find "$bin" -maxdepth 1 -name '*PackageTests.xctest' | head -n 1)"`,
  `llvm-cov export -format=lcov "$tests" -instr-profile "$bin/codecov/default.profdata" -ignore-filename-regex='\\.build/|Tests/' > ${lcov}`,
]);

const runnerToolchain = ciComment([
  "Uses the runner image's Swift; add a .swift-version file and run `tolva init` again to pin one.",
]);

/** setup-swift takes no version file, so the version is read from .swift-version in a step. */
async function toolchain(fs: FileSystem, pin: (action: string) => string): Promise<string[]> {
  if ((await fs.read('.swift-version')) === undefined) return runnerToolchain;
  return [
    ...ciStep([
      'id: swift-version',
      'name: Read the Swift version',
      'run: echo "version=$(cat .swift-version)" >> "$GITHUB_OUTPUT"',
    ]),
    ...ciStep([
      `uses: ${pin(setupSwift)}`,
      'with:',
      '  swift-version: ${{ steps.swift-version.outputs.version }}',
    ]),
  ];
}
