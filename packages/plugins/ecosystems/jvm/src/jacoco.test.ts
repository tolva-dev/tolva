import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { jacocoXml, parseJacoco } from './jacoco.ts';

const recorded = readFileSync(new URL('./jacoco.fixture.xml', import.meta.url), 'utf8');
const cobertura = '<?xml version="1.0"?><coverage line-rate="1"><packages/></coverage>';

describe('jacoco', () => {
  it('reads each source file with its package directory, covered when an instruction ran', () => {
    expect(parseJacoco(recorded)).toEqual([
      {
        path: 'com/example/cart/Cart.java',
        found: 4,
        hit: 3,
        uncovered: [9],
        covered: [5, 8, 11],
      },
      { path: 'com/example/App.kt', found: 2, hit: 0, uncovered: [3, 4], covered: [] },
    ]);
  });

  it('keeps a file of the default package at its name', () => {
    const xml =
      '<report name="x"><package name=""><sourcefile name="Main.java"><line nr="1" mi="0" ci="1"/></sourcefile></package></report>';
    expect(parseJacoco(xml)).toEqual([
      { path: 'Main.java', found: 1, hit: 1, uncovered: [], covered: [1] },
    ]);
  });

  it.each([
    ['jacoco.xml', recorded, true],
    ['coverage.cobertura.xml', cobertura, false],
    ['report.txt', recorded, false],
  ])('recognizes %s', (path, text, sniffed) => {
    expect(jacocoXml.sniff(path, text)).toBe(sniffed);
  });
});
