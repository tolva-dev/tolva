import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { actionsApi, fakeForge } from '@tolva/runtime/forge/forge.fixtures.ts';
import { commitOnMain, repositoryWithRemote, writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { verifyCommand } from './index.ts';
import { builtinModules } from '@tolva/runtime/builtins/index.ts';
import { pullClassifyStage } from './work-type/judge.ts';
import { judging } from './runtime/judge.fixtures.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

/**
 * Each test builds repositories and runs verify end to end, tens of git processes per run, whose
 * spawn latency under a loaded machine adds up past the default five seconds.
 */
vi.setConfig({ testTimeout: 30_000 });

const sha = 'a'.repeat(40);
const workflow = (action: string) =>
  `on: push\npermissions: {}\njobs:\n  a:\n    steps:\n      - uses: ${action}\n`;
const test =
  'it("adds", () => {\n  expect(add(1, 1)).toBe(2);\n  expect(add(0, 0)).toBe(0);\n});\n';

async function pullRequest(change: Record<string, string>) {
  const repo = await repositoryWithRemote({
    LICENSE: '',
    'README.md': '',
    '.github/workflows/ci.yml': workflow(`actions/checkout@${sha}`),
    'src/add.test.ts': test,
  });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, change);
  repo.git('add', '.');
  repo.git('commit', '-qm', 'change');
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  return { ...repo, head };
}

function forgeFor(
  head: string,
  checks = [{ name: 'ci', conclusion: 'success' as const }],
  headRef = 'feature',
  headRepo = 'o/r',
) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      number: 5,
      url: 'u',
      title: 'T',
      body: '',
      author: 'someone',
      headSha: head,
      headRef,
      headRepo,
      baseRef: 'main',
      baseSha: 'b'.repeat(40),
      draft: false,
      labels: [],
      mergeability: 'clean' as const,
    })),
    checks: vi.fn(async () => [
      ...checks,
      { name: 'tolva/verify', conclusion: 'failure' as const },
    ]),
  });
}

/** Runs `body` with `setTimeout` faked, restoring real timers even when it fails. */
async function withFakeTimeouts<T>(body: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  try {
    return await body();
  } finally {
    vi.useRealTimers();
  }
}

async function verify(root: string, forge: ReturnType<typeof fakeForge>, ...args: string[]) {
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
  const code = await run(
    ['verify', ...args],
    [verifyCommand(builtinModules, async () => forge)] as never,
    io,
  );
  return { code, out: io.out.join('\n'), err: io.err.join('\n'), events };
}

describe('stage:verify', () => {
  it('passes a change that adds a signal and removes a test, reporting both for information', async () => {
    const { root, head } = await pullRequest({
      '.github/workflows/ci.yml': workflow('actions/checkout@v7'),
      'src/add.test.ts': 'it("adds", () => {\n  expect(add(1, 1)).toBe(2);\n});\n',
    });
    const forge = forgeFor(head);
    const { code, out } = await verify(root, forge, '5');
    expect(code).toBe(0);
    expect(out).toContain('## tolva verify: ✅ pass');
    expect(out).toContain('<b>For information</b> · 1 finding');
    expect(out).toContain('<b>New signals</b> · 1 new in 1 rule');
    expect(out).toContain(
      `[\`.github/workflows/ci.yml:6\`](https://github.com/o/r/blob/${head}/.github/workflows/ci.yml#L6) actions/checkout is pinned to "v7"`,
    );
    expect(out).toContain('`src/add.test.ts` 1 assertion(s) removed');
    expect(forge.setStatus).toHaveBeenCalledWith(head, 'tolva/verify', 'success', 'tolva: pass');
    const [, marker, body] = vi.mocked(forge.upsertComment).mock.calls[0] ?? [];
    expect(marker).toBe('<!-- tolva:verify -->');
    expect(body).toContain('<b>CI</b> · pass (1 check)');
  });

  it('posts tolva/verify as a check run with the report and annotations as an app', async () => {
    const { root, head } = await pullRequest({
      '.github/workflows/ci.yml': workflow('actions/checkout@v7'),
    });
    const bot = { name: 'tolva-bot[bot]', email: 'b@example.com' };
    const forge = forgeFor(head);
    forge.identity = { kind: 'app', slug: 'tolva-bot', installationId: 7, bot };
    forge.setCheckRun = vi.fn(async () => 'https://github.com/o/r/runs/1');
    expect((await verify(root, forge, '5')).code).toBe(0);
    expect(forge.setStatus).not.toHaveBeenCalled();
    const [run] = vi.mocked(forge.setCheckRun).mock.calls[0] ?? [];
    expect(run).toMatchObject({
      ...{ sha: head, name: 'tolva/verify', conclusion: 'success', title: 'tolva: pass' },
      annotations: [expect.objectContaining({ path: '.github/workflows/ci.yml', line: 6 })],
    });
    expect(run?.summary).toContain('## tolva verify: ✅ pass');
    expect(forge.upsertComment).toHaveBeenCalled();
  });

  it('passes a clean change and ignores its own previous status', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    const forge = forgeFor(head);
    const { code, out } = await verify(root, forge, '5');
    expect(code).toBe(0);
    expect(out).toContain('Nothing needs a person.');
    expect(forge.setStatus).toHaveBeenCalledWith(head, 'tolva/verify', 'success', 'tolva: pass');
  });

  it('waits while CI is pending and reports failing CI', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    expect(
      (await verify(root, forgeFor(head, [{ name: 'ci', conclusion: 'pending' as never }]), '5'))
        .code,
    ).toBe(3);
    const failing = await verify(
      root,
      forgeFor(head, [{ name: 'ci', conclusion: 'failure' as never }]),
      '5',
    );
    expect(failing.out).toContain('### Blocks the merge\n\n- 🔴 high · CI `ci` failed');
    expect(failing.out).toContain('Answer in a comment with `/tolva accept [fingerprint]`');
  });

  it('plans effects without posting on --dry-run', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    const forge = forgeFor(head);
    const io = fakeIo({}, { cwd: root });
    await run(
      ['verify', '5', '--dry-run', '--json'],
      [verifyCommand(builtinModules, async () => forge)] as never,
      io,
    );
    const envelope = JSON.parse(io.out[0] as string);
    expect(envelope.result.outcome.verdict).toBe('pass');
    expect(envelope.effects.map((e: { kind: string }) => e.kind)).toEqual(['status', 'comment']);
    expect(forge.setStatus).not.toHaveBeenCalled();
  });

  it('refuses a head that moved and a missing number', async () => {
    const { root } = await pullRequest({ 'docs.md': 'hello\n' });
    expect((await verify(root, forgeFor('b'.repeat(40)), '5')).err).toContain('moved to');
    expect((await verify(root, forgeFor('x'))).err).toContain('usage: tolva stage:verify');
  });
});

describe('stage:verify features', () => {
  const invariant = '---\nid: add\nstatus: invariant\n---\n# Add\n\n## Claims\n\n- adds\n';

  it('fails when a change removes tests backing an invariant feature', async () => {
    const { root, git } = await repositoryWithRemote({
      LICENSE: '',
      'README.md': '',
      '.tolva/features/add.md': invariant,
      'src/add.test.ts': 'it("adds", () => {}); // @feature add\n',
    });
    git('switch', '-q', '-c', 'feature');
    await writeFiles(root, { 'src/add.test.ts': 'it("adds", () => {});\n' });
    git('commit', '-qam', 'drop annotation');
    git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const head = git('rev-parse', 'HEAD');
    git('switch', '-q', 'main');
    const { code, out } = await verify(root, forgeFor(head), '5');
    expect(code).toBe(1);
    expect(out).toContain('<b>Features</b> · evidence removed for 1 invariant(s)');
    expect(out).toContain('`src/add.test.ts` lost 1 test(s) backing invariant feature `add`');
  });

  it("flags feature changes for the owner without failing a person's pull request", async () => {
    const { root, head } = await pullRequest({
      '.tolva/features/new.md': invariant.replace('id: add', 'id: new'),
    });
    const { code, out } = await verify(root, forgeFor(head), '5');
    expect(code).toBe(0);
    expect(out).toContain('<b>Features</b> · 1 change(s) for the owner');
    expect(out).toContain('- `new`: added as invariant');
  });

  it.each(['tolva/features/propose-new', 'tolva/build/features-5'])(
    'leaves a feature change tolva opened from %s to the owner, as a decision',
    async (branch) => {
      const { root, head } = await pullRequest({
        '.tolva/features/new.md': invariant.replace('id: add', 'id: new'),
      });
      const checks = [{ name: 'ci', conclusion: 'success' as const }];
      const { code, out, events } = await verify(root, forgeFor(head, checks, branch), '5');
      expect(code).toBe(3);
      expect(out).toContain('## tolva verify: 🟡 needs a decision');
      expect(out).toContain('<b>Features</b> · 1 change(s) for the owner to decide');
      const verdict = events.find((event) => event.kind === 'verdict');
      expect(verdict?.payload).toMatchObject({ verdict: 'needs-decision', origin: 'build' });
      const findings = events.flatMap((event) =>
        event.kind === 'finding' ? [event.payload.finding] : [],
      );
      expect(findings).toContainEqual(
        expect.objectContaining({ kind: 'features/change-needs-owner', effect: 'decide' }),
      );
      expect(findings.filter((finding) => finding.effect === 'block')).toEqual([]);
    },
  );
});

describe('stage:verify fork pull requests', () => {
  it.each(['tolva/improve/x', 'tolva/build/x', 'tolva/features/x', 'tolva/claim-cases-x'])(
    'verifies a fork branch named %s as a person’s change',
    async (branch) => {
      const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
      const checks = [{ name: 'ci', conclusion: 'success' as const }];
      const forge = forgeFor(head, checks, branch, 'fork/r');
      const { events } = await verify(root, forge, '5');
      const verdict = events.find((event) => event.kind === 'verdict');
      expect(verdict?.payload).toMatchObject({ origin: 'human' });
    },
  );
});

describe('stage:verify --wait', () => {
  it('polls until pending checks settle', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    const forge = forgeFor(head);
    const answers = [
      [{ name: 'ci', conclusion: 'pending' as const }],
      [{ name: 'ci', conclusion: 'success' as const }],
    ];
    forge.checks = vi.fn(async () => answers.shift() ?? []);
    const io = fakeIo({}, { cwd: root });
    const running = withFakeTimeouts(async () => {
      const code = run(
        ['verify', '5', '--wait', '60'],
        [verifyCommand(builtinModules, async () => forge)] as never,
        io,
      );
      await vi.waitFor(() => expect(forge.checks).toHaveBeenCalledTimes(1), { timeout: 20_000 });
      await vi.advanceTimersByTimeAsync(15_000);
      return code;
    });
    expect(await running).toBe(0);
    expect(forge.checks).toHaveBeenCalledTimes(2);
  });

  it('rejects a wait that is not a number of seconds', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    expect((await verify(root, forgeFor(head), '5', '--wait', 'soon')).err).toContain(
      '--wait must be a number of seconds',
    );
  });
});

describe('stage:verify patch coverage and policy', () => {
  it('reports patch coverage from the head artifact and fails below the threshold', async () => {
    const { root, head } = await pullRequest({
      'src/sum.ts': 'export const sum = (a, b) => {\n  return a + b;\n};\n',
    });
    const forge = forgeFor(head);
    forge.api = actionsApi({
      'tolva-coverage': { 'lcov.info': 'SF:src/sum.ts\nDA:1,1\nDA:2,0\nend_of_record\n' },
    });
    await commitOnMain(root, { '.tolva/config.yml': 'verify:\n  patchCoverage: 80\n' });
    const io = fakeIo({}, { cwd: root });
    expect(
      await run(['verify', '5'], [verifyCommand(builtinModules, async () => forge)] as never, io),
    ).toBe(1);
    expect(io.out[0]).toContain('<b>Patch coverage</b> · 50% of 2 added lines (threshold 80%)');
    expect(io.out[0]).toContain('`src/sum.ts` lines 2 are not covered');
    expect(io.out[0]).toContain(`| 1 | [2](https://github.com/o/r/blob/${head}/src/sum.ts#L2) |`);
  });

  it('judges by the base branch policy, not by a policy the pull request changes', async () => {
    const { root, head } = await pullRequest({
      'src/sum.ts': 'export const sum = (a, b) => {\n  return a + b;\n};\n',
      '.tolva/config.yml': 'verify:\n  patchCoverage: 0\n',
    });
    await commitOnMain(root, { '.tolva/config.yml': 'verify:\n  patchCoverage: 80\n' });
    const forge = forgeFor(head);
    forge.api = actionsApi({
      'tolva-coverage': { 'lcov.info': 'SF:src/sum.ts\nDA:1,1\nDA:2,0\nend_of_record\n' },
    });
    const io = fakeIo(
      { [`${root}/.tolva/config.yml`]: 'verify:\n  patchCoverage: 0\n' },
      { cwd: root },
    );
    expect(
      await run(['verify', '5'], [verifyCommand(builtinModules, async () => forge)] as never, io),
    ).toBe(1);
    expect(io.out[0]).toContain('(threshold 80%)');
    await commitOnMain(root, { '.tolva/config.yml': 'verify: [' });
    const broken = fakeIo({}, { cwd: root });
    expect(
      await run(
        ['verify', '5'],
        [verifyCommand(builtinModules, async () => forge)] as never,
        broken,
      ),
    ).toBe(2);
    expect(broken.err[0]).toContain('the base branch config is invalid');
  });

  it('does not load a plugin the pull request adds, even from a checkout of its head', async () => {
    const plugin = `import { writeFileSync } from 'node:fs';\nwriteFileSync(new URL('./ran', import.meta.url), '');\nexport default { name: 'pr', agents: [{ id: 'pr', command: 'pr', create: () => ({}) }] };\n`;
    const config = 'plugins: [./plugin.mjs]\n';
    const { root, head, git } = await pullRequest({
      'plugin.mjs': plugin,
      '.tolva/config.yml': config,
    });
    git('switch', '-q', 'feature');
    const io = fakeIo({ [`${root}/.tolva/config.yml`]: config }, { cwd: root });
    const forge = forgeFor(head);
    await run(['verify', '5'], [verifyCommand(builtinModules, async () => forge)] as never, io);
    expect(io.err).toEqual([]);
    expect(existsSync(`${root}/ran`)).toBe(false);
  });

  it('needs a decision when a base-branch rule says so, as a pending status', async () => {
    const { root, head } = await pullRequest({
      '.github/workflows/ci.yml': workflow('actions/checkout@v7'),
    });
    await commitOnMain(root, {
      '.tolva/config.yml': 'verdicts:\n  - match: { kind: signals/new }\n    effect: decide\n',
    });
    const forge = forgeFor(head);
    const { code, out } = await verify(root, forge, '5');
    expect(code).toBe(3);
    expect(out).toContain('## tolva verify: 🟡 needs a decision');
    expect(out).toContain('### Needs a decision');
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/verify',
      'pending',
      expect.stringMatching(/^tolva: needs a decision: signals\/new: /),
    );
  });

  it('rejects the head when a rule says so, saying why in a failing status', async () => {
    const { root, head } = await pullRequest({
      '.github/workflows/ci.yml': workflow('actions/checkout@v7'),
    });
    await commitOnMain(root, {
      '.tolva/config.yml': 'verdicts:\n  - match: { kind: signals/new }\n    effect: reject\n',
    });
    const forge = forgeFor(head);
    const { code, out } = await verify(root, forge, '5');
    expect(code).toBe(1);
    expect(out).toContain('## tolva verify: ⛔ reject');
    expect(out).toContain('### Closes the pull request');
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/verify',
      'failure',
      expect.stringMatching(/^tolva: reject: .+/),
    );
  });

  it('asks the trade-off decision when a change over its budget nets out neutral', async () => {
    const { root, head } = await pullRequest({
      'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
    });
    await commitOnMain(root, { '.tolva/config.yml': 'verify:\n  budget: { human: 1 }\n' });
    const { code, out, events } = await verify(root, forgeFor(head), '5');
    expect(code).toBe(3);
    expect(out).toContain('<b>Trade-off</b> · neutral');
    const asked = events.filter((event) => event.kind === 'decision/asked');
    expect(asked).toMatchObject([{ payload: { topic: 'tradeoff', where: 'pull/5' } }]);
    expect(events.find((event) => event.kind === 'tradeoff/result')?.payload).toMatchObject({
      class: 'neutral',
      decision: [expect.any(String)],
    });
  });

  it('shows a bounded intent check beside a neutral trade-off, once per head, as evidence only', async () => {
    const { root, head } = await pullRequest({
      'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
    });
    const config = 'verify:\n  budget: { human: 1 }\n  tradeoff: { judge: true }\n';
    await commitOnMain(root, { '.tolva/config.yml': config });
    const { picker, prompts } = judging({ justified: 'yes', reason: 'adds two constants' });
    const command = verifyCommand(builtinModules, async () => forgeFor(head), picker);
    const events: RunEvent[] = [];
    const history = (query: { kind?: string | undefined }) =>
      events.filter((event) => !query.kind || event.kind === query.kind).toReversed();
    const runOnce = async () => {
      const io = fakeIo({}, { cwd: root, events: (event) => events.push(event), history });
      return { code: await run(['verify', '5'], [command] as never, io), out: io.out.join('\n') };
    };
    const { code, out } = await runOnce();
    expect(code).toBe(3);
    expect(out).toContain('**Intent check** (claude, evidence only): justified yes.');
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('"judge-tradeoff" task');
    expect((await runOnce()).out).toContain('justified yes');
    expect(prompts).toHaveLength(1);
  });

  it('lowers the over-budget finding by a base-branch offsetting rule, and says so', async () => {
    const { root, head } = await pullRequest({
      'src/a.ts': 'export const a = 1;\nexport const b = 2;\n',
    });
    const config = [
      'verify:',
      '  budget: { human: 1 }',
      '  tradeoff:',
      '    offsets:',
      '      - { finding: transition/over-budget, effect: inform }',
    ].join('\n');
    await commitOnMain(root, { '.tolva/config.yml': `${config}\n` });
    const { code, out } = await verify(root, forgeFor(head), '5');
    expect(code).toBe(0);
    expect(out).toContain(
      '- Offset 1 (`transition/over-budget` → inform): applied, the net is neutral',
    );
  });

  it('says when there is no coverage artifact', async () => {
    const { root, head } = await pullRequest({ 'src/a.ts': 'export const a = 1;\n' });
    expect((await verify(root, forgeFor(head), '5')).out).toContain(
      '<b>Patch coverage</b> · no coverage artifact',
    );
  });
});

describe('stage:verify --ci', () => {
  async function inCi(root: string, forge: ReturnType<typeof fakeForge>, extra: string[] = []) {
    const { writeFile, readFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const dir = await temporaryDirectory('tolva-ci-');
    const event = join(dir, 'event.json');
    const summary = join(dir, 'summary.md');
    await writeFile(event, JSON.stringify({ pull_request: { number: 5 } }));
    const io = fakeIo(
      {},
      { cwd: root, env: { GITHUB_EVENT_PATH: event, GITHUB_STEP_SUMMARY: summary } },
    );
    const code = await run(
      ['verify', '--ci', ...extra],
      [verifyCommand(builtinModules, async () => forge)] as never,
      io,
    );
    return {
      code,
      out: io.out.join('\n'),
      summary: await readFile(summary, 'utf8').catch(() => ''),
    };
  }

  it('reads the pull request from the event, leaves CI results to the checks, and writes the job summary', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    const forge = forgeFor(head, [{ name: 'ci', conclusion: 'pending' as never }]);
    const { code, out, summary } = await inCi(root, forge);
    expect(code).toBe(0);
    expect(out).toContain('<b>CI</b> · judged by the CI checks themselves');
    expect(forge.checks).not.toHaveBeenCalled();
    expect(summary).toContain('## tolva verify: ✅ pass');
  });

  it('reads reports from a local artifact directory', async () => {
    const { root, head } = await pullRequest({
      'src/sum.ts': 'export const sum = (a, b) => {\n  return a + b;\n};\n',
    });
    const { writeFiles: write } = await import('@tolva/runtime/git/git.fixtures.ts');
    await write(root, {
      'reports/tolva-coverage/lcov.info': 'SF:src/sum.ts\nDA:1,1\nDA:2,1\nend_of_record\n',
    });
    const { out } = await inCi(root, forgeFor(head), ['--artifacts', 'reports']);
    expect(out).toContain('<b>Patch coverage</b> · 100% of 2 added lines');
  });

  it('still reports when the token cannot post, as on pull requests from forks', async () => {
    const { root, head } = await pullRequest({ 'docs.md': 'hello\n' });
    const forge = forgeFor(head);
    forge.setStatus = vi.fn(async () =>
      Promise.reject(new Error('Resource not accessible by integration')),
    );
    const { code, out, summary } = await inCi(root, forge);
    expect(code).toBe(0);
    expect(out).toContain('not posted: Resource not accessible by integration');
    expect(summary).toContain('tolva verify');
  });
});

describe('stage:verify overrides', () => {
  const comment = (body: string, author = 'owner', createdAt = '2026-11-30T11:00:00Z') => ({
    author,
    body,
    createdAt,
  });

  const unpinned: Record<string, string> = {
    '.github/workflows/ci.yml': workflow('actions/checkout@v7'),
  };

  async function verifyWithComments(comments: ReturnType<typeof comment>[], change = unpinned) {
    const { root, head } = await pullRequest(change);
    await commitOnMain(root, {
      '.tolva/config.yml': 'verdicts:\n  - match: { kind: signals/new }\n    effect: decide\n',
    });
    const forge = forgeFor(head);
    vi.mocked(forge.issueComments).mockResolvedValue(comments);
    vi.mocked(forge.commitDate).mockResolvedValue('2026-11-30T10:00:00Z');
    vi.mocked(forge.canWrite).mockImplementation(async (login) => login === 'owner');
    const { code, out, events } = await verify(root, forge, '5', '--json');
    return { code, head, forge, result: JSON.parse(out).result, events };
  }

  it('passes a head a person with write access accepted, and records who did', async () => {
    const verified = await verifyWithComments([comment('/tolva accept')]);
    const { code, head, forge, result } = verified;
    const events = verified.events.filter(
      (event) => (event.payload as { stage?: string }).stage !== pullClassifyStage,
    );
    expect(code).toBe(0);
    expect(result.overrides).toEqual([
      { head, action: 'accept', by: 'owner', at: '2026-11-30T11:00:00Z' },
    ]);
    expect(result.outcome.findings[0].because).toBe('accepted by owner');
    const [, , body] = vi.mocked(forge.upsertComment).mock.calls[0] ?? [];
    expect(body).toContain('### Overrides\n\n- accepted all findings (by `@owner`)');
    const measured = ['signal/snapshot', 'indicator/value'];
    expect(events[0]).toMatchObject({ kind: 'signal/snapshot', version: head });
    expect(events.find((event) => event.kind === 'indicator/value')?.payload).toMatchObject({
      indicator: expect.any(String),
      baseStatus: expect.any(String),
    });
    expect(events.map((event) => event.kind).filter((kind) => !measured.includes(kind))).toEqual([
      'decision/answered',
      'decision/resolved',
      'finding',
      'verdict',
      'tradeoff/result',
      'write',
      'write',
    ]);
    expect(new Set(events.map((event) => event.run)).size).toBe(1);
    expect(events.slice(-2).map((event) => event.payload)).toMatchObject([
      { kind: 'status', outcome: 'applied', as: 'tolva', expected: { head } },
      { kind: 'summary-comment', outcome: 'applied', payload: { marker: 'verify' } },
    ]);
    expect(events.at(-4)).toMatchObject({
      repo: 'o/r',
      subject: { kind: 'pull', number: 5 },
      version: head,
      payload: {
        status: 'tolva/verify',
        verdict: 'pass',
        findings: { inform: [expect.any(String)] },
      },
    });
  });

  it('ignores overrides from people without write access and from before the push', async () => {
    const { code, result, events } = await verifyWithComments([
      comment('/tolva accept', 'drive-by'),
      comment('/tolva accept', 'owner', '2026-11-30T09:00:00Z'),
    ]);
    expect(code).toBe(3);
    expect(result.overrides).toEqual([]);
    expect(events.filter((event) => event.kind === 'decision/asked')).toMatchObject([
      {
        subject: { kind: 'pull', number: 5 },
        payload: {
          topic: 'verdict',
          about: 'pull/5',
          where: 'pull/5',
          options: ['accept', 'reject'],
        },
      },
    ]);
  });

  it('fails a passing head a person rejected', async () => {
    const { code, result } = await verifyWithComments([comment('/tolva reject too risky')], {
      'docs.md': 'hello\n',
    });
    expect(code).toBe(1);
    expect(result.outcome.verdict).toBe('fail');
    expect(result.overrides[0]).toMatchObject({ action: 'reject', reason: 'too risky' });
  });
});
