import { workItem, type WorkKind, type WorkSubject } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { commandArgs, type ArgOptions } from './args.ts';

const repository: WorkSubject = { kind: 'repository' };

function item(kind: WorkKind, subject: WorkSubject = repository) {
  return workItem({ repo: 'o/r', subject, kind, version: '', facts: {}, source: { trigger: 's' } });
}

describe('commandArgs', () => {
  it.each<[string, ReturnType<typeof item>, ArgOptions, string[]]>([
    ['a record item', item('record'), { dryRun: false }, ['--json']],
    [
      'a record item that runs the runtime checks',
      item('record'),
      { dryRun: false, recordRuntime: true },
      ['--json', '--runtime'],
    ],
    [
      'a dry run of it',
      item('record'),
      { dryRun: true, recordRuntime: true },
      ['--json', '--runtime', '--dry-run'],
    ],
    [
      'a pull request item, never with --runtime',
      item('review', { kind: 'pull', number: 7 }),
      { dryRun: false, recordRuntime: true },
      ['7', '--json'],
    ],
    ['another repository item', item('learn'), { dryRun: false, recordRuntime: true }, ['--json']],
    [
      'Build’s implementation',
      item('build-implement'),
      { dryRun: true },
      ['--json', '--implement', '--dry-run'],
    ],
    [
      'claim cases for a pull request',
      item('cases', { kind: 'pull', number: 7 }),
      { dryRun: false },
      ['--pr', '7', '--json'],
    ],
  ])('gives %s', (_name, given, options, args) => {
    expect(commandArgs(given, options)).toEqual(args);
  });
});
