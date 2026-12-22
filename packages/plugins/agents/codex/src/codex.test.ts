import { access, readFile } from 'node:fs/promises';
import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { codexAgent, codexArgs } from './codex.ts';
import { codexPlugin } from './index.ts';
import { parseCodex } from './parse.ts';

const output = (stdout: string, exitCode: number | null = 0, timedOut = false) => ({
  stdout,
  stderr: 'boom',
  exitCode,
  timedOut,
});

const success = output('{"type":"turn.completed"}');

describe('codex model', () => {
  it('passes the model a recipe chose before any resume', () => {
    const args = codexArgs({ cwd: '/w', prompt: 'p', session: 's' }, undefined, 'o4');
    expect(args.slice(3, 5)).toEqual(['--model', 'o4']);
    expect(codexArgs({ cwd: '/w', prompt: 'p' })).not.toContain('--model');
  });
});

describe('codex', () => {
  it('runs in a read-only sandbox and returns the last agent message', async () => {
    const lines = [
      { type: 'thread.started' },
      { type: 'item.completed', item: { type: 'agent_message', text: 'first' } },
      { type: 'item.completed', item: { type: 'reasoning', text: 'x' } },
      { type: 'item.completed', item: { type: 'agent_message', text: 'last' } },
      { type: 'turn.completed' },
    ].map((line) => JSON.stringify(line));
    const run = vi.fn<RunProcess>(async () => output(['garbage', ...lines].join('\n')));
    expect(await codexAgent(run).run({ cwd: '/w', prompt: 'p' })).toEqual({
      agent: 'codex',
      ok: true,
      message: 'last',
    });
    expect(run.mock.calls[0]?.[0].args).toEqual([
      'exec',
      '--json',
      '--skip-git-repo-check',
      '--cd',
      '/w',
      '--sandbox',
      'read-only',
      '-',
    ]);
  });

  it('fails when the turn does not complete', () => {
    expect(parseCodex(output('{"type":"turn.failed"}'))).toMatchObject({
      ok: false,
      error: 'turn did not complete',
    });
    expect(parseCodex(output('', null, true))).toMatchObject({ ok: false, error: 'timed out' });
  });

  it('reads tokens', () => {
    const codex = parseCodex(
      output(
        JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 7, output_tokens: 3 } }),
      ),
    );
    expect(codex.usage).toEqual({
      inputTokens: 7,
      outputTokens: 3,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    });
  });

  it('reads usage from a recorded `codex exec --json` run, with the model it asked for', async () => {
    const stdout = await readFile(new URL('recorded/exec.jsonl', import.meta.url), 'utf8');
    const run = vi.fn<RunProcess>(async () => output(stdout));
    expect(await codexAgent(run, {}, 'gpt-5-codex').run({ cwd: '/w', prompt: 'p' })).toEqual({
      agent: 'codex',
      ok: true,
      message: 'OK',
      session: '01a24993-d158-77b3-9691-c1c4db2fa932',
      model: 'gpt-5-codex',
      usage: { inputTokens: 21_286, outputTokens: 5, cacheReadTokens: 12_160, cacheWriteTokens: 0 },
    });
  });

  it('runs in a writable sandbox in write mode', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await codexAgent(run).run({ cwd: '/w', prompt: 'p', mode: 'write' });
    expect(run.mock.calls[0]?.[0].args).toContain('workspace-write');
  });

  it('reads a directory outside the worktree without making it writable', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await codexAgent(run).run({ cwd: '/w', prompt: 'p', mode: 'write', readDirs: ['/t/logs'] });
    const args = run.mock.calls[0]?.[0].args ?? [];
    expect(args).not.toContain('--add-dir');
    expect(args).not.toContain('/t/logs');
  });

  it('resumes a session and reports the session it ran in', async () => {
    const events = [
      { type: 'thread.started', thread_id: 'x-1' },
      { type: 'item.completed', item: { type: 'agent_message', text: 'ok' } },
      { type: 'turn.completed', usage: {} },
    ];
    const run = vi.fn<RunProcess>(async () =>
      output(events.map((e) => JSON.stringify(e)).join('\n')),
    );
    const codex = await codexAgent(run).run({ cwd: '/w', prompt: 'p', session: 'x-0' });
    expect(codex.session).toBe('x-1');
    expect(run.mock.calls[0]?.[0]?.args.slice(-3)).toEqual(['resume', 'x-0', '-']);
  });
});

describe('codex structured output', () => {
  const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object' };

  it('declares native structured output and passes the schema in a file to --output-schema', async () => {
    const written: string[] = [];
    const run = vi.fn<RunProcess>(async (input) => {
      const file = input.args[input.args.indexOf('--output-schema') + 1] ?? '';
      written.push(await readFile(file, 'utf8'));
      return success;
    });
    const codex = codexAgent(run);
    await codex.run({ cwd: '/w', prompt: 'p', schema, session: 'x-0' });
    const args = run.mock.calls[0]?.[0].args ?? [];
    expect(codex.capabilities).toEqual({ structuredOutput: true, systemPrompt: true });
    expect(args.slice(-3)).toEqual(['resume', 'x-0', '-']);
    expect(JSON.parse(written[0] ?? '')).toEqual({ type: 'object' });
    await expect(access(args[args.indexOf('--output-schema') + 1] ?? '')).rejects.toThrow();
  });

  it('leaves --output-schema out without a schema', () => {
    expect(codexArgs({ cwd: '/w', prompt: 'p' })).not.toContain('--output-schema');
  });
});

describe('codex environment', () => {
  it('hands the agent exactly the environment it was given', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await codexAgent(run, { PATH: '/usr/bin' }).run({ cwd: '/w', prompt: 'p' });
    expect(run.mock.calls[0]?.[0].env).toEqual({ PATH: '/usr/bin' });
  });

  it('builds the default environment with its own login and without forge tokens', async () => {
    vi.stubEnv('GH_TOKEN', 'gh');
    vi.stubEnv('OPENAI_API_KEY', 'sk-openai');
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant');
    const run = vi.fn<RunProcess>(async () => success);
    await codexAgent(run).run({ cwd: '/w', prompt: 'p' });
    vi.unstubAllEnvs();
    const env = run.mock.calls[0]?.[0].env;
    expect(env).toMatchObject({ OPENAI_API_KEY: 'sk-openai' });
    expect(env).not.toHaveProperty('GH_TOKEN');
    expect(env).not.toHaveProperty('ANTHROPIC_API_KEY');
  });

  it('registers one runner that declares the Codex prefixes', () => {
    expect(codexPlugin.agents).toMatchObject([
      { id: 'codex', command: 'codex', envPrefixes: ['OPENAI_', 'CODEX_'] },
    ]);
  });
});
