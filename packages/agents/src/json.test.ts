import { describe, expect, it } from 'vitest';
import { extractJson } from './json.ts';

describe('extractJson', () => {
  it('reads fenced or bare JSON and gives up on anything else', () => {
    expect(extractJson('text\n```json\n{"a":1}\n```\nmore')).toEqual({ a: 1 });
    expect(extractJson('Result: {"b": [2]} done')).toEqual({ b: [2] });
    expect(extractJson('no json here')).toBeUndefined();
    expect(extractJson('```\n{"c":3}\n```')).toEqual({ c: 3 });
    expect(extractJson('```json\n{broken\n```')).toBeUndefined();
    expect(extractJson('```json no newline')).toBeUndefined();
    expect(extractJson('```\n' + '\n '.repeat(50_000))).toBeUndefined();
  });
});
