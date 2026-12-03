import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import type { Command } from '../../../runtime/cli/command.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { tradeoffCommand } from '../../quality/tradeoff/index.ts';
import type { SourceLocator } from '../../quality/tradeoff/source.ts';
import { serveCommand } from './index.ts';
import { tradeoffScript } from './tradeoff-script.ts';

const cell = (text: string, cls?: string) => ({ text, cls });
const evaluate = (expression: string, values: object) =>
  runInNewContext(`${tradeoffScript}\n${expression}`, { cell, ...values }) as unknown;

describe('the aspects panel', () => {
  it('colours each score by its sign and names who paid', () => {
    const aspect = { aspect: 'security', weight: 'high', score: -2, trend: null };
    expect(evaluate('aspectCells(aspect)', { aspect })).toEqual([
      ...[cell('security'), cell('high'), cell('-2', 'c1'), cell('-')],
    ]);
    const payer = { gainer: 'maintainability', payer: 'security', gain: 3, cost: -2, opposite: 1 };
    expect(evaluate('payerText(payer)', { payer })).toBe(
      'maintainability +3 paid by security -2 (1 opposite moves)',
    );
  });

  it('charts the net with its high-water mark', () => {
    const points = [0, 2, 1].map((net, i) => ({ recordedAt: `t${i}`, net }));
    expect(evaluate('netSeries(t)', { t: { net: 1, points } })).toMatchObject({
      ...{ indicator: 'net', latest: 1, best: 2, drawdown: 1 },
    });
  });
});

describe('the quality:tradeoff endpoint', () => {
  it('serves the command envelope', async () => {
    const history = async () => [
      { commit: 'a', recordedAt: 't1', values: { 'actions/unpinned-action': 0 } },
      { commit: 'b', recordedAt: 't2', values: { 'actions/unpinned-action': 1 } },
    ];
    const locate: SourceLocator = async (ctx) => ({ repo: null, root: '/nonexistent', ctx });
    const commands = [serveCommand, tradeoffCommand({ history, locate })] as Command[];
    const io = fakeIo();
    const serving = run(['operate:serve', '--port', '0'], commands, io);
    await expect.poll(() => io.out[0]).toMatch(/^Serving /);
    const url = (io.out[0] ?? '').replace('Serving ', '');
    expect(await (await fetch(url)).text()).toContain('<tbody id="aspects">');
    const envelope = await (await fetch(`${url}/api/quality:tradeoff?window=5`)).json();
    expect(envelope).toMatchObject({
      schema: 'tolva.quality.tradeoff/v1',
      result: { window: 5, commits: 2, net: -0.33, aspects: [{ aspect: 'security' }], merges: [] },
    });
    process.emit('SIGTERM');
    expect(await serving).toBe(0);
  });
});
