import { describe, expect, it } from 'vitest';
import { fakeIo, memoryFs } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { featureListCommand } from './list/index.ts';
import { featureShowCommand } from './show/index.ts';

const feature = (id: string, status: string) =>
  `---\nid: ${id}\nstatus: ${status}\n---\n# Cancel\n\nUsers cancel orders.\n\n## Claims\n\n- removes the order\n`;
const files = {
  '.tolva/features/cancel.md': feature('cancel', 'invariant'),
  '.tolva/features/export.md': feature('export', 'goal'),
  'src/cancel.test.ts': "it('cancels', () => {}); // @feature cancel\n",
};
const commands = [
  featureListCommand(() => memoryFs(files)),
  featureShowCommand(() => memoryFs(files)),
];

async function output(argv: string[], list = commands) {
  const io = fakeIo();
  const code = await run(argv, list as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('feature:list', () => {
  it('lists features with claims and evidence counts, filtered by status', async () => {
    expect((await output(['feature:list'])).out).toBe(
      'invariant cancel                      1 claim(s), 1 test(s)\ngoal      export                      1 claim(s), 0 test(s)',
    );
    expect((await output(['feature:list', '--status', 'goal'])).out).toContain('export');
    const empty = [featureListCommand(() => memoryFs({}))];
    expect((await output(['feature:list'], empty)).out).toBe(
      'No features yet; add them under .tolva/features.',
    );
  });
});

describe('feature:show', () => {
  it('shows claims and evidence', async () => {
    const { out } = await output(['feature:show', 'cancel']);
    expect(out).toContain('Cancel (cancel, invariant)');
    expect(out).toContain('Claims:\n  - removes the order');
    expect(out).toContain('Evidence:\n  src/cancel.test.ts:1');
    expect((await output(['feature:show', 'export'])).out).toContain('Evidence: none');
  });

  it('explains unknown features', async () => {
    expect(await output(['feature:show', 'nope'])).toMatchObject({
      code: 2,
      err: expect.stringContaining('no feature "nope"'),
    });
  });
});
