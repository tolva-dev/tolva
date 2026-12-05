import { dockerImages, tolvaRepository } from '@tolva/plugin';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { bitbucketPipelines } from './index.ts';
import { workflowTemplate } from './workflow.ts';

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

type Step = Record<string, unknown> & { name: string; image: string; script: string[] };
interface Config {
  definitions: { steps: { step: Step }[] };
  pipelines: {
    'pull-requests': Record<string, { step: Step }[]>;
    branches: Record<string, { step: Step }[]>;
  };
}

const configOf = (text: string) => parse(text, { maxAliasCount: -1 }) as Config;
const stepsOf = (config: Config) =>
  Object.fromEntries(config.definitions.steps.map(({ step }) => [step.name, step]));
const names = (steps: { step: Step }[] | undefined) => steps?.map(({ step }) => step.name);

describe('workflowTemplate', () => {
  it('tests in the runtime image, then measures, verifies, and records with one tolva release', () => {
    const text = workflowTemplate({ defaultBranch: 'main', pins, recipe });
    expect(text).toMatchSnapshot();
    const steps = stepsOf(configOf(text));
    expect(Object.keys(steps)).toEqual([
      'tolva-test',
      'tolva-measure',
      'tolva-verify',
      'tolva-record',
    ]);
    expect(steps['tolva-test']).toMatchObject({
      image: dockerImages.node,
      'on-fail': { strategy: 'ignore' },
      script: ['corepack enable', 'npm test', 'list-licenses'],
      artifacts: ['tolva-coverage/**', 'tolva-tests/**', 'tolva-sbom/**'],
    });
    expect(steps['tolva-test']?.['after-script']).toContain(
      'mkdir -p reports\ncp out.xml reports/\n',
    );
    expect(steps['tolva-record']).toMatchObject({ 'concurrency-group': 'tolva-history' });
    expect(steps['tolva-measure']?.script.join('\n')).toContain(
      '--ci --artifacts . --out tolva-measure',
    );
    expect(text).toContain('npx --yes @tolva/cli@0.4.1 stage:verify --ci --bundle tolva-measure');
    expect(text).not.toContain('actions/setup-node');
  });

  it('uploads the reports and the bundle to Downloads as the archive the reader expects', () => {
    const steps = stepsOf(configOf(workflowTemplate({ defaultBranch: 'main', pins, recipe })));
    const script = steps['tolva-measure']?.script.join('\n') ?? '';
    expect(script).toContain('zip -qr "tolva-$BITBUCKET_COMMIT.zip" tolva-*/');
    expect(script).toContain('-F files=@"tolva-$BITBUCKET_COMMIT.zip"');
    expect(steps['tolva-measure']).toMatchObject({
      clone: { depth: 'full' },
      artifacts: ['tolva-measure/**'],
    });
  });

  it('pins every image by digest', () => {
    const steps = Object.values(
      stepsOf(configOf(workflowTemplate({ defaultBranch: 'main', pins, recipe }))),
    );
    expect(steps.every((step) => /@sha256:[0-9a-f]{64}$/.test(step.image))).toBe(true);
  });

  it('verifies pull requests and records the default branch', () => {
    const { pipelines } = configOf(workflowTemplate({ defaultBranch: 'trunk', pins, recipe }));
    expect(names(pipelines['pull-requests']['**'])).toEqual([
      'tolva-test',
      'tolva-measure',
      'tolva-verify',
    ]);
    expect(names(pipelines.branches.trunk)).toEqual([
      'tolva-test',
      'tolva-measure',
      'tolva-record',
    ]);
  });

  it('measures without a test step when the recipe’s runtime has no image', () => {
    const swift = { ...recipe, runtime: { name: 'swift', setup: [] } };
    const text = workflowTemplate({ defaultBranch: 'main', pins: new Map(), recipe: swift });
    expect(Object.keys(stepsOf(configOf(text)))).not.toContain('tolva-test');
    expect(names(configOf(text).pipelines.branches.main)).toEqual([
      'tolva-measure',
      'tolva-record',
    ]);
    expect(text).toContain('npx --yes @tolva/cli@0 quality:measure');
    expect(text).not.toContain('--artifacts');
  });

  it('writes beside bitbucket-pipelines.yml and says how to use it', () => {
    expect(bitbucketPipelines.workflow?.path).toBe('.bitbucket/tolva-pipelines.yml');
    expect(bitbucketPipelines.workflow?.setup?.join('\n')).toContain('BITBUCKET_TOKEN');
  });
});
