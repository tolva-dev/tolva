import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { cmakeRecipe } from './recipe.ts';

const facts: RepoFacts = { languages: ['cpp'], packageManagers: [], testRunners: [], ci: [] };

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function render(files: Record<string, string>) {
  const fs = memoryFs(files);
  const steps = await cmakeRecipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { applies: await cmakeRecipe.applies(facts, fs), steps: `\n${steps.join('\n')}\n` };
}

describe('cmakeRecipe', () => {
  it('builds with gcov counters through vcpkg, runs CTest, and converts with gcovr', async () => {
    const { applies, steps } = await render({
      'CMakeLists.txt': 'project(app)\ninclude(CTest)\n',
      'vcpkg.json': '{}',
    });
    expect(applies).toBe(true);
    expect(steps).toMatchInlineSnapshot(`
      "
            - name: Configure
              run: cmake -B build -DCMAKE_BUILD_TYPE=Debug -DCMAKE_C_FLAGS=--coverage -DCMAKE_CXX_FLAGS=--coverage -DCMAKE_TOOLCHAIN_FILE="$VCPKG_INSTALLATION_ROOT/scripts/buildsystems/vcpkg.cmake"
            - name: Build
              run: cmake --build build --parallel
            - name: Test with JUnit
              run: |
                mkdir -p reports
                ctest --test-dir build --output-on-failure --output-junit "$PWD/reports/junit.xml"
            - name: Coverage
              if: \${{ !cancelled() }}
              run: |
                pipx run gcovr --root . --exclude 'build/' --cobertura reports/cobertura.xml build
      "
    `);
  });

  it('says how to register tests, and skips meson builds', async () => {
    const { steps } = await render({ 'CMakeLists.txt': 'project(app)\n' });
    expect(steps).toContain('# Tests: register them with enable_testing()');
    expect(await cmakeRecipe.applies(facts, memoryFs({ 'meson.build': '' }))).toBe(false);
  });
});
