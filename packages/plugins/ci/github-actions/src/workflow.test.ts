import { describe, expect, it } from 'vitest';
import { workflowTemplate } from './workflow.ts';

const pins = new Map([
  ['actions/checkout', 'actions/checkout@aaa # v7'],
  ['anchore/sbom-action', 'anchore/sbom-action@bbb # v0'],
]);
const recipe = {
  id: 'demo',
  steps: ['      - run: make test'],
  reports: { junit: 'reports/junit.xml' },
};

describe('workflowTemplate', () => {
  it('runs the recipe, an SBOM, and tolva with the reports', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe });
    expect(text).toContain('# The tolva gate: tests with JUnit and coverage (demo)');
    expect(text).toContain('      - run: make test\n      - name: SBOM');
    expect(text).toContain('      - uses: tolva-dev/tolva@v0\n        if: ${{ !cancelled() }}');
    expect(text).toContain('          junit: reports/junit.xml');
    expect(text).not.toContain('lcov:');
  });

  it('drops a recipe whose actions are not all pinned', () => {
    const unpinned = { ...recipe, steps: ['      - uses: '] };
    const text = workflowTemplate({ defaultBranch: 'trunk', pins, recipe: unpinned });
    expect(text).toContain('# The tolva gate. To include test results');
    expect(text).not.toContain('SBOM');
    expect(text).toContain('branches: [trunk]');
  });
});
