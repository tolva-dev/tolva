import { describe, expect, it } from 'vitest';
import { supervisorOf } from './supervisor.ts';

describe('supervisorOf', () => {
  it.each([
    ['the unit names it', { TOLVA_SUPERVISOR: 'launchd', INVOCATION_ID: 'x' }, 'launchd'],
    ['systemd started the process', { INVOCATION_ID: 'abc' }, 'systemd'],
    ["this daemon's launch agent did", { XPC_SERVICE_NAME: 'dev.tolva.daemon' }, 'launchd'],
    ['another launchd job did', { XPC_SERVICE_NAME: 'com.apple.Terminal' }, null],
    ['nothing did', {}, null],
    ['an unknown name', { TOLVA_SUPERVISOR: 'runit' }, null],
  ])('is %s', (_name, env, expected) => {
    expect(supervisorOf(env)).toBe(expected);
  });
});
