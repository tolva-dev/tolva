import { describe, expect, it } from 'vitest';
import { evidenceByFeature, findEvidence, readEvidence } from './evidence.ts';
import { compareFeatures } from './feature-diff.ts';
import { testFiles } from './test-files.ts';
import { parseFeature, readFeatures, type Feature } from './features.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';

const text = `---
id: order-cancel
status: invariant
---
# Cancel an order

Users can cancel an open order by id.

## Claims

- Cancelling an open order removes it from \`orders list\`.
- Cancelling an unknown id exits non-zero.
`;

describe('parseFeature', () => {
  it('reads frontmatter, title, description, and claims', () => {
    expect(parseFeature('.tolva/features/order-cancel.md', text)).toEqual({
      path: '.tolva/features/order-cancel.md',
      id: 'order-cancel',
      status: 'invariant',
      title: 'Cancel an order',
      description: 'Users can cancel an open order by id.',
      claims: [
        'Cancelling an open order removes it from `orders list`.',
        'Cancelling an unknown id exits non-zero.',
      ],
      issues: [],
    });
  });

  it('reports missing parts and falls back to the file name', () => {
    expect(parseFeature('.tolva/features/x.md', '# X\n')).toMatchObject({
      id: 'x',
      status: 'proposed',
      issues: ['missing frontmatter', 'missing id', 'unknown status ""', 'no claims'],
    });
  });

  it('reads every feature file', async () => {
    const fs = memoryFs({ '.tolva/features/a.md': text, '.tolva/features/notes.txt': '' });
    expect((await readFeatures(fs)).map((f) => f.id)).toEqual(['order-cancel']);
  });
});

describe('evidence', () => {
  it('finds @feature annotations in test files only', async () => {
    const fs = memoryFs({
      'src/order.test.ts':
        "// @feature order-cancel\nit('cancels', () => {}); // @feature order-list\n",
      'spec/order_spec.rb': "it 'cancels' do # @feature order-cancel\n",
      'src/order.ts': '// @feature order-cancel',
    });
    const evidence = await readEvidence(fs, testFiles([]));
    expect(evidence).toEqual([
      { feature: 'order-cancel', path: 'spec/order_spec.rb', line: 1 },
      { feature: 'order-cancel', path: 'src/order.test.ts', line: 1 },
      { feature: 'order-list', path: 'src/order.test.ts', line: 2 },
    ]);
    expect([...evidenceByFeature(evidence).keys()]).toEqual(['order-cancel', 'order-list']);
    expect(findEvidence(new Map([['README.md', '@feature x']]), testFiles([]))).toEqual([]);
  });
});

describe('compareFeatures', () => {
  const feature = (id: string, status: Feature['status'], claims = ['c']): Feature => ({
    path: `.tolva/features/${id}.md`,
    id,
    status,
    title: id,
    description: '',
    claims,
    issues: [],
  });
  const evidence = (feature: string, path: string) => ({ feature, path, line: 1 });

  it('fails when an invariant feature loses evidence', () => {
    const base = {
      features: [feature('a', 'invariant')],
      evidence: [evidence('a', 't.test.ts'), evidence('a', 't.test.ts')],
    };
    const head = { features: base.features, evidence: [evidence('a', 't.test.ts')] };
    expect(compareFeatures(base, head, 'human')).toEqual({
      status: 'fail',
      changes: [],
      lostEvidence: [{ feature: 'a', path: 't.test.ts', removed: 1 }],
      needsOwner: false,
      gated: false,
    });
  });

  it('lets people change features but flags it, and leaves others to the owner', () => {
    const base = { features: [feature('a', 'invariant'), feature('gone', 'goal')], evidence: [] };
    const head = {
      features: [feature('a', 'retired', ['c', 'd']), feature('new', 'proposed')],
      evidence: [],
    };
    const human = compareFeatures(base, head, 'human');
    expect(human).toMatchObject({ status: 'pass', needsOwner: true, gated: false });
    expect(human.changes).toEqual([
      { id: 'a', kind: 'status', from: 'invariant', to: 'retired' },
      { id: 'a', kind: 'claims' },
      { id: 'new', kind: 'added', to: 'proposed' },
      { id: 'gone', kind: 'removed' },
    ]);
    expect(compareFeatures(base, head, 'improve')).toMatchObject({ status: 'decide', gated: true });
    expect(compareFeatures(base, head, 'build')).toMatchObject({ status: 'decide', gated: true });
  });

  it('allows any origin to promote a goal to invariant', () => {
    const base = { features: [feature('a', 'goal')], evidence: [] };
    const head = { features: [feature('a', 'invariant')], evidence: [] };
    expect(compareFeatures(base, head, 'improve')).toMatchObject({
      status: 'pass',
      needsOwner: false,
      gated: false,
    });
  });
});
