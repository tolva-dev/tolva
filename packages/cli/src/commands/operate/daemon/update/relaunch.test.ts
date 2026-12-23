import { describe, expect, it, vi } from 'vitest';
import { relaunch } from './relaunch.ts';

const plan = {
  execPath: '/usr/bin/node',
  args: ['/src/main.ts', 'operate:daemon'],
  cwd: '/src',
  env: { A: '1' },
};

describe('relaunch', () => {
  it('leaves the start to a supervisor, exiting 75', () => {
    const spawn = vi.fn();
    expect(relaunch({ ...plan, supervisor: 'systemd' }, spawn)).toBe(75);
    expect(spawn).not.toHaveBeenCalled();
  });

  it('starts its successor detached on the same output without one', () => {
    const unref = vi.fn();
    const spawn = vi.fn(() => ({ unref }));
    expect(relaunch({ ...plan, supervisor: null }, spawn)).toBe(0);
    expect(spawn).toHaveBeenCalledWith('/usr/bin/node', ['/src/main.ts', 'operate:daemon'], {
      cwd: '/src',
      env: { A: '1' },
      detached: true,
      stdio: 'inherit',
    });
    expect(unref).toHaveBeenCalled();
  });
});
