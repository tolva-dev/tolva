import { describe, expect, it } from 'vitest';
import { elixirRuntime, erlangRuntime } from './runtime.ts';

const runtimes = { elixir: elixirRuntime, erlang: erlangRuntime };

describe('BEAM runtimes', () => {
  it.each([
    ['elixir', '1.15.7-otp-26', '1.15'],
    ['elixir', '1.18', '1.18'],
    ['erlang', '26.2.1', '26'],
    ['erlang', 'OTP-27.0', '27'],
    ['erlang', 'master', undefined],
  ] as const)('reads the release line of %s %s', (runtime, version, line) => {
    expect(runtimes[runtime].lineOf(version)).toBe(line);
  });
});
