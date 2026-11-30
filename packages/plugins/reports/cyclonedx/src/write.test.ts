import { describe, expect, it } from 'vitest';
import { parseCycloneDx } from './cyclonedx.ts';
import { writeCycloneDx } from './write.ts';

const components = [
  { name: '@scope/a', version: '1.0.0', purl: 'pkg:npm/%40scope/a@1.0.0', licenses: ['MIT'] },
  { name: 'dual', version: '2.0.0', purl: 'pkg:npm/dual@2.0.0', licenses: ['(MIT OR ISC)'] },
  {
    name: 'custom',
    version: '3.0.0',
    purl: 'pkg:npm/custom@3.0.0',
    licenses: ['SEE LICENSE IN x'],
  },
  { name: 'mystery', version: '4.0.0', purl: 'pkg:npm/mystery@4.0.0', licenses: [] },
];

describe('writeCycloneDx', () => {
  it('writes components the CycloneDX reader reads back unchanged', () => {
    expect(parseCycloneDx(writeCycloneDx(components))).toEqual(components);
  });

  it.each([
    ['MIT', { license: { id: 'MIT' } }],
    ['(MIT OR Apache-2.0)', { expression: '(MIT OR Apache-2.0)' }],
    [
      'GPL-2.0-only WITH Classpath-exception-2.0',
      { expression: 'GPL-2.0-only WITH Classpath-exception-2.0' },
    ],
    ['SEE LICENSE IN LICENSE', { license: { name: 'SEE LICENSE IN LICENSE' } }],
  ])('writes the license %s as %j', (license, entry) => {
    const text = writeCycloneDx([
      { name: 'a', version: '1', purl: 'pkg:npm/a@1', licenses: [license] },
    ]);
    const [component] = (JSON.parse(text) as { components: { licenses: unknown[] }[] }).components;
    expect(component?.licenses).toEqual([entry]);
  });

  it('marks the document as CycloneDX 1.6', () => {
    expect(JSON.parse(writeCycloneDx([]))).toMatchObject({
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      components: [],
    });
  });
});
