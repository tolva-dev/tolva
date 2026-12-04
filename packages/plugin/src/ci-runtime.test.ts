import { describe, expect, it } from 'vitest';
import { recipeImage, tolvaNpx } from './ci-runtime.ts';

const recipe = { id: 'r', steps: [], reports: {} };
const images = { node: 'node:24@sha256:abc' };

describe('recipeImage', () => {
  it.each([
    [{ ...recipe, runtime: { name: 'node', setup: [] } }, 'node:24@sha256:abc'],
    [{ ...recipe, runtime: { name: 'swift', setup: [] } }, undefined],
    [recipe, undefined],
  ])('pairs %o with the image %s', (given, image) => {
    expect(recipeImage(given, images)?.image).toBe(image);
  });
});

describe('tolvaNpx', () => {
  it.each([
    ['tolva-dev/tolva@abc # v0.4.1', 'npx --yes @tolva/cli@0.4.1'],
    ['tolva-dev/tolva@abc # v1.0.0-rc.1', 'npx --yes @tolva/cli@1.0.0-rc.1'],
    [undefined, 'npx --yes @tolva/cli@0'],
  ])('runs %s as %s', (pin, command) => {
    expect(tolvaNpx(pin)).toBe(command);
  });
});
