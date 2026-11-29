import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { features } from './index.ts';

const feature = (id: string, status: string) =>
  `---\nid: ${id}\nstatus: ${status}\n---\n# ${id}\n\n## Claims\n\n- works\n`;

describe('features module', () => {
  it('reports invariant features without evidence and unreadable feature files', async () => {
    const found = await signalsOf(features, {
      '.tolva/features/a.md': feature('a', 'invariant'),
      '.tolva/features/b.md': feature('b', 'invariant'),
      '.tolva/features/c.md': feature('c', 'goal'),
      '.tolva/features/broken.md': '# Broken\n',
      'src/b.test.ts': '// @feature b\n',
    });
    expect(found.map((s) => [s.rule, s.target.id])).toEqual([
      ['features/invalid-feature', 'broken'],
      ['features/unbacked-invariant', 'a'],
    ]);
  });
});
