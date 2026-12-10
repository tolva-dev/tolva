import { describe, expect, it } from 'vitest';
import { ciCommands } from './ci-commands.ts';
import { ciComment, ciRun, ciScript, ciStep } from './ecosystem-helpers.ts';

describe('ciCommands', () => {
  it('reads run steps as commands, keeps comments, and drops steps that use an action', () => {
    const steps = [
      ...ciStep(['uses: actions/setup-go@abc # v6', 'with:', '  go-version-file: go.mod']),
      ...ciRun('Test', 'go test ./...'),
      ...ciComment(['add a coverage plugin first']),
      ...ciScript('Collect', ['mkdir -p reports', '', 'cp a reports/'], true),
      ...ciStep(['run: make lint']),
    ];
    expect(ciCommands(steps)).toEqual([
      { kind: 'command', name: 'Test', command: 'go test ./...', always: false },
      { kind: 'comment', text: '# add a coverage plugin first' },
      {
        kind: 'command',
        name: 'Collect',
        command: 'mkdir -p reports\n\ncp a reports/',
        always: true,
      },
      { kind: 'command', command: 'make lint', always: false },
    ]);
  });
});
