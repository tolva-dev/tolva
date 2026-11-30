import { describe, expect, it } from 'vitest';
import { pipfileUpdates } from './pipfile-lock.ts';

const lock = (idna: string, pytest: string) =>
  JSON.stringify(
    {
      _meta: { hash: { sha256: idna }, 'pipfile-spec': 6 },
      default: {
        idna: { hashes: [`sha256:${idna}`], index: 'pypi', version: `==${idna}` },
        local: { editable: true, path: '.' },
      },
      develop: { pytest: { hashes: [`sha256:${pytest}`], version: `==${pytest}` } },
    },
    null,
    4,
  );
const read = (base: string, head: string) =>
  pipfileUpdates({ path: 'Pipfile.lock', added: [], removed: [], base, head }).map(
    ({ name, from, to }) => [name, from, to],
  );

describe('pipfileUpdates', () => {
  it('compares the default and develop packages of the whole files', () => {
    expect(read(lock('3.9', '8.3.3'), lock('3.10', '8.3.4'))).toEqual([
      ['idna', '3.9', '3.10'],
      ['pytest', '8.3.3', '8.3.4'],
    ]);
  });

  it('falls back to the hunks when a file is not JSON', () => {
    expect(read('<<<<<<< conflict', lock('3.10', '8.3.4'))).toEqual([]);
  });
});
