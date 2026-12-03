import { describe, expect, it } from 'vitest';
import { checksumsOf, checksumsSource } from './engine-checksums.ts';
import { assetName, enginePackages } from './engine-packages.ts';

const sha = (index: number) => index.toString(16).padStart(64, '0');
const sums = enginePackages()
  .map((engine, index) => `${sha(index)}  ${assetName(engine, '0.5.0')}\n`)
  .join('');

describe('engine checksums', () => {
  it('embeds the SHA-256 of every package from the release SHA256SUMS', () => {
    const checksums = checksumsOf(sums, '0.5.0');
    expect(checksums['@tolva/metrics-linux-x64-gnu']).toBe(sha(0));
    expect(checksums['@tolva/metrics-wasm']).toBe(sha(enginePackages().length - 1));
    expect(Object.keys(checksums)).toHaveLength(enginePackages().length);
  });

  it.each([
    ['a package is missing', sums.split('\n').slice(1).join('\n'), '0.5.0'],
    ['the sums are of another version', sums, '0.6.0'],
    ['a checksum is malformed', sums.replace(sha(0), 'xyz'), '0.5.0'],
  ])('refuses to embed when %s', (_, text, version) => {
    expect(() => checksumsOf(text, version)).toThrow(/SHA256SUMS has no SHA-256/);
  });

  it('writes a module keyed by version and package', () => {
    const source = checksumsSource('0.5.0', { '@tolva/metrics-wasm': sha(1) });
    expect(source).toContain(`  '0.5.0': {\n    '@tolva/metrics-wasm': '${sha(1)}',\n  },\n`);
    expect(source).toContain('export const embeddedChecksums: EmbeddedChecksums = {');
  });
});
