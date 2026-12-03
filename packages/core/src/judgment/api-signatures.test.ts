import type { ApiParam, ApiSignature } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { signatureChanges } from './api-signatures.ts';

const param = (name: string, marks: Partial<ApiParam> = {}): ApiParam => ({
  name,
  optional: false,
  rest: false,
  ...marks,
});
const signature = (params: ApiParam[], returns?: string): ApiSignature => ({
  ...{ name: 'f', kind: 'function', line: 1, exported: true, params },
  ...(returns !== undefined && { returns }),
});

describe('signatureChanges', () => {
  it.each([
    ['nothing for the same signature', [param('a')], [param('a')], []],
    ['nothing for a renamed parameter', [param('a')], [param('b')], []],
    [
      'nothing for a new optional parameter',
      [param('a')],
      [param('a'), param('b', { optional: true })],
      [],
    ],
    [
      'a new required parameter',
      [param('a')],
      [param('a'), param('b')],
      ['requires 2 parameters, was 1'],
    ],
    [
      'an optional parameter made required',
      [param('a', { optional: true })],
      [param('a')],
      ['parameter `a` became required'],
    ],
    ['a removed parameter', [param('a'), param('b')], [param('a')], ['takes 1 parameters, was 2']],
    [
      'a lost rest parameter',
      [param('a'), param('more', { rest: true })],
      [param('a')],
      ['no longer takes the rest parameter `more`'],
    ],
    [
      'nothing for fewer parameters before a new rest',
      [param('a'), param('b')],
      [param('a', { rest: true })],
      [],
    ],
    [
      'a parameter type written differently',
      [param('a', { type: 'number' })],
      [param('a', { type: 'string' })],
      ['parameter `a`: `number` → `string`'],
    ],
    [
      'nothing for a type added where none was written',
      [param('a')],
      [param('a', { type: 'string' })],
      [],
    ],
  ])('reports %s', (_, base, head, expected) => {
    expect(signatureChanges(signature(base), signature(head))).toEqual(expected);
  });

  it('reports a return type written differently, and none where either has none', () => {
    expect(signatureChanges(signature([], 'number'), signature([], 'string'))).toEqual([
      'returns `string`, was `number`',
    ]);
    expect(signatureChanges(signature([]), signature([], 'string'))).toEqual([]);
  });
});
