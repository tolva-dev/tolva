import { describe, expect, it } from 'vitest';
import { runCommand, type RunOutcome } from './run.ts';

const node = process.execPath;

describe('runCommand', () => {
  it.each<[string, { command: string; args: string[] }, RunOutcome]>([
    ['a command that exits cleanly', { command: node, args: ['-e', ''] }, { status: 'ok' }],
    [
      'a command that is not installed',
      { command: 'tolva-no-such-notifier', args: [] },
      { status: 'missing' },
    ],
    [
      'a command that fails with its exit code',
      { command: node, args: ['-e', 'process.exit(3)'] },
      { status: 'failed', code: '3' },
    ],
  ])('reports %s', async (_name, command, outcome) => {
    expect(await runCommand(command)).toEqual(outcome);
  });
});
