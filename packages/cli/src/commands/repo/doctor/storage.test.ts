import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { eventRecorder } from '../../../runtime/history/events.ts';
import { openRunLog, runLogPath } from '../../../runtime/history/run-log.ts';
import { prunedEvent } from '../../../runtime/storage/prune.ts';
import { file, machine } from '../../../runtime/storage/storage.fixtures.ts';
import { commands } from '../../../registry.fixtures.ts';

describe('repo:doctor storage', () => {
  it('reports disk use, warns about a store over its limit, and names the last prune', async () => {
    const made = await machine();
    const tools = await file(join(made.env.XDG_CACHE_HOME, 'tolva', 'tools', 'a.json'), 2048);
    const log = openRunLog(runLogPath(made.env, made.home));
    const event = prunedEvent([{ store: 'temp', removed: ['/t'], bytes: 10 }], 'daemon');
    if (event) eventRecorder((each) => log.append(each)).record(event);
    log.close();
    const config = {
      [join(made.home, '.config/tolva/config.yml')]: 'storage: { tools: { maxSizeMb: 0.001 } }',
    };
    const io = fakeIo(config, { env: made.env, home: made.home });
    await run(['repo:doctor', '--json'], commands, io);
    const checks = JSON.parse(io.out[0] as string).result.checks.filter(
      (check: { id: string }) => check.id === 'storage',
    );
    expect(checks[0].detail).toMatch(/^tools 2\.0 KB of 1\.0 KB \(over the limit\); releases 0 B/);
    expect(checks[0].detail).toMatch(/last prune .* by daemon: temp 1 \(10 B\)$/);
    expect(checks[1]).toMatchObject({
      status: 'warning',
      detail: `tools 2.0 KB of 1.0 KB (over the limit) in ${join(tools, '..')}`,
    });
  });
});
