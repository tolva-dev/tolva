import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** One project per package, each extending this config, so every worker gets the setup files. */
const packageProjects = ['packages/!(plugins)', 'packages/plugins/*/*'].flatMap((pattern) =>
  globSync(`${pattern}/package.json`).map((manifest) => ({
    extends: true as const,
    test: {
      name: (JSON.parse(readFileSync(manifest, 'utf8')) as { name: string }).name,
      root: manifest.slice(0, -'/package.json'.length),
    },
  })),
);

export default defineConfig({
  test: {
    projects: [
      ...packageProjects,
      { test: { name: 'scripts', include: ['scripts/**/*.test.ts'] } },
      { test: { name: 'site', include: ['site/scripts/**/*.test.ts'] } },
    ],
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
