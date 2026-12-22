import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Config } from '@tolva/runtime/config/config.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';
import { noLinks } from './forge-links.ts';
import { squashed } from './pull.fixtures.ts';
import type { Reader } from './read.ts';
import type { PageRequest } from './view.ts';
import { graphView } from './view-graph.ts';

const forge = Promise.resolve(noLinks);

const report = {
  modules: [],
  aspects: [
    {
      indicators: [
        {
          ...{ id: 'graph/cycles', summary: 'Import cycles', value: 1, unit: '', status: 'warn' },
          signals: [
            { rule: 'architecture/dependency-cycle', value: { members: ['a.ts', 'b.ts'] } },
          ],
        },
      ],
    },
  ],
};

type Answers = Record<string, unknown>;

const config: Config = { owner: undefined, repo: undefined, issues: [] };

/** A reader whose commands answer from `answers`, keyed by command name; `calls` logs each argv. */
function reader(home: string, answers: Answers, calls: string[][] = []): Reader {
  return {
    ...{ cwd: home, env: {}, home, config },
    invoke: (argv) => {
      calls.push(argv);
      const answer = answers[argv[0] ?? ''];
      const output = answer === undefined ? 'tolva: unknown command' : JSON.stringify(answer);
      return Promise.resolve({ code: 0, output, run: 'r' });
    },
  };
}

function request(ctx: Reader, query: string, fromHere = true): PageRequest {
  const params = new URLSearchParams(query);
  return {
    ctx,
    query: params,
    repo: params.get('repo') ?? undefined,
    actions: false,
    fromHere,
    forge,
  };
}

async function home(withClone: boolean): Promise<string> {
  const dir = await temporaryDirectory('tolva-graph-');
  if (withClone) await mkdir(join(dir, '.cache/tolva/clones/o/r/.git'), { recursive: true });
  return dir;
}

/** Indicator history holding only a series that is not the graph's. */
const history = { 'operate:indicators': { result: { series: [{ indicator: 'coverage/lines' }] } } };

describe('the graph page', () => {
  it('asks for a repository before reading anything', async () => {
    const calls: string[][] = [];
    const page = await graphView.render(request(reader(await home(false), {}, calls), ''));
    expect(page.body.html).toContain('Choose a repository to see its import graph.');
    expect(calls).toEqual([]);
  });

  it('offers to measure without running the checks', async () => {
    const calls: string[][] = [];
    const page = await graphView.render(
      request(reader(await home(true), history, calls), 'repo=o/r'),
    );
    expect(page.title).toBe('Dependency graph');
    expect(page.body.html).toContain('Measure the graph now');
    expect(page.body.html).toContain('No indicator values recorded in this range.');
    expect(calls.map((argv) => argv[0])).toEqual(['operate:indicators']);
  });

  it('measures the cycles in the clone on request', async () => {
    const answers = { ...history, 'quality:check': { result: report } };
    const page = await graphView.render(
      request(reader(await home(true), answers), 'repo=o/r&measure=1'),
    );
    const shown = squashed(page.body.html);
    expect(shown).toContain('Measured now');
    expect(shown).toContain('<code>graph/cycles</code>');
    expect(shown).not.toContain('Measure the graph now');
  });

  it('says why the graph could not be measured', async () => {
    const page = await graphView.render(
      request(reader(await home(false), history), 'repo=o/r&measure=1'),
    );
    expect(page.body.html).toContain(
      'Could not measure the graph: no clone of o/r on this machine',
    );
  });

  it('does not measure for a request from another site', async () => {
    const page = await graphView.render(
      request(reader(await home(true), history), 'repo=o/r&measure=1', false),
    );
    expect(page.body.html).toContain('Measure the graph now');
  });
});
