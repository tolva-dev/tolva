import { describe, expect, it } from 'vitest';
import type { Command } from '../../../runtime/cli/command.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { commandRun } from '../../../runtime/history/run-log.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { logCommand } from '../log/index.ts';
import { ratesCommand } from '../rates/index.ts';
import { serveCommand } from './index.ts';

describe('operate:serve', () => {
  it('serves the page and the run log through the operate:log envelope until stopped', async () => {
    const log = openRunLog(':memory:');
    log.append(
      commandRun({
        at: '2026-11-21T00:00:00.000Z',
        repo: 'o/b',
        pull: 2,
        command: 'stage:review',
        code: 1,
      }),
    );
    const commands = [
      serveCommand,
      logCommand(() => ({ ...log, close: () => undefined })),
      ratesCommand(() => ({ ...log, close: () => undefined })),
    ] as Command[];
    const io = fakeIo();
    const serving = run(['operate:serve', '--port', '0'], commands, io);
    await expect.poll(() => io.out[0]).toMatch(/^Serving http:\/\/127\.0\.0\.1:\d+$/);
    const url = (io.out[0] ?? '').replace('Serving ', '');
    expect(await (await fetch(url)).text()).toContain('<title>tolva</title>');
    const query = 'repo=o/b&kind=command/run&subject=pull/2';
    const envelope = await (await fetch(`${url}/api/operate:log?${query}`)).json();
    expect(envelope).toMatchObject({
      schema: 'tolva.operate.log/v1',
      result: { events: [{ payload: { command: 'stage:review' } }] },
    });
    expect((await fetch(`${url}/api/operate:log?pr=x`)).status).toBe(400);
    const rates = await (await fetch(`${url}/api/operate:rates?repo=o/b`)).json();
    expect(rates).toMatchObject({ schema: 'tolva.operate.rates/v1', result: { rows: [] } });
    expect((await fetch(`${url}/api/repo:init`)).status).toBe(404);
    expect((await fetch(`${url}/api/constructor`)).status).toBe(404);
    expect((await fetch(url, { method: 'POST' })).status).toBe(405);
    process.emit('SIGTERM');
    expect(await serving).toBe(0);
    expect(io.out.at(-1)).toBe(`Stopped serving ${url}`);
  });

  it('rejects a bad port', async () => {
    const io = fakeIo();
    expect(await run(['operate:serve', '--port', 'x'], [serveCommand as Command], io)).toBe(2);
  });
});
