import { describe, expect, it } from 'vitest';
import { images } from './images.ts';
import { tolvaRepository, workflow, workflowTemplate } from './workflow.ts';

const pins = new Map([[tolvaRepository, `${tolvaRepository}@ddd # v0.4.1`]]);
const recipe = {
  id: 'demo',
  steps: ['      - uses: actions/setup-node@abc # v6', '      - run: npm test'],
  reports: { junit: 'reports/junit.xml', lcov: 'reports/coverage/lcov.info' },
  licenses: { steps: ['      - run: list-licenses'], path: 'reports/licenses.json' },
  runtime: { name: 'node', setup: ['sudo corepack enable'] },
};

describe('workflowTemplate', () => {
  it('tests in the runtime image, then measures, verifies, and records with one tolva release', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe });
    expect(text).toMatchSnapshot();
    expect(text).toContain(`      - image: ${images.node}`);
    expect(text).not.toContain('actions/setup-node');
    expect(text).not.toContain('orbs:');
  });

  it('pins every image by digest', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe });
    const lines = text.split('\n').filter((line) => line.includes('image:'));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((line) => /@sha256:[0-9a-f]{64}$/.test(line))).toBe(true);
  });

  it('measures without a test job when the recipe’s runtime has no image', () => {
    const swift = { ...recipe, runtime: { name: 'swift', setup: [] } };
    const text = workflowTemplate({ defaultBranch: 'trunk', pins: new Map(), recipe: swift });
    expect(text).not.toContain('  test:');
    expect(text).not.toContain('requires:\n            - test');
    expect(text).toContain('npx --yes @tolva/cli@0 quality:measure');
    expect(text).toContain('              only: trunk');
    expect(text).toContain('# To include test results and coverage, store the reports');
  });

  it('writes beside the repository’s config and says what to set up in CircleCI', () => {
    expect(workflow.path).toBe('.circleci/tolva.yml');
    expect(workflow.setup?.join('\n')).toContain('context named `tolva`');
  });
});
