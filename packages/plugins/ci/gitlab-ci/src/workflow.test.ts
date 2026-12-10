import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { images } from './images.ts';
import { tolvaRepository, workflow, workflowTemplate } from './workflow.ts';

const pins = new Map([[tolvaRepository, `${tolvaRepository}@ddd # v0.4.1`]]);
const recipe = {
  id: 'demo',
  steps: [
    '      - uses: actions/setup-node@abc # v6',
    '      - name: Test',
    '        run: npm test',
    '      - name: Collect',
    '        if: ${{ !cancelled() }}',
    '        run: |',
    '          mkdir -p reports',
    '          cp out.xml reports/',
  ],
  reports: { junit: 'reports/junit.xml', lcov: 'reports/coverage/lcov.info' },
  licenses: { steps: ['      - run: list-licenses'], path: 'reports/licenses.json' },
  runtime: { name: 'node', setup: ['sudo corepack enable'] },
};

type Job = Record<string, unknown> & { needs: unknown[]; rules: { if: string; when?: string }[] };

const jobsOf = (text: string) => parse(text) as Record<string, Job>;

describe('workflowTemplate', () => {
  it('tests in the runtime image, then measures, verifies, and records with one tolva release', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe });
    expect(text).toMatchSnapshot();
    const jobs = jobsOf(text);
    expect(Object.keys(jobs)).toEqual([
      'tolva-test',
      'tolva-measure',
      'tolva-verify',
      'tolva-record',
    ]);
    expect(jobs['tolva-test']).toMatchObject({
      image: images.node,
      before_script: ['corepack enable'],
      script: ['npm test', 'list-licenses'],
    });
    expect(jobs['tolva-test']?.after_script).toContain('mkdir -p reports\ncp out.xml reports/\n');
    expect(jobs['tolva-measure']).toMatchObject({ needs: ['tolva-test'] });
    expect(jobs['tolva-record']).toMatchObject({ resource_group: 'tolva-history' });
    expect(text).toContain('npx --yes @tolva/cli@0.4.1 stage:verify --ci --bundle tolva-measure');
    expect(text).not.toContain('actions/setup-node');
  });

  it('pins every image by digest', () => {
    const jobs = Object.values(jobsOf(workflowTemplate({ defaultBranch: 'main', pins, recipe })));
    expect(jobs.every((job) => /@sha256:[0-9a-f]{64}$/.test(String(job.image)))).toBe(true);
  });

  it('verifies merge requests only and records the default branch only', () => {
    const jobs = jobsOf(workflowTemplate({ defaultBranch: 'main', pins, recipe }));
    const conditions = (name: string) => jobs[name]?.rules.map((rule) => rule.if);
    expect(conditions('tolva-verify')).toEqual(['$CI_PIPELINE_SOURCE == "merge_request_event"']);
    expect(conditions('tolva-record')).toEqual(['$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH']);
    expect(jobs['tolva-measure']?.rules.every((rule) => rule.when === 'always')).toBe(true);
  });

  it('measures without a test job when the recipe’s runtime has no image', () => {
    const swift = { ...recipe, runtime: { name: 'swift', setup: [] } };
    const text = workflowTemplate({ defaultBranch: 'trunk', pins: new Map(), recipe: swift });
    expect(Object.keys(jobsOf(text))).not.toContain('tolva-test');
    expect(jobsOf(text)['tolva-measure']?.needs).toEqual([]);
    expect(text).toContain('npx --yes @tolva/cli@0 quality:measure');
    expect(text).not.toContain('--artifacts');
    expect(text).toContain('# To include test results and coverage, keep the reports');
  });

  it('writes beside .gitlab-ci.yml and says how to include it', () => {
    expect(workflow.path).toBe('.gitlab/ci/tolva.yml');
    expect(workflow.setup?.join('\n')).toContain('  - local: .gitlab/ci/tolva.yml');
  });
});
