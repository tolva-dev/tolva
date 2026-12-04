import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'packages/!(plugins)',
      'packages/plugins/*/*',
      { test: { name: 'scripts', include: ['scripts/**/*.test.ts'] } },
      { test: { name: 'site', include: ['site/scripts/**/*.test.ts'] } },
    ],
    globalSetup: ['scripts/vitest-tmpdir.ts'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'packages/plugins/*/*/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.fixtures.ts', 'packages/cli/src/main.ts'],
      reporter: ['text-summary', 'lcov'],
    },
  },
});
