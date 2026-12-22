import { describe, expect, it } from 'vitest';
import { rebuildSteps } from './rebuild.ts';

const steps = [
  { when: ['pnpm-lock.yaml', '**/package.json'], run: 'install' },
  { when: ['crates/**', 'Cargo.lock'], run: 'engine' },
];

describe('rebuildSteps', () => {
  it.each([
    ['source only', ['packages/cli/src/a.ts'], []],
    ['a nested manifest', ['packages/cli/package.json'], ['install']],
    ['the engine', ['crates/tolva-metrics/src/lib.rs'], ['engine']],
    ['both, in their order', ['Cargo.lock', 'pnpm-lock.yaml'], ['install', 'engine']],
  ])('runs the steps for %s', (_name, changed, expected) => {
    expect(rebuildSteps(steps, changed).map((step) => step.run)).toEqual(expected);
  });
});
