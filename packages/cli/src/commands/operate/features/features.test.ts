import { describe, expect, it } from 'vitest';
import type { FeatureView } from '../../feature/views.ts';
import { fakeIo, memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { daemonClone } from '../repository-root.fixtures.ts';
import { featuresByStatus } from './groups.ts';
import { featuresCommand } from './index.ts';

const feature = (id: string, status: string) =>
  `---\nid: ${id}\nstatus: ${status}\n---\n# ${id}\n\n## Claims\n\n- one\n- two\n`;
const files = {
  '.tolva/features/cancel.md': feature('cancel', 'invariant'),
  '.tolva/features/export.md': feature('export', 'goal'),
  '.tolva/features/audit.md': feature('audit', 'goal'),
  'src/cancel.test.ts': "it('cancels', () => {}); // @feature cancel\n",
};

const view = (id: string, status: FeatureView['status']): FeatureView => ({
  path: `.tolva/features/${id}.md`,
  id,
  status,
  title: id,
  description: '',
  claims: ['one', 'two'],
  issues: [],
  evidence: [],
});

async function featuresOf(argv: string[], env: Record<string, string> = {}) {
  const io = fakeIo({}, { env });
  const reads: string[] = [];
  const command = featuresCommand(async (_root, ref) => {
    reads.push(ref);
    return memoryFs(files);
  });
  const code = await run(['operate:features', ...argv], [command] as never, io);
  return { code, out: io.out.join('\n'), reads };
}

describe('featuresByStatus', () => {
  it.each([
    { name: 'none recorded', results: new Map(), passing: null, result: null },
    {
      name: 'one of two passing',
      results: new Map([['a', ['pass', 'fail'] as const]]),
      passing: 1,
      result: 'pass',
    },
  ] as const)(
    'groups by lifecycle status with claim results: $name',
    ({ results, passing, result }) => {
      const groups = featuresByStatus(
        [view('b', 'goal'), view('a', 'goal'), view('c', 'retired')],
        results,
      );
      expect(Object.keys(groups)).toEqual(['proposed', 'goal', 'invariant', 'retired']);
      expect(groups.goal.map((row) => row.id)).toEqual(['a', 'b']);
      expect(groups.goal[0]).toMatchObject({
        passing,
        claims: [{ text: 'one', result }, { text: 'two' }],
      });
      expect(groups.retired.map((row) => row.id)).toEqual(['c']);
    },
  );
});

describe('operate:features', () => {
  it('reads the features of the checked-out repository at its default branch', async () => {
    const { env } = await daemonClone('o/a');
    const { code, out, reads } = await featuresOf(['--json', '--repo', 'o/a'], env);
    expect(code).toBe(0);
    expect(reads).toEqual(['HEAD']);
    const { result } = JSON.parse(out);
    expect(result).toMatchObject({
      repo: 'o/a',
      ref: 'HEAD',
      statuses: { proposed: [], retired: [] },
    });
    expect(result.statuses.goal.map((row: { id: string }) => row.id)).toEqual(['audit', 'export']);
    expect(result.statuses.invariant[0]).toEqual({
      id: 'cancel',
      title: 'cancel',
      path: '.tolva/features/cancel.md',
      claims: [
        { text: 'one', result: null },
        { text: 'two', result: null },
      ],
      passing: null,
      evidence: 1,
      issues: [],
    });
    expect((await featuresOf(['--repo', 'o/a'], env)).out).toContain(
      'invariant cancel                      2 claim(s), 1 test(s)',
    );
  });

  it('says when there is no checkout to read', async () => {
    const { code, out, reads } = await featuresOf(['--repo', 'o/none']);
    expect({ code, out, reads }).toEqual({
      code: 0,
      out: 'No checkout of o/none to read features from.',
      reads: [],
    });
  });
});
