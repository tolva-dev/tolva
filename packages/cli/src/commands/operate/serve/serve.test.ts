import { describe, expect, it } from 'vitest';
import type { Command } from '@tolva/runtime/cli/command.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { openRunLog } from '@tolva/runtime/history/run-log.ts';
import { commandRun, indicatorValue } from '@tolva/runtime/history/run-log.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { logCommand } from '../log/index.ts';
import { ratesCommand } from '../rates/index.ts';
import { indicatorsCommand } from '../indicators/index.ts';
import { featuresCommand } from '../features/index.ts';
import { openDecisionsCommand } from '../decisions/index.ts';
import { daemonStatusCommand } from '../status/index.ts';
import { serveCommand } from './index.ts';

function serveCommands(): Command[] {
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
  log.append(
    commandRun({
      at: '2026-11-22T00:00:00.000Z',
      repo: 'o/b',
      pull: 3,
      command: 'stage:land',
      code: 3,
      envelope: { result: { head: 'h3', step: { state: 'manual', reason: 'no land rule' } } },
    }),
  );
  log.append(
    indicatorValue({
      at: '2026-11-21T00:00:00.000Z',
      repo: 'o/b',
      commit: 'c1',
      indicator: 'unused/export',
      value: 3,
    }),
  );
  return [
    serveCommand,
    logCommand(() => ({ ...log, close: () => undefined })),
    ratesCommand(() => ({ ...log, close: () => undefined })),
    indicatorsCommand(
      () => ({ ...log, close: () => undefined }),
      async () => [],
    ),
    featuresCommand(),
    openDecisionsCommand(() => ({ ...log, close: () => undefined })),
    daemonStatusCommand({
      openLog: () => ({ ...log, close: () => undefined }),
      alive: () => false,
      now: () => new Date(),
    }),
  ] as Command[];
}

describe('operate:serve', () => {
  it('serves the page and the run log through the operate:log envelope until stopped', async () => {
    const commands = serveCommands();
    const io = fakeIo({}, { env: { TOLVA_DAEMON_STATUS: '/nonexistent/daemon.json' } });
    const serving = run(['operate:serve', '--port', '0'], commands, io);
    await expect.poll(() => io.out[0]).toMatch(/^Serving http:\/\/127\.0\.0\.1:\d+$/);
    const url = (io.out[0] ?? '').replace('Serving ', '');
    const home = await fetch(url);
    expect(home.headers.get('content-security-policy')).toContain("script-src 'self'");
    const html = await home.text();
    expect(html).toContain('<title>Repositories · tolva</title>');
    expect(html).toContain('href="/?repo=o%2Fb">o/b</a>');
    expect(html).not.toMatch(/<script\b(?![^>]*\bsrc="\/assets\/app\.js")/i);
    expect(html).not.toMatch(/https?:\/\/(?!127\.0\.0\.1|www\.w3\.org)/);
    const pull = await (await fetch(`${url}/pull?repo=o/b&number=2`)).text();
    expect(pull).toContain('<code>stage:review</code>');
    expect(pull).toContain('No verdict recorded for this pull request.');
    const indicatorsPage = await (await fetch(`${url}/indicators?repo=o/b&range=all`)).text();
    expect(indicatorsPage).toContain('<code>unused/export</code>');
    expect(indicatorsPage).toContain('class="chart"');
    const queue = await (await fetch(`${url}/queue`)).text();
    expect(queue).toContain('No daemon has run on this machine;');
    const logPage = await (await fetch(`${url}/log?kind=indicator/value`)).text();
    expect(logPage).toContain('unused/export = 3');
    const inbox = await (await fetch(`${url}/decisions?repo=o/b`)).text();
    expect(inbox).toContain('Nothing is waiting for you.');
    expect(inbox).toContain('No land rule lets tolva merge it (1)');
    expect(await (await fetch(`${url}/?repo=bad`)).text()).toContain('Not a repository: bad');
    expect((await fetch(`${url}/assets/app.js`)).headers.get('content-type')).toContain(
      'javascript',
    );
    expect((await fetch(`${url}/nowhere`)).status).toBe(404);
    expect((await fetch(`${url}/recordings/..%2F..%2Fetc%2Fpasswd`)).status).toBe(404);
    const embedded = { 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'image' };
    expect((await fetch(`${url}/graph?repo=o/b`, { headers: embedded })).status).toBe(403);
    const query = 'repo=o/b&kind=command/run&subject=pull/2';
    const envelope = await (await fetch(`${url}/api/operate:log?${query}`)).json();
    expect(envelope).toMatchObject({
      schema: 'tolva.operate.log/v1',
      result: { events: [{ payload: { command: 'stage:review' } }] },
    });
    expect((await fetch(`${url}/api/operate:log?pr=x`)).status).toBe(400);
    const rates = await (await fetch(`${url}/api/operate:rates?repo=o/b`)).json();
    expect(rates).toMatchObject({ schema: 'tolva.operate.rates/v1', result: { rows: [] } });
    const indicators = await (await fetch(`${url}/api/operate:indicators?repo=o/b`)).json();
    expect(indicators).toMatchObject({
      schema: 'tolva.operate.indicators/v1',
      result: { series: [{ repo: 'o/b', indicator: 'unused/export', latest: 3 }] },
    });
    const features = await (await fetch(`${url}/api/operate:features?repo=o/b`)).json();
    expect(features).toMatchObject({
      schema: 'tolva.operate.features/v1',
      result: { repo: 'o/b', ref: null, statuses: { goal: [] } },
    });
    const decisions = await (await fetch(`${url}/api/operate:decisions?repo=o/b`)).json();
    expect(decisions).toMatchObject({
      schema: 'tolva.operate.decisions/v1',
      result: { decisions: [] },
    });
    const status = await (await fetch(`${url}/api/operate:status`)).json();
    expect(status).toMatchObject({ schema: 'tolva.operate.status/v1', result: { daemon: null } });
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
