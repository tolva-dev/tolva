import { describe, expect, it, vi } from 'vitest';
import type { Command } from '../../../runtime/cli/command.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import type { DaemonStatus } from '../../../runtime/daemon/status-file.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { daemonCommandWith } from './index.ts';

describe('operate:daemon with a stuck item', () => {
  it('reports it, records work/stuck, and exits without waiting for it to settle', async () => {
    const config = {
      '/home/user/.config/tolva/config.yml':
        'repositories: [o/r]\nscheduler: { deadlines: { merge: 0.0005 } }\n',
    };
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 7, headSha: 'a', headRef: 'x', draft: false },
      ]),
    });
    const hung: Command = {
      name: 'stage:land',
      aliases: [],
      scope: 'forge',
      summary: 'Land',
      options: {},
      run: () => new Promise(() => undefined),
      render: () => '',
    };
    const log = openRunLog(':memory:');
    vi.spyOn(log, 'close').mockImplementation(() => undefined);
    const statuses: DaemonStatus[] = [];
    const abandon = vi.fn();
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => forge,
      openLog: () => log,
      writeStatus: async (_, status) => void statuses.push(status),
      abandon,
    });
    const io = fakeIo(config);
    const code = await run(
      ['operate:daemon', '--once', '--loops', 'land'],
      [command as Command, hung],
      io,
    );
    expect(code).toBe(0);
    const lines = io.out.slice(0, -1).map((line) => JSON.parse(line));
    expect(lines.map((line) => line.event)).toEqual(['pass', 'stuck', 'stopped']);
    expect(lines[2].stuck).toMatchObject([{ kind: 'merge', subject: { number: 7 } }]);
    expect(io.out.at(-1)).toBe('Stopped after 1 pass(es); stuck: merge o/r#7');
    expect(log.query({ kind: 'work/stuck' })).toMatchObject([{ payload: { kind: 'merge' } }]);
    expect(statuses.at(-1)).toMatchObject({ state: 'stopped', stuck: [{ kind: 'merge' }] });
    expect(abandon).toHaveBeenCalledOnce();
  });
});
