import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { codeIdentity, identityOf } from './code-identity.ts';

describe('identityOf', () => {
  it('names a bundle by its file, so another build of it is other code', async () => {
    const bundle = join(await temporaryDirectory('tolva-bundle-'), 'tolva.js');
    await writeFile(bundle, 'one');
    const before = await identityOf(bundle);
    expect(await identityOf(bundle)).toBe(before);
    await writeFile(bundle, 'other');
    expect(await identityOf(bundle)).not.toBe(before);
  });

  it('names the source it runs from once per process', async () => {
    expect(await codeIdentity()).toMatch(/^[0-9a-f]{64}$/);
    expect(codeIdentity()).toBe(codeIdentity());
  });
});
