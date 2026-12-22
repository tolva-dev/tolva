import { readFile } from 'node:fs/promises';
import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { claudeAgent } from './claude.ts';
import { claudePlugin } from './index.ts';
import { parseClaude } from './parse.ts';

const output = (stdout: string, exitCode: number | null = 0, timedOut = false) => ({
  stdout,
  stderr: 'boom',
  exitCode,
  timedOut,
});

const success = output(JSON.stringify({ subtype: 'success', result: 'hi' }));

describe('claude', () => {
  it('runs read-only with the prompt on stdin', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    expect(await claudeAgent(run).run({ cwd: '/w', prompt: 'p' })).toEqual({
      agent: 'claude',
      ok: true,
      message: 'hi',
    });
    const input = run.mock.calls[0]?.[0];
    expect(input).toMatchObject({ command: 'claude', cwd: '/w', stdin: 'p' });
    expect(input?.args).toEqual(
      expect.arrayContaining(['-p', '--disallowedTools', 'Bash', 'Edit', 'Write']),
    );
  });

  it('reports errors, timeouts, and unreadable output', () => {
    expect(
      parseClaude(output(JSON.stringify({ subtype: 'error_max_turns', is_error: true }))),
    ).toMatchObject({ ok: false, error: 'agent reported an error' });
    expect(parseClaude(output('', null, true))).toMatchObject({ ok: false, error: 'timed out' });
    expect(parseClaude(output('', 1))).toMatchObject({ ok: false, error: 'exited with 1: boom' });
    expect(parseClaude(output('not json'))).toMatchObject({
      ok: false,
      error: 'unreadable output',
    });
  });

  it('reads tokens and cost', () => {
    const claude = parseClaude(
      output(
        JSON.stringify({
          subtype: 'success',
          result: 'x',
          total_cost_usd: 0.12,
          usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 5 },
        }),
      ),
    );
    expect(claude.usage).toEqual({
      inputTokens: 100,
      outputTokens: 5,
      cacheReadTokens: 90,
      cacheWriteTokens: 0,
      costUsd: 0.12,
    });
  });

  it('reads usage, cost, and model from a recorded `--output-format json` result', async () => {
    const stdout = await readFile(new URL('recorded/result.json', import.meta.url), 'utf8');
    expect(parseClaude(output(stdout))).toEqual({
      agent: 'claude',
      ok: true,
      message: 'OK',
      session: '323d5738-d8c2-4d2f-b1d3-f22d9a700c84',
      model: 'claude-haiku-4-5-20251001',
      usage: {
        inputTokens: 24_492,
        outputTokens: 91,
        cacheReadTokens: 13_696,
        cacheWriteTokens: 10_786,
        costUsd: 0.0234066,
      },
    });
  });

  it('asks for the model a recipe chose, and the default otherwise', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run, {}, 'opus').run({ cwd: '/w', prompt: 'p' });
    await claudeAgent(run, {}).run({ cwd: '/w', prompt: 'p' });
    const [chosen, plain] = run.mock.calls.map(([input]) => input.args);
    expect(chosen?.slice(chosen.indexOf('--model'), chosen.indexOf('--model') + 2)).toEqual([
      '--model',
      'opus',
    ]);
    expect(plain).not.toContain('--model');
  });

  it('edits without a shell in write mode', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run).run({ cwd: '/w', prompt: 'p', mode: 'write' });
    const args = run.mock.calls[0]?.[0].args ?? [];
    expect(args).toEqual(
      expect.arrayContaining(['acceptEdits', 'Read,Glob,Grep,Edit,Write,MultiEdit']),
    );
    expect(
      args.slice(args.indexOf('--disallowedTools') + 1, args.indexOf('--disable-slash-commands')),
    ).toEqual(['Bash']);
  });

  it('adds each readable directory outside the worktree', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run).run({ cwd: '/w', prompt: 'p', mode: 'write', readDirs: ['/t/logs'] });
    const args = run.mock.calls[0]?.[0].args ?? [];
    expect(args.slice(args.indexOf('--add-dir'), args.indexOf('--add-dir') + 2)).toEqual([
      '--add-dir',
      '/t/logs',
    ]);
    expect(args).not.toContain('Bash(*)');
  });

  it('resumes a session and reports the session it ran in', async () => {
    const run = vi.fn<RunProcess>(async () =>
      output(JSON.stringify({ subtype: 'success', result: 'ok', session_id: 'c-1' })),
    );
    const claude = await claudeAgent(run).run({ cwd: '/w', prompt: 'p', session: 'c-0' });
    expect(claude.session).toBe('c-1');
    expect(run.mock.calls[0]?.[0]?.args.slice(-2)).toEqual(['--resume', 'c-0']);
  });
});

describe('claude structured output', () => {
  const schema = { type: 'object', properties: { ok: { type: 'boolean' } } };

  it('declares native structured output and passes the schema as --json-schema', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    const claude = claudeAgent(run);
    await claude.run({ cwd: '/w', prompt: 'p', schema, session: 'c-0' });
    const args = run.mock.calls[0]?.[0].args ?? [];
    expect(claude.capabilities).toEqual({ structuredOutput: true, systemPrompt: true });
    expect(args.slice(-4)).toEqual(['--json-schema', JSON.stringify(schema), '--resume', 'c-0']);
  });

  it('leaves the $schema dialect line out of --json-schema', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    const dialect = { $schema: 'https://json-schema.org/draft/2020-12/schema', ...schema };
    await claudeAgent(run).run({ cwd: '/w', prompt: 'p', schema: dialect });
    const args = run.mock.calls[0]?.[0].args ?? [];
    expect(args[args.indexOf('--json-schema') + 1]).toBe(JSON.stringify(schema));
  });

  it('leaves --json-schema out without a schema', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run).run({ cwd: '/w', prompt: 'p' });
    expect(run.mock.calls[0]?.[0].args).not.toContain('--json-schema');
  });

  it('reads the structured reply and the model that wrote most of it', () => {
    const stdout = JSON.stringify({
      subtype: 'success',
      result: 'prose',
      structured_output: { ok: true },
      modelUsage: { 'small-model': { outputTokens: 3 }, 'main-model': { outputTokens: 900 } },
    });
    expect(parseClaude(output(stdout))).toMatchObject({
      message: '{"ok":true}',
      model: 'main-model',
    });
  });
});

describe('claude environment', () => {
  it('hands the agent exactly the environment it was given', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run, { PATH: '/usr/bin' }).run({ cwd: '/w', prompt: 'p' });
    expect(run.mock.calls[0]?.[0].env).toEqual({ PATH: '/usr/bin' });
  });

  it('builds the default environment with its own login and without forge tokens', async () => {
    vi.stubEnv('GH_TOKEN', 'gh');
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant');
    vi.stubEnv('OPENAI_API_KEY', 'sk-openai');
    const run = vi.fn<RunProcess>(async () => success);
    await claudeAgent(run).run({ cwd: '/w', prompt: 'p' });
    vi.unstubAllEnvs();
    const env = run.mock.calls[0]?.[0].env;
    expect(env).toMatchObject({ ANTHROPIC_API_KEY: 'sk-ant' });
    expect(env).not.toHaveProperty('GH_TOKEN');
    expect(env).not.toHaveProperty('OPENAI_API_KEY');
  });

  it('registers one runner that declares the Claude prefixes', () => {
    expect(claudePlugin.agents).toMatchObject([
      { id: 'claude', command: 'claude', envPrefixes: ['ANTHROPIC_', 'CLAUDE_'] },
    ]);
  });
});
