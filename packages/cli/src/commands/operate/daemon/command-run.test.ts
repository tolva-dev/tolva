import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { recordCommand } from './command-run.ts';

describe('recordCommand', () => {
  it('records the command with secret-like option values masked', () => {
    const events: RunEvent[] = [];
    recordCommand((event) => events.push(event), {
      repo: 'o/r',
      pull: 7,
      command: 'stage:land',
      args: ['7', '--token', 'ghp_x', '--api-key=k', '--json'],
      code: 0,
      envelope: {},
    });
    expect(events[0]?.payload).toMatchObject({
      args: ['7', '--token', '***', '--api-key=***', '--json'],
    });
  });
});
