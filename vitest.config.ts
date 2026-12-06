import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Test files run without isolation, sharing each worker's module cache, except those that mock
 * modules: a mock cannot replace a module another file in the worker already loaded, so they get
 * a fresh worker each, in a project of their own per package.
 */
const mocks = /\bvi\.(mock|doMock)\(/;

/** One project per package, each extending this config, so every worker gets the setup files. */
const packageProjects = ['packages/!(plugins)', 'packages/plugins/*/*'].flatMap((pattern) =>
  globSync(`${pattern}/package.json`).flatMap((manifest) => {
    const root = manifest.slice(0, -'/package.json'.length);
    const name = (JSON.parse(readFileSync(manifest, 'utf8')) as { name: string }).name;
    return projectsOf(name, root, mockingFiles(root));
  }),
);

export default defineConfig({
  test: {
    projects: [
      ...packageProjects,
      { extends: true, test: { name: 'scripts', include: ['scripts/**/*.test.ts'] } },
      { extends: true, test: { name: 'site', include: ['site/scripts/**/*.test.ts'] } },
    ],
    isolate: false,
    globalSetup: ['scripts/vitest-tmpdir.ts'],
    setupFiles: [fileURLToPath(new URL('scripts/vitest-worker-tmpdir.ts', import.meta.url))],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'packages/plugins/*/*/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.fixtures.ts', 'packages/cli/src/main.ts'],
      reporter: ['text-summary', 'lcov'],
    },
  },
});

function mockingFiles(root: string): string[] {
  return globSync('src/**/*.test.ts', { cwd: root }).filter((file) =>
    mocks.test(readFileSync(`${root}/${file}`, 'utf8')),
  );
}

function projectsOf(name: string, root: string, mocking: string[]) {
  const shared = { name, root, exclude: ['**/node_modules/**', ...mocking] };
  const isolated = { name: `${name} (isolated)`, root, include: mocking, isolate: true };
  return [shared, ...(mocking.length > 0 ? [isolated] : [])].map((test) => ({
    extends: true as const,
    test,
  }));
}
