import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { codexAgent, codexArgs, maxDeveloperInstructions, tomlString } from './codex.ts';

const success = { stdout: '{"type":"turn.completed"}', stderr: '', exitCode: 0, timedOut: false };

describe('codex system prompt', () => {
  it('passes the system prompt as developer instructions before resume', () => {
    const args = codexArgs({ cwd: '/w', prompt: 'p', system: 'Be "brief".\nOK', session: 's' });
    const at = args.indexOf('-c');
    expect(args[at + 1]).toBe('developer_instructions="Be \\"brief\\".\\nOK"');
    expect(at).toBeLessThan(args.indexOf('resume'));
  });

  it('prepends a system prompt too long for an argument to stdin', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    const system = 'x'.repeat(maxDeveloperInstructions + 1);
    await codexAgent(run).run({ cwd: '/w', prompt: 'task', system });
    const input = run.mock.calls[0]?.[0];
    expect(input?.args).not.toContain('-c');
    expect(input?.stdin).toBe(`${system}\n\ntask`);
  });

  it.each([
    ['quotes and newlines', 'a"b\nc', '"a\\"b\\nc"'],
    ['DEL', 'a\x7fb', '"a\\u007fb"'],
  ])('writes %s as a TOML basic string', (_, text, toml) => {
    expect(tomlString(text)).toBe(toml);
  });
});
