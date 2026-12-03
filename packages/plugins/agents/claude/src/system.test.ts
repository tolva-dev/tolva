import { access, readFile } from 'node:fs/promises';
import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { claudeAgent } from './claude.ts';

const success = {
  stdout: JSON.stringify({ subtype: 'success', result: 'hi' }),
  stderr: '',
  exitCode: 0,
  timedOut: false,
};

describe('claude system prompt', () => {
  it('appends the system prompt from a file kept only for the call', async () => {
    const written: string[] = [];
    const run = vi.fn<RunProcess>(async (input) => {
      written.push(
        await readFile(
          input.args[input.args.indexOf('--append-system-prompt-file') + 1] ?? '',
          'utf8',
        ),
      );
      return success;
    });
    const claude = claudeAgent(run);
    await claude.run({ cwd: '/w', prompt: 'task', system: 'contract' });
    const input = run.mock.calls[0]?.[0];
    expect(claude.capabilities).toEqual({ structuredOutput: true, systemPrompt: true });
    expect(written).toEqual(['contract']);
    expect(input?.stdin).toBe('task');
    await expect(access(input?.args.at(-1) ?? '')).rejects.toThrow();
  });

  it('adds no system prompt flag without one', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run).run({ cwd: '/w', prompt: 'task' });
    expect(run.mock.calls[0]?.[0].args).not.toContain('--append-system-prompt-file');
  });
});
