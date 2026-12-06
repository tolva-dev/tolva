import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { commands } from '../../../registry.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { statusCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

const purpose = `# Purpose

A trading CLI.

## Users and use

Traders.

## Qualities

- security: critical
- performance: low

## Non-goals

A GUI.
`;

async function inRepo(files: Record<string, string>) {
  const root = await temporaryDirectory('tolva-purpose-');
  await writeFiles(root, files);
  return root;
}

async function output(argv: string[], root: string, list = commands) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(argv, list, io);
  return { code, out: io.out.join('\n') };
}

describe('purpose:show', () => {
  it('shows the summary and resolved tolerances', async () => {
    const { out } = await output(['purpose:show'], await inRepo({ '.tolva/purpose.md': purpose }));
    expect(out).toContain('A trading CLI.');
    expect(out).toMatch(/security\s+critical\s+count tolerance 0/);
    expect(out).toMatch(/performance-efficiency\s+low\s+count tolerance ∞/);
  });

  it('explains the defaults when there is no purpose, and lists issues', async () => {
    expect((await output(['purpose:show'], await inRepo({}))).out).toContain(
      'every quality uses normal',
    );
    const broken = await inRepo({ '.tolva/purpose.md': '# Purpose\n' });
    expect((await output(['purpose:show'], broken)).out).toContain(
      'Issues:\n  missing section "Users and use"',
    );
  });
});

describe('repo:status', () => {
  const history = async () => [
    { commit: 'aaaaaaaaaa', recordedAt: 't1', values: { 'actions/unpinned-action': 0 } },
    { commit: 'bbbbbbbbbb', recordedAt: 't2', values: { 'actions/unpinned-action': 1 } },
    { commit: 'cccccccccc', recordedAt: 't3', values: { 'actions/unpinned-action': 2 } },
  ];

  it('evaluates history with the purpose weights', async () => {
    const root = await inRepo({ '.tolva/purpose.md': purpose });
    const { out } = await output(['status'], root, [
      statusCommand(builtinModules, history),
    ] as never);
    expect(out).toContain('Purpose: written');
    expect(out).toContain('Features: none yet');
    expect(out).toContain('Quality at ccccccc (t3):');
    expect(out).toMatch(
      /actions\/unpinned-action\s+2 signals {2}drawdown 2\/0 trend worse {2}breach/,
    );
    expect(out).toContain('Aspects over the last 3 recorded commits: net -6 worse');
    expect(out).toMatch(/security \(critical\)\s+-6 {2}worse/);
  });

  it('lists the hottest files after the quality', async () => {
    const hotspots = async () => [
      { rank: 1, path: 'src/review.ts', complexity: 74, commits: 17, score: 48.03 },
    ];
    const root = await inRepo({ '.tolva/purpose.md': purpose });
    const status = statusCommand(builtinModules, history, hotspots);
    const { out } = await output(['status'], root, [status] as never);
    expect(out).toContain('Hotspots (complexity × churn, last 180 days):');
    expect(out).toMatch(/ 1\. src\/review\.ts\s+score {2}48\.03 {2}complexity 74, 17 commits/);
  });

  it('reports a missing purpose, purpose issues, and missing history', async () => {
    const empty = statusCommand(builtinModules, async () => []);
    const { out } = await output(['status'], await inRepo({}), [empty] as never);
    expect(out).toBe(
      'Purpose: not written (every quality uses normal)\nFeatures: none yet\nQuality: no history yet; run quality:record on the default branch',
    );
    const broken = await inRepo({ '.tolva/purpose.md': '# Purpose\n' });
    expect((await output(['status'], broken, [empty] as never)).out).toContain(
      'Purpose: written, 3 issue(s)',
    );
  });
  it('counts the features by status', async () => {
    const feature = (id: string, status: string) =>
      `---\nid: ${id}\nstatus: ${status}\n---\n\n# ${id}\n\n## Claims\n\n- Works.\n`;
    const root = await inRepo({
      '.tolva/features/a.md': feature('a', 'goal'),
      '.tolva/features/b.md': feature('b', 'goal'),
      '.tolva/features/c.md': feature('c', 'invariant'),
    });
    const empty = statusCommand(builtinModules, async () => []);
    const { out } = await output(['status'], root, [empty] as never);
    expect(out).toContain('Features: 0 proposed, 2 goal, 1 invariant, 0 retired');
  });
});

describe('quality:check with a purpose', () => {
  it('uses purpose weights for tolerances', async () => {
    const root = await inRepo({
      '.tolva/purpose.md': purpose,
      '.github/workflows/ci.yml': 'on: push\npermissions: {}\njobs: {}\n',
    });
    const { out } = await output(['check', '--json'], root);
    const aspects = JSON.parse(out).result.aspects;
    const security = aspects.find((aspect: { id: string }) => aspect.id === 'security');
    expect(security).toMatchObject({ id: 'security', weight: 'critical' });
    expect(security.indicators[0].tolerance).toBe(0);
  });
});
