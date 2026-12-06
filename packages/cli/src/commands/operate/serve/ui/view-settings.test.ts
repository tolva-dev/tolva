import { describe, expect, it } from 'vitest';
import type { Config } from '@tolva/runtime/config/config.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';
import { fakeSite } from '@tolva/runtime/forge/forge.fixtures.ts';
import { noLinks } from './forge-links.ts';
import { hostile, pullEvent, squashed } from './pull.fixtures.ts';
import type { Reader } from './read.ts';
import { settingsViews } from './view-settings.ts';
import { jobsBody } from './view-jobs.ts';
import { pullsBody } from './view-pulls.ts';
import { subjectRows } from './subject-rows.ts';

const owner = {
  serve: { token: 's'.repeat(40) },
  agents: { order: ['claude'], limits: { subscription: { weekly: 90 } } },
  notifications: { channels: [{ notifier: 'slack', url: 'https://hooks.example.com/T/B/x' }] },
};

const status = {
  daemon: null,
  budgets: [
    { scope: 'machine', spent: { calls: 2, costUsd: 0.5 }, limit: { calls: null, costUsd: 5 } },
  ],
};

async function reader(answers: Record<string, unknown>): Promise<Reader> {
  const home = await temporaryDirectory('tolva-settings-');
  const config = { owner, repo: undefined, issues: [] } as unknown as Config;
  return {
    ...{ cwd: home, env: { TOLVA_CONFIG: `${home}/config.yml` }, home, config },
    invoke: (argv) =>
      Promise.resolve({ code: 0, output: JSON.stringify(answers[argv[0] ?? ''] ?? {}), run: 'r' }),
  };
}

const render = async (path: string, ctx: Reader, repo?: string) => {
  const view = settingsViews.find((each) => each.path === path);
  if (!view) throw new Error(`no view at ${path}`);
  const query = new URLSearchParams();
  return view.render({
    ctx,
    query,
    repo,
    actions: false,
    fromHere: true,
    forge: Promise.resolve(noLinks),
  });
};

describe('the settings pages', () => {
  it('shows the owner config with its secrets masked', async () => {
    const page = await render('/settings', await reader({}));
    const shown = squashed(page.body.html);
    expect(shown).toContain('limits.subscription.weekly');
    expect(shown).not.toContain('ssssssss');
    expect(shown).not.toContain('/T/B/x');
  });

  it('shows the agents, the limits with the budgets spent, and the daemon', async () => {
    const ctx = await reader({ 'operate:status': { result: status } });
    expect(squashed((await render('/settings/agents', ctx)).body.html)).toContain('claude');
    const limits = squashed((await render('/settings/limits', ctx)).body.html);
    expect(limits).toContain('$0.50 of $5.00');
    const daemon = squashed((await render('/settings/daemon', ctx)).body.html);
    expect(daemon).toContain('No daemon has run on this machine');
  });

  it('asks for a repository before showing its settings', async () => {
    const page = await render('/settings/repository', await reader({}));
    expect(page.body.html).toContain('Choose a repository');
  });

  it('says when there is no clone of the repository', async () => {
    const page = await render('/settings/repository', await reader({}), 'o/r');
    expect(page.body.html).toContain('no clone of o/r on this machine');
  });
});

describe('the pull requests page', () => {
  it('counts and tables open pull requests apart from settled ones', () => {
    const run = pullEvent('command/run', { command: 'stage:land', code: 3, args: [] });
    const shown = squashed(pullsBody(subjectRows([run]), undefined).html);
    expect(shown).toContain('<dt>Open pull requests</dt><dd>1</dd>');
    expect(shown).toContain('href="/pull?repo=o%2Fr&amp;number=7"');
    expect(shown).toContain('No pull request has settled yet.');
  });

  it('links each pull request to the forge after its page here', () => {
    const run = pullEvent('command/run', { command: 'stage:land', code: 3, args: [] });
    const links = new Map([['o/r', fakeSite]]);
    const shown = squashed(pullsBody(subjectRows([run]), undefined, links).html);
    expect(shown).toContain('href="https://github.com/o/r/pull/7" target="_blank"');
  });
});

describe('the job analytics page', () => {
  it('totals the runs and tables them by command, with the rates', () => {
    const run = pullEvent('command/run', { command: hostile, code: 2, args: [], durationMs: 1500 });
    const rates = { ok: true as const, result: { since: '2026-11-01', rows: [] } };
    const shown = squashed(jobsBody({ ok: true, result: { events: [run] } }, rates).html);
    expect(shown).toContain('<dt>Errors</dt><dd>100%</dd>');
    expect(shown).toContain('1.5 s');
    expect(shown).toContain('&lt;script&gt;');
    expect(shown).toContain('No pull request outcome recorded in this window.');
  });
});
