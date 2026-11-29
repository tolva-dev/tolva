import { builtinModules } from '@tolva/modules';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../git.fixtures.ts';
import { fakeIo } from '../../io.fixtures.ts';
import { run } from '../../run.ts';
import { verifyCommand } from './index.ts';
import { originOf } from './origin.ts';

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

function forgeFor(head: string, checks = [{ name: 'ci', conclusion: 'success' as const }]) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      number: 5,
      url: 'u',
      title: 'T',
      body: '',
      author: 'someone',
      headSha: head,
      headRef: 'feature',
      baseRef: 'main',
      draft: false,
      labels: [],
      mergeable: true,
      mergeableState: 'clean',
    })),
    checks: vi.fn(async () => [
      ...checks,
      { name: 'tolva/verify', conclusion: 'failure' as const },
    ]),
  });
}

async function verify(root: string, forge: ReturnType<typeof fakeForge>, ...args: string[]) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(
    ['verify', ...args],
    [verifyCommand(builtinModules, async () => forge)] as never,
    io,
  );
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('stage:verify', () => {
  it('fails a change that adds a signal and weakens tests, and posts status and report', async () => {
    const { root, head } = await pullRequest({
      '.github/workflows/ci.yml': workflow('actions/checkout@v7'),
      'src/add.test.ts': 'it("adds", () => {\n  expect(add(1, 1)).toBe(2);\n});\n',
    });
    const forge = forgeFor(head);
    const { code, out } = await verify(root, forge, '5');
    expect(code).toBe(1);
    expect(out).toContain('## tolva verify: ❌ fail');
    expect(out).toContain('`.github/workflows/ci.yml:6` actions/checkout is pinned to "v7"');
    expect(out).toContain('`src/add.test.ts` 1 assertion(s) removed (`test-tampering`)');
    expect(forge.setStatus).toHaveBeenCalledWith(head, 'tolva/verify', 'failure', 'tolva: fail');
    const [, marker, body] = vi.mocked(forge.upsertComment).mock.calls[0] ?? [];
    expect(marker).toBe('<!-- tolva:verify -->');
    expect(body).toContain('| CI | pass |');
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
    expect(failing.out).toContain('- CI `ci` failed');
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

describe('originOf', () => {
  it.each([
    [{ author: 'dependabot[bot]', headRef: 'x' }, 'dependency'],
    [{ author: 'renovate[bot]', headRef: 'x' }, 'dependency'],
    [{ author: 'tolva', headRef: 'tolva/improve/abc' }, 'improve'],
    [{ author: 'tolva', headRef: 'tolva/build/abc' }, 'build'],
    [{ author: 'someone', headRef: 'feature' }, 'human'],
  ])('classifies %j as %s', (pull, origin) => {
    expect(originOf(pull)).toBe(origin);
  });
});

describe('stage:verify --review', () => {
  it('fails on confirmed review findings and lists them', async () => {
    const { root, head } = await pullRequest({
      'src/sum.ts': 'export const sum = (a, b) => a - b;\n',
    });
    const finding = {
      path: 'src/sum.ts',
      line: 1,
      severity: 'high',
      title: 'Subtracts',
      reasoning: 'uses -',
    };
    const reply = (message: string) => ({
      name: 'claude' as const,
      run: async () => ({ agent: 'claude' as const, ok: true, message }),
    });
    const agents = () => ({
      reviewer: reply(JSON.stringify({ findings: [finding] })),
      refuter: reply(JSON.stringify({ verdict: 'confirmed', reason: 'yes' })),
    });
    const io = fakeIo({}, { cwd: root });
    const command = verifyCommand(builtinModules, async () => forgeFor(head), agents);
    expect(await run(['verify', '5', '--review'], [command] as never, io)).toBe(1);
    expect(io.out[0]).toContain(
      '| Review | 1 confirmed, 0 refuted (claude) · 2 call(s), 0k tokens |',
    );
    expect(io.out[0]).toContain('- `src/sum.ts:1` **Subtracts** (high): uses -');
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
    expect(out).toContain('| Features | evidence removed for 1 invariant(s) |');
    expect(out).toContain('- `src/add.test.ts` lost 1 test(s) backing invariant feature `add`');
  });

  it("flags feature changes for the owner without failing a person's pull request", async () => {
    const { root, head } = await pullRequest({
      '.tolva/features/new.md': invariant.replace('id: add', 'id: new'),
    });
    const { code, out } = await verify(root, forgeFor(head), '5');
    expect(code).toBe(1);
    expect(out).toContain('| Features | 1 change(s) for the owner |');
    expect(out).toContain('- Feature `new`: added as invariant');
  });
});

describe('stage:verify review summary', () => {
  it('leads the report with the summary, risk, and riskiest places', async () => {
    const { root, head } = await pullRequest({
      'src/sum.ts': 'export const sum = (a, b) => a + b;\n',
    });
    const review = JSON.stringify({
      summary: 'Adds a sum helper.',
      risk: { level: 'high', riskiest: [{ path: 'src/sum.ts', why: 'core math' }] },
      findings: [],
    });
    const reviewer = {
      name: 'claude' as const,
      run: async () => ({ agent: 'claude' as const, ok: true, message: review }),
    };
    const io = fakeIo({}, { cwd: root });
    const command = verifyCommand(
      builtinModules,
      async () => forgeFor(head),
      () => ({ reviewer, refuter: reviewer }),
    );
    await run(['verify', '5', '--review'], [command] as never, io);
    expect(io.out[0]).toContain('Adds a sum helper.\nRisk: **high**');
    expect(io.out[0]).toContain('- `src/sum.ts` (risk): core math');
  });
});

describe('stage:verify review selection', () => {
  const never = () => {
    throw new Error('agents should not be picked');
  };

  it('skips the review for documentation-only changes', async () => {
    const { root, head } = await pullRequest({ 'docs/guide.md': 'hello\n' });
    const io = fakeIo({}, { cwd: root });
    await run(
      ['verify', '5', '--review'],
      [verifyCommand(builtinModules, async () => forgeFor(head), never)] as never,
      io,
    );
    expect(io.out[0]).toContain('| Review | skipped (documentation only) |');
  });

  it('skips the review once cheaper checks have failed', async () => {
    const { root, head } = await pullRequest({ 'src/a.ts': 'export const a = 1;\n' });
    const forge = forgeFor(head, [{ name: 'ci', conclusion: 'failure' as never }]);
    const io = fakeIo({}, { cwd: root });
    await run(
      ['verify', '5', '--review'],
      [verifyCommand(builtinModules, async () => forge, never)] as never,
      io,
    );
    expect(io.out[0]).toContain('| Review | skipped (CI already failed) |');
  });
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
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const io = fakeIo({}, { cwd: root });
    const running = run(
      ['verify', '5', '--wait', '60'],
      [verifyCommand(builtinModules, async () => forge)] as never,
      io,
    );
    await vi.waitFor(() => expect(forge.checks).toHaveBeenCalledTimes(1));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await running).toBe(0);
    vi.useRealTimers();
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
    forge.artifact = vi.fn(
      async () => new Map([['lcov.info', 'SF:src/sum.ts\nDA:1,1\nDA:2,0\nend_of_record\n']]),
    );
    const io = fakeIo(
      { [`${root}/.tolva/config.yml`]: 'verify:\n  patchCoverage: 80\n' },
      { cwd: root },
    );
    expect(
      await run(['verify', '5'], [verifyCommand(builtinModules, async () => forge)] as never, io),
    ).toBe(1);
    expect(io.out[0]).toContain('| Patch coverage | 50% of 2 added lines (threshold 80%) |');
    expect(io.out[0]).toContain('- `src/sum.ts` lines 2 are not covered');
  });

  it('says when there is no coverage artifact', async () => {
    const { root, head } = await pullRequest({ 'src/a.ts': 'export const a = 1;\n' });
    expect((await verify(root, forgeFor(head), '5')).out).toContain(
      '| Patch coverage | no coverage artifact |',
    );
  });

  it('reviews without the flag when the repository asks for it', async () => {
    const { root, head } = await pullRequest({ 'src/a.ts': 'export const a = 1;\n' });

    const reply = JSON.stringify({ findings: [] });
    const reviewer = {
      name: 'codex' as const,
      run: async () => ({ agent: 'codex' as const, ok: true, message: reply }),
    };
    const io = fakeIo(
      { [`${root}/.tolva/config.yml`]: 'verify:\n  review: always\n' },
      { cwd: root },
    );
    await run(
      ['verify', '5'],
      [
        verifyCommand(
          builtinModules,
          async () => forgeFor(head),
          () => ({ reviewer, refuter: reviewer }),
        ),
      ] as never,
      io,
    );
    expect(io.out[0]).toContain(
      '| Review | 0 confirmed, 0 refuted (codex) · 1 call(s), 0k tokens |',
    );
  });
});

describe('stage:verify --ci', () => {
  async function inCi(root: string, forge: ReturnType<typeof fakeForge>, extra: string[] = []) {
    const { mkdtemp, writeFile, readFile } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = await mkdtemp(join(tmpdir(), 'tolva-ci-'));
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
    expect(out).toContain('| CI | judged by the CI checks themselves |');
    expect(forge.checks).not.toHaveBeenCalled();
    expect(summary).toContain('## tolva verify: ✅ pass');
  });

  it('reads reports from a local artifact directory', async () => {
    const { root, head } = await pullRequest({
      'src/sum.ts': 'export const sum = (a, b) => {\n  return a + b;\n};\n',
    });
    const { writeFiles: write } = await import('../../git.fixtures.ts');
    await write(root, {
      'reports/tolva-coverage/lcov.info': 'SF:src/sum.ts\nDA:1,1\nDA:2,1\nend_of_record\n',
    });
    const { out } = await inCi(root, forgeFor(head), ['--artifacts', 'reports']);
    expect(out).toContain('| Patch coverage | 100% of 2 added lines |');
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
