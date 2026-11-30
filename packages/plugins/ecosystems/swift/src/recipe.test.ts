import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { swiftRecipe } from './recipe.ts';

const facts: RepoFacts = {
  languages: ['swift'],
  packageManagers: ['swiftpm'],
  testRunners: [],
  ci: [],
};

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function render(files: Record<string, string>) {
  const fs = memoryFs(files);
  const steps = await swiftRecipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { reports: await swiftRecipe.reports(fs), steps: `\n${steps.join('\n')}\n` };
}

describe('swiftRecipe', () => {
  it('applies to Swift packages', async () => {
    expect(await swiftRecipe.applies(facts, memoryFs({}))).toBe(true);
    const xcode = { ...facts, packageManagers: [] };
    expect(await swiftRecipe.applies(xcode, memoryFs({}))).toBe(false);
  });

  it('installs the Swift of .swift-version and writes JUnit and lcov', async () => {
    const { reports, steps } = await render({ 'Package.swift': '', '.swift-version': '6.0\n' });
    expect(reports).toEqual({ lcov: 'reports/lcov.info', junit: 'reports/junit.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - id: swift-version
              name: Read the Swift version
              run: echo "version=$(cat .swift-version)" >> "$GITHUB_OUTPUT"
            - uses: swift-actions/setup-swift@pinned
              with:
                swift-version: \${{ steps.swift-version.outputs.version }}
            - name: Test with JUnit and coverage
              run: mkdir -p reports && swift test --parallel --enable-code-coverage --xunit-output reports/junit.xml
            - name: Export coverage as lcov
              run: |
                bin="$(swift build --show-bin-path)"
                tests="$(find "$bin" -maxdepth 1 -name '*PackageTests.xctest' | head -n 1)"
                llvm-cov export -format=lcov "$tests" -instr-profile "$bin/codecov/default.profdata" -ignore-filename-regex='\\.build/|Tests/' > reports/lcov.info
      "
    `);
  });

  it("uses the runner's Swift without .swift-version", async () => {
    const { steps } = await render({ 'Package.swift': '' });
    expect(steps.split('\n').slice(0, 3)).toMatchInlineSnapshot(`
      [
        "",
        "      # Uses the runner image's Swift; add a .swift-version file and run \`tolva init\` again to pin one.",
        "      - name: Test with JUnit and coverage",
      ]
    `);
  });
});
