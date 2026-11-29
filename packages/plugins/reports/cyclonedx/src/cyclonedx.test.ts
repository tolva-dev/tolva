import { describe, expect, it } from 'vitest';
import { parseCycloneDx } from './cyclonedx.ts';
import { cyclonedx } from './index.ts';

const sbom = JSON.stringify({
  bomFormat: 'CycloneDX',
  components: [
    { name: './', version: 'UNKNOWN' },
    {
      name: 'ok',
      version: '1.0.0',
      purl: 'pkg:npm/ok@1.0.0',
      licenses: [{ license: { id: 'MIT' } }],
    },
    {
      name: 'dual',
      version: '2.0.0',
      purl: 'pkg:npm/dual@2.0.0',
      licenses: [{ expression: '(MIT OR GPL-3.0-only)' }, { license: { name: 'Custom' } }],
    },
    { name: 'mystery', version: '3.0.0', purl: 'pkg:npm/mystery@3.0.0', licenses: null },
  ],
});

describe('CycloneDX', () => {
  it('reads library components and their license ids, expressions, or names', () => {
    expect(parseCycloneDx(sbom)).toEqual([
      { name: 'ok', version: '1.0.0', purl: 'pkg:npm/ok@1.0.0', licenses: ['MIT'] },
      {
        name: 'dual',
        version: '2.0.0',
        purl: 'pkg:npm/dual@2.0.0',
        licenses: ['(MIT OR GPL-3.0-only)', 'Custom'],
      },
      { name: 'mystery', version: '3.0.0', purl: 'pkg:npm/mystery@3.0.0', licenses: [] },
    ]);
  });

  it('reads any JSON object file of the SBOM artifact', () => {
    expect(cyclonedx.artifact).toBe('tolva-sbom');
    expect([cyclonedx.sniff('tolva-sbom', sbom), cyclonedx.sniff('x', 'not json')]).toEqual([
      true,
      false,
    ]);
  });
});
