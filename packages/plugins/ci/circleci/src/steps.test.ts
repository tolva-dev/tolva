import { ciComment, ciRun, ciScript, ciStep } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { commandStep, runSteps } from './steps.ts';

describe('runSteps', () => {
  it('turns run steps into CircleCI runs and drops the steps that use an action', () => {
    const steps = [
      ...ciStep(['uses: actions/setup-go@abc # v6', 'with:', '  go-version-file: go.mod']),
      ...ciRun('Test', 'go test ./...'),
      ...ciComment(['add a coverage plugin first']),
      ...ciScript('Collect', ['mkdir -p reports', '', 'cp a reports/'], true),
      ...ciStep(['run: make lint']),
    ];
    expect(runSteps(steps)).toEqual([
      '      - run:',
      '          name: Test',
      '          command: go test ./...',
      '      # add a coverage plugin first',
      '      - run:',
      '          name: Collect',
      '          when: always',
      '          command: |',
      '            mkdir -p reports',
      '',
      '            cp a reports/',
      '      - run:',
      '          command: make lint',
    ]);
  });
});

describe('commandStep', () => {
  it('runs one command inline and several as a block', () => {
    expect(commandStep('Set up', ['sudo corepack enable'])).toEqual([
      '      - run:',
      '          name: Set up',
      '          command: sudo corepack enable',
    ]);
    expect(commandStep('Set up', ['a', 'b'], true)).toContain('          when: always');
  });
});
