import { describe, expect, it } from 'vitest';
import { byteEdit, byteEditsFix, withByteEdits } from './byte-edits.ts';
import type { FileSystem, Signal } from './contract.ts';

const text = "const café = 'é';\nif (café == x) run();\n";
const bytes = (part: string) => Buffer.byteLength(part);
const start = bytes("const café = 'é';\nif (");
const equality = byteEdit(text, start, start + bytes('café == x'), 'café === x');

describe('byteEdit', () => {
  it('records the text the byte range holds and the rest of its line', () => {
    expect(equality).toMatchObject({ before: 'café == x', prefix: 'if (', suffix: ') run();' });
  });
});

describe('withByteEdits', () => {
  it.each([
    ['one edit after multi-byte text', [equality], "const café = 'é';\nif (café === x) run();\n"],
    [
      'edits in any order',
      [equality, byteEdit(text, 0, 5, 'let')],
      "let café = 'é';\nif (café === x) run();\n",
    ],
    ['an edit whose text changed', [{ ...equality, before: 'cafe == x' }], undefined],
    ['overlapping edits', [equality, byteEdit(text, start, start + 4, 'cafe')], undefined],
    [
      'an edit past the end',
      [{ start: 100, end: 101, before: '', after: 'x', prefix: '', suffix: '' }],
      undefined,
    ],
  ])('applies %s', (_, edits, expected) => {
    expect(withByteEdits(text, edits)).toBe(expected);
  });

  it('applies an edit whose lines moved, when they occur once', () => {
    expect(withByteEdits(`// é\n${text}`, [equality])).toBe(
      "// é\nconst café = 'é';\nif (café === x) run();\n",
    );
  });

  it('refuses an edit whose lines moved and occur twice', () => {
    const twice = `${text}if (café == x) run();\n`;
    expect(withByteEdits(`// é\n${twice}`, [equality])).toBeUndefined();
  });
});

describe('byteEditsFix', () => {
  const fs: FileSystem = {
    read: async (path) => (path === 'a.js' ? text : undefined),
    glob: async () => [],
  };
  const signal = (path: string, edits?: unknown) =>
    ({ location: { path, startLine: 2 }, value: edits ? { edits } : {} }) as unknown as Signal;

  it('writes the edited file', async () => {
    expect(await byteEditsFix(signal('a.js', [equality]), fs)).toEqual([
      { path: 'a.js', content: "const café = 'é';\nif (café === x) run();\n" },
    ]);
  });

  it.each([
    ['without edits', signal('a.js')],
    ['for a missing file', signal('b.js', [equality])],
    ['for a stale edit', signal('a.js', [{ ...equality, before: 'x' }])],
  ])('does nothing %s', async (_, given) => {
    expect(await byteEditsFix(given, fs)).toEqual([]);
  });
});
