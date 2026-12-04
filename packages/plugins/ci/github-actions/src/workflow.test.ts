import { describe, expect, it } from 'vitest';
import { tolvaActions, workflow, workflowTemplate } from './workflow.ts';

const pins = new Map([
  ['actions/checkout', 'actions/checkout@aaa # v7'],
  ['anchore/sbom-action', 'anchore/sbom-action@bbb # v0'],
  ...Object.values(tolvaActions).map((action) => [action, `${action}@ddd # v0.1.0`] as const),
]);
const recipe = {
  id: 'demo',
  steps: ['      - run: make test'],
  reports: { junit: 'reports/junit.xml' },
};

describe('workflowTemplate', () => {
  it('measures with the recipe and an SBOM, then verifies and records from the bundle', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe });
    expect(text).toContain('# measure runs the tests with JUnit and coverage (demo)');
    expect(text).toContain('      - run: make test\n      - name: SBOM');
    expect(text).toContain('          output-file: reports/sbom.cdx.json');
    expect(text).toContain(
      '      - uses: tolva-dev/tolva/actions/measure@ddd # v0.1.0\n        if: ${{ !cancelled() }}',
    );
    expect(text).toContain(
      '          junit: reports/junit.xml\n          sbom: reports/sbom.cdx.json',
    );
    expect(text).toContain("    if: ${{ !cancelled() && github.event_name == 'pull_request' }}");
    expect(text).toContain('      - uses: tolva-dev/tolva/actions/verify@ddd # v0.1.0');
    expect(text).toContain('      contents: write # push the tolva/history branch');
    expect(text).toContain('      - uses: tolva-dev/tolva/actions/record@ddd # v0.1.0');
    expect(text).not.toContain('lcov:');
  });

  it('writes the recipe’s license listing instead of syft and measures it as the SBOM', () => {
    const licenses = { steps: ['      - run: list-licenses'], path: 'reports/licenses.json' };
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe: { ...recipe, licenses } });
    expect(text).toContain('      - run: make test\n      - run: list-licenses\n');
    expect(text).not.toContain('anchore/sbom-action');
    expect(text).toContain(
      '          junit: reports/junit.xml\n          sbom: reports/licenses.json',
    );
  });

  it('verifies as the GitHub App with a token minted from repository secrets', () => {
    const appPins = new Map([...pins, ['actions/create-github-app-token', 'app-token@ccc # v3']]);
    const text = workflowTemplate({ defaultBranch: 'main', pins: appPins, recipe, app: true });
    expect(text).toContain(
      [
        '      - name: Token of the tolva GitHub App',
        '        id: app-token',
        '        uses: app-token@ccc # v3',
        '        with:',
        '          app-id: ${{ secrets.TOLVA_APP_ID }}',
        '          private-key: ${{ secrets.TOLVA_APP_PRIVATE_KEY }}',
        '      - uses: tolva-dev/tolva/actions/verify@ddd # v0.1.0',
        '        with:',
        '          token: ${{ steps.app-token.outputs.token }}',
      ].join('\n'),
    );
    expect(workflow.app?.secrets.map(({ name }) => name)).toEqual([
      'TOLVA_APP_ID',
      'TOLVA_APP_PRIVATE_KEY',
    ]);
  });

  it('keeps tags when unpinned and measures without reports when there is no recipe', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins: new Map(), app: true });
    expect(text).toContain('        uses: actions/create-github-app-token@v2\n');
    expect(text).toContain('      - uses: tolva-dev/tolva/actions/measure@v0\n\n');
    expect(text).not.toContain('!cancelled() }}\n');
  });

  it('drops a recipe whose actions are not all pinned', () => {
    const unpinned = { ...recipe, steps: ['      - uses: '] };
    const text = workflowTemplate({ defaultBranch: 'trunk', pins, recipe: unpinned });
    expect(text).toContain('# measure runs tolva measure. To include test results');
    expect(text).not.toContain('SBOM');
    expect(text).toContain('branches: [trunk]');
  });
});
