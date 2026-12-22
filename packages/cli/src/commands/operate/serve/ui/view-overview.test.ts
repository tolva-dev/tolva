import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Config } from '@tolva/runtime/config/config.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';
import { noLinks } from './forge-links.ts';
import { squashed } from './pull.fixtures.ts';
import type { Reader } from './read.ts';
import { overviewView } from './view-overview.ts';

const forge = Promise.resolve(noLinks);

const config: Config = { owner: undefined, repo: undefined, issues: [] };

const status = {
  purpose: { written: true, issues: [] },
  features: { goal: 1, invariant: 0 },
  quality: {
    commit: 'abcdef1234',
    recordedAt: '2026-12-01T10:00:00.000Z',
    aspects: [{ id: 'maintainability', weight: 'normal', indicators: [], score: 0.5 }],
  },
  hotspots: [{ rank: 1, path: 'src/a.ts', score: 12, complexity: 4, commits: 3 }],
};

const answers: Record<string, unknown> = {
  'operate:decisions': { result: { decisions: [] } },
  'operate:log': { result: { events: [] } },
  'repo:status': { result: status },
  'quality:tradeoff': { result: { commits: 0 } },
};

/** A home holding the daemon's clone of o/r, or none; `calls` logs each command and directory. */
async function reader(withClone: boolean, calls: string[] = []): Promise<Reader> {
  const home = await temporaryDirectory('tolva-overview-');
  const clone = join(home, '.cache/tolva/clones/o/r');
  if (withClone) await mkdir(join(clone, '.git'), { recursive: true });
  return {
    ...{ cwd: home, env: {}, home, config },
    invoke: (argv, cwd) => {
      calls.push(`${argv[0]}${cwd === clone ? ' in clone' : ''}`);
      return Promise.resolve({ code: 0, output: JSON.stringify(answers[argv[0] ?? '']), run: 'r' });
    },
  };
}

const render = async (ctx: Reader, repo?: string) =>
  overviewView.render({
    ctx,
    query: new URLSearchParams(),
    repo,
    actions: false,
    fromHere: true,
    forge,
  });

describe('the overview page', () => {
  it('shows one repository from its clone: status, trade-offs, and hotspots', async () => {
    const calls: string[] = [];
    const page = await render(await reader(true, calls), 'o/r');
    expect(page.title).toBe('o/r');
    const shown = squashed(page.body.html);
    expect(shown).toContain('abcdef1');
    expect(shown).toContain('No recorded history to score.');
    expect(shown).toContain('src/a.ts');
    expect(calls).toEqual(
      expect.arrayContaining(['repo:status in clone', 'quality:tradeoff in clone']),
    );
  });

  it('says there is no status without a clone of the repository', async () => {
    const page = await render(await reader(false), 'o/r');
    expect(squashed(page.body.html)).toContain('No status: no clone of o/r on this machine');
  });

  it('lists the repositories when none is chosen', async () => {
    const page = await render(await reader(false));
    expect(page.title).toBe('Repositories');
    expect(squashed(page.body.html)).toContain('names no repository yet');
  });
});
