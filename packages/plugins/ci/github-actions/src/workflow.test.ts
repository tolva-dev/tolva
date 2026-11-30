import { describe, expect, it } from 'vitest';
import { workflow, workflowTemplate } from './workflow.ts';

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

  it('writes the recipe’s license listing instead of syft and passes it to tolva', () => {
    const licenses = { steps: ['      - run: list-licenses'], path: 'reports/licenses.json' };
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe: { ...recipe, licenses } });
    expect(text).toContain('      - run: make test\n      - run: list-licenses\n');
    expect(text).not.toContain('anchore/sbom-action');
    expect(text).toContain(
      '          junit: reports/junit.xml\n          licenses: reports/licenses.json',
    );
  });

  it('posts as the GitHub App with a token minted from repository secrets', () => {
    const appPins = new Map([...pins, ['actions/create-github-app-token', 'app-token@ccc # v3']]);
    const text = workflowTemplate({ defaultBranch: 'main', pins: appPins, recipe, app: true });
    expect(text).toContain(
      [
        '      - name: Token of the tolva GitHub App',
        '        id: app-token',
        '        if: ${{ !cancelled() }}',
        '        uses: app-token@ccc # v3',
        '        with:',
        '          app-id: ${{ secrets.TOLVA_APP_ID }}',
        '          private-key: ${{ secrets.TOLVA_APP_PRIVATE_KEY }}',
        '      - uses: tolva-dev/tolva@v0',
      ].join('\n'),
    );
    expect(text).toContain(
      '          junit: reports/junit.xml\n          token: ${{ steps.app-token.outputs.token }}',
    );
    expect(workflow.app?.secrets.map(({ name }) => name)).toEqual([
      'TOLVA_APP_ID',
      'TOLVA_APP_PRIVATE_KEY',
    ]);
  });

  it('passes only the token to the minimal gate and keeps a tag when unpinned', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, app: true });
    expect(text).toContain('        uses: actions/create-github-app-token@v2\n');
    expect(text).toContain(
      '      - uses: tolva-dev/tolva@v0\n        with:\n          token: ${{ steps.app-token.outputs.token }}\n',
    );
    expect(text).not.toContain('!cancelled');
  });

  it('drops a recipe whose actions are not all pinned', () => {
    const unpinned = { ...recipe, steps: ['      - uses: '] };
    const text = workflowTemplate({ defaultBranch: 'trunk', pins, recipe: unpinned });
    expect(text).toContain('# The tolva gate. To include test results');
    expect(text).not.toContain('SBOM');
    expect(text).toContain('branches: [trunk]');
  });
});
