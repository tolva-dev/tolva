import { describe, expect, it, vi } from 'vitest';
import type { Command } from '@tolva/runtime/cli/command.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { fakeForge } from '@tolva/runtime/forge/forge.fixtures.ts';
import { openRunLog } from '@tolva/runtime/history/run-log.ts';
import { daemonCommandWith, type DaemonDependencies } from './index.ts';
import type { RestartPlan } from './update/relaunch.ts';

const config = { '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' };

function daemon(more: Partial<DaemonDependencies>) {
  const log = openRunLog(':memory:');
  vi.spyOn(log, 'close').mockImplementation(() => undefined);
  const statuses: DaemonStatus[] = [];
  const command = daemonCommandWith({
    clone: async () => '/clone',
    forgeFor: async () => fakeForge({ openPullRequests: vi.fn(async () => []) }),
    openLog: () => log,
    writeStatus: async (_, status) => void statuses.push(status),
    ...more,
  });
  return { command: command as Command, log, statuses };
}

describe('operate:daemon --self-update', () => {
  it('drains after the pass that found newer code, applies it, and restarts', async () => {
    const apply = vi.fn(async () => undefined);
    const plans: RestartPlan[] = [];
    const { command, log, statuses } = daemon({
      findUpdate: async () => async () => ({ from: 'aaa', to: 'bbb', apply }),
      relaunch: (plan) => {
        plans.push(plan);
        return 75;
      },
    });
    const io = fakeIo(config, { env: { INVOCATION_ID: 'x' } });
    const code = await run(['operate:daemon', '--self-update', '--loops', 'land'], [command], io);
    expect(code).toBe(75);
    expect(apply).toHaveBeenCalledOnce();
    expect(plans[0]).toMatchObject({ supervisor: 'systemd', execPath: process.execPath });
    expect(statuses.some((status) => status.updating === 'bbb')).toBe(true);
    expect(statuses.at(-1)).toMatchObject({ state: 'stopped', passes: 1, supervisor: 'systemd' });
    expect(log.query({ kind: 'daemon/exit' })).toMatchObject([
      { payload: { reason: 'update', update: { from: 'aaa', to: 'bbb', outcome: 'applied' } } },
    ]);
    expect(io.out.at(-1)).toBe('Stopped after 1 pass(es); updated aaa to bbb, restarting');
  });

  it('never looks for updates without the flag', async () => {
    const findUpdate = vi.fn(async () => 'never');
    const { command } = daemon({ findUpdate });
    await run(['operate:daemon', '--once', '--loops', 'land'], [command], fakeIo(config));
    expect(findUpdate).not.toHaveBeenCalled();
  });
});

describe('operate:daemon --install-service', () => {
  it.skipIf(!['linux', 'darwin'].includes(process.platform))(
    'shows the unit for this invocation under --dry-run and writes nothing',
    async () => {
      const io = fakeIo(config);
      const args = ['operate:daemon', '--install-service', '--dry-run', '--health', '7878'];
      expect(await run(args, [daemon({}).command], io)).toBe(0);
      const text = io.out.join('\n');
      expect(text).toContain('Would write the');
      expect(text).toContain('operate:daemon');
      expect(text).toContain('7878');
      expect(text).not.toContain('--dry-run');
    },
  );
});
