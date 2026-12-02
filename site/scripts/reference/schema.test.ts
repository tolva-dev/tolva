import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { keyRows, typeOf } from './schema.ts';

describe('typeOf', () => {
  it.each([
    [z.string(), 'string'],
    [z.number().int().optional(), 'number'],
    [z.number().nullable(), 'number | null'],
    [z.enum(['a', 'b']), "'a' | 'b'"],
    [z.array(z.union([z.string(), z.number()])), '(string | number)[]'],
    [z.record(z.string(), z.boolean()), 'map of boolean'],
    [z.partialRecord(z.enum(['x']), z.number()), "map of number by 'x'"],
    [z.union([z.object({ a: z.string() }), z.object({ b: z.string() })]), '{ a } | { b }'],
    [z.unknown(), 'any'],
  ])('renders %#', (schema, expected) => {
    expect(typeOf(schema)).toBe(expected);
  });
});

describe('keyRows', () => {
  it('expands objects, lists of objects, and maps of objects with descriptions', () => {
    const schema = z.strictObject({
      top: z.string().describe('The top key'),
      list: z.array(z.strictObject({ id: z.string() })).optional(),
      map: z.record(z.string(), z.strictObject({ on: z.boolean().default(true) })).optional(),
      scalars: z.record(z.string(), z.string()).optional(),
    });
    expect(
      keyRows(schema).map(({ key, required, default: value, description }) => [
        key,
        required,
        value,
        description,
      ]),
    ).toEqual([
      ['top', true, undefined, 'The top key'],
      ['list', false, undefined, undefined],
      ['list[].id', true, undefined, undefined],
      ['map', false, undefined, undefined],
      ['map.<name>', false, undefined, undefined],
      ['map.<name>.on', false, 'true', undefined],
      ['scalars', false, undefined, undefined],
    ]);
  });
});
