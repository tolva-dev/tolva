import { describe, expect, it } from 'vitest';
import { decodedOutput, describeBytes, outputDiff } from './differential-output.ts';

const bytes = (...values: number[]) => new Uint8Array(values);
const digits = [{ pattern: String.raw`\d`, replace: '#' }];

describe('decodedOutput', () => {
  it.each([
    ['valid UTF-8', bytes(0x68, 0xc3, 0xa9), 'hé'],
    ['nothing', bytes(), ''],
  ])('decodes %s as text', (_, given, text) => {
    expect(decodedOutput(given)).toBe(text);
  });

  it('keeps bytes that are not UTF-8', () => {
    expect(decodedOutput(bytes(0xff, 0x01))).toEqual(bytes(0xff, 0x01));
  });
});

describe('outputDiff', () => {
  it.each([
    ['text normalized alike', 'took 1', 'took 2', []],
    ['equal bytes', bytes(0xff, 1), bytes(0xff, 1), []],
    ['bytes differing at an offset', bytes(0xff, 1, 2), bytes(0xff, 9, 2), ['@@ byte 1 @@']],
    ['bytes one side longer', bytes(0xff), bytes(0xff, 0), ['@@ byte 1 @@']],
    ['text against bytes', '1', bytes(0xff), ['@@ byte 0 @@']],
    ['bytes unaffected by normalizers', bytes(0xff, 0x31), bytes(0xff, 0x32), ['@@ byte 1 @@']],
  ] as const)('%s', (_, base, head, start) => {
    expect(outputDiff(base, head, digits).slice(0, start.length)).toEqual(start);
  });

  it('describes both sides of a byte difference by size and hash', () => {
    const [base, head] = [bytes(0xff), bytes(0xfe, 0)];
    expect(outputDiff(base, head, [])).toEqual([
      '@@ byte 0 @@',
      `- ${describeBytes(base)}`,
      `+ ${describeBytes(head)}`,
    ]);
    expect(describeBytes(base)).toMatch(/^1 bytes, sha256 [0-9a-f]{16}$/);
  });
});
