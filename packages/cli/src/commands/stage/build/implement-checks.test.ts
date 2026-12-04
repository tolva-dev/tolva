import { describe, expect, it } from 'vitest';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { checkReproduction } from './implement-checks.ts';

const isTest = (path: string) => path.endsWith('.test.ts');

async function reproduction(files: Record<string, string>) {
  const { root } = await repositoryWithRemote({
    'src/csv.ts': 'export const csv = 1;\n',
    'src/csv.test.ts': 'expect(csv).toBe(1);\n',
  });
  await writeFiles(root, files);
  return checkReproduction(root, isTest);
}

describe('checkReproduction', () => {
  it('keeps the test files a reproduction wrote', async () => {
    const check = await reproduction({ 'src/bug.test.ts': 'expect(csv).toBe(2);\n' });
    expect(check).toEqual({ ok: true, value: { tests: ['src/bug.test.ts'] } });
  });

  it.each([
    ['writes nothing', {}, { ok: false, detail: 'the agent wrote no test' }],
    [
      'changes a source file',
      { 'src/csv.ts': 'export const csv = 2;\n', 'src/bug.test.ts': 'x\n' },
      { ok: false, refused: true, detail: 'a reproduction changes tests only (src/csv.ts)' },
    ],
    [
      'weakens a test',
      { 'src/csv.test.ts': '\n' },
      { ok: false, refused: true, detail: expect.stringContaining('the change weakens tests') },
    ],
  ])('fails a reproduction that %s', async (_case, files, expected) => {
    expect(await reproduction(files)).toEqual(expected);
  });
});
