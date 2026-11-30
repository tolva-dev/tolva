import { readFileSync } from 'node:fs';
import type { RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { goCoverProfile, parseCoverProfile } from './cover-profile.ts';
import { goCoverageCommand } from './coverage.ts';

const recorded = readFileSync(new URL('./cover.fixture.out', import.meta.url), 'utf8');
const facts = (...packageManagers: string[]): RepoFacts => ({
  languages: ['go'],
  packageManagers,
  testRunners: [],
  ci: [],
});
const noFiles = { read: async () => undefined, glob: async () => [] };

describe('go coverage command', () => {
  it.each([
    ['a Go module', facts('gomod'), true],
    ['no go.mod', facts(), false],
  ])('applies to %s', async (_, repoFacts, applies) => {
    expect(await goCoverageCommand.applies(repoFacts, noFiles)).toBe(applies);
  });

  it('writes a cover profile into the directory', () => {
    expect(goCoverageCommand.commands('/tmp/out', facts('gomod'))).toEqual([
      { command: 'go', args: ['test', '-coverprofile=/tmp/out/cover.out', './...'] },
    ]);
  });
});

describe('go cover profile', () => {
  it('turns blocks into lines, the highest count winning where blocks meet', () => {
    expect(parseCoverProfile(recorded)).toEqual([
      {
        path: 'example.com/shop/cart/cart.go',
        found: 8,
        hit: 6,
        uncovered: [16, 17],
        covered: [10, 11, 12, 14, 15, 18],
      },
      { path: 'example.com/shop/main.go', found: 3, hit: 0, uncovered: [5, 6, 7], covered: [] },
    ]);
  });

  it('skips lines that are not blocks', () => {
    expect(parseCoverProfile('mode: count\nnot a block\n\n')).toEqual([]);
  });

  it.each([
    ['cover.out', recorded, true],
    ['lcov.info', 'SF:x\nend_of_record', false],
  ])('recognizes %s by its mode line', (path, text, sniffed) => {
    expect(goCoverProfile.sniff(path, text)).toBe(sniffed);
  });
});
