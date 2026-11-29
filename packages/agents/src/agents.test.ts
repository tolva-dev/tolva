import { describe, expect, it, vi } from 'vitest';
import { claudeAgent, codexAgent, parseClaude, parseCodex } from './agent.ts';
import { extractJson } from './json.ts';
import { runProcess, type RunProcess } from './process.ts';

const output = (stdout: string, exitCode: number | null = 0, timedOut = false) => ({
  stdout,
  stderr: 'boom',
  exitCode,
  timedOut,
});

describe('claude', () => {
  it('runs read-only with the prompt on stdin', async () => {
    const run = vi.fn<RunProcess>(async () =>
      output(JSON.stringify({ subtype: 'success', result: 'hi' })),
    );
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
});

describe('extractJson', () => {
  it('reads fenced or bare JSON and gives up on anything else', () => {
    expect(extractJson('text\n```json\n{"a":1}\n```\nmore')).toEqual({ a: 1 });
    expect(extractJson('Result: {"b": [2]} done')).toEqual({ b: [2] });
    expect(extractJson('no json here')).toBeUndefined();
    expect(extractJson('```\n{"c":3}\n```')).toEqual({ c: 3 });
    expect(extractJson('```json\n{broken\n```')).toBeUndefined();
    expect(extractJson('```json no newline')).toBeUndefined();
    expect(extractJson('```\n' + '\n '.repeat(50_000))).toBeUndefined();
  });
});

describe('runProcess', () => {
  it('pipes stdin, captures output, and enforces the timeout', async () => {
    const echo = await runProcess({
      command: process.execPath,
      args: ['-e', 'process.stdin.pipe(process.stdout)'],
      cwd: '.',
      stdin: 'hello',
      timeoutMs: 5000,
      env: {},
    });
    expect(echo).toMatchObject({ stdout: 'hello', exitCode: 0, timedOut: false });
    const slow = await runProcess({
      command: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 10000)'],
      cwd: '.',
      stdin: '',
      timeoutMs: 100,
      env: {},
    });
    expect(slow.timedOut).toBe(true);
    const missing = await runProcess({
      command: 'tolva-no-such-command',
      args: [],
      cwd: '.',
      stdin: '',
      timeoutMs: 1000,
      env: {},
    });
    expect(missing.stderr).toContain('ENOENT');
  });
});

describe('usage', () => {
  it('reads tokens and cost from Claude and tokens from Codex', () => {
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
    expect(claude.usage).toEqual({ inputTokens: 100, outputTokens: 5, costUsd: 0.12 });
    const codex = parseCodex(
      output(
        JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 7, output_tokens: 3 } }),
      ),
    );
    expect(codex.usage).toEqual({ inputTokens: 7, outputTokens: 3 });
  });
});

describe('write mode', () => {
  it('lets Claude edit without a shell and runs Codex in a writable sandbox', async () => {
    const claude = vi.fn<RunProcess>(async () =>
      output(JSON.stringify({ subtype: 'success', result: 'done' })),
    );
    await claudeAgent(claude).run({ cwd: '/w', prompt: 'p', mode: 'write' });
    const args = claude.mock.calls[0]?.[0].args ?? [];
    expect(args).toEqual(
      expect.arrayContaining(['acceptEdits', 'Read,Glob,Grep,Edit,Write,MultiEdit']),
    );
    expect(
      args.slice(args.indexOf('--disallowedTools') + 1, args.indexOf('--disable-slash-commands')),
    ).toEqual(['Bash']);
    const codex = vi.fn<RunProcess>(async () => output('{"type":"turn.completed"}'));
    await codexAgent(codex).run({ cwd: '/w', prompt: 'p', mode: 'write' });
    expect(codex.mock.calls[0]?.[0].args).toContain('workspace-write');
  });
});

describe('agent sessions', () => {
  it('resumes a session and reports the session it ran in', async () => {
    const claudeRun = vi.fn<RunProcess>(async () => ({
      stdout: JSON.stringify({ subtype: 'success', result: 'ok', session_id: 'c-1' }),
      stderr: '',
      exitCode: 0,
      timedOut: false,
    }));
    const claude = await claudeAgent(claudeRun).run({ cwd: '/w', prompt: 'p', session: 'c-0' });
    expect(claude.session).toBe('c-1');
    expect(claudeRun.mock.calls[0]?.[0]?.args.slice(-2)).toEqual(['--resume', 'c-0']);
    const events = [
      { type: 'thread.started', thread_id: 'x-1' },
      { type: 'item.completed', item: { type: 'agent_message', text: 'ok' } },
      { type: 'turn.completed', usage: {} },
    ];
    const codexRun = vi.fn<RunProcess>(async () => ({
      stdout: events.map((e) => JSON.stringify(e)).join('\n'),
      stderr: '',
      exitCode: 0,
      timedOut: false,
    }));
    const codex = await codexAgent(codexRun).run({ cwd: '/w', prompt: 'p', session: 'x-0' });
    expect(codex.session).toBe('x-1');
    expect(codexRun.mock.calls[0]?.[0]?.args.slice(-3)).toEqual(['resume', 'x-0', '-']);
  });
});
