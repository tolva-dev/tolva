import { parsePurpose, runCheck, type Module, type RepoFacts } from '@tolva/core';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { purposeTemplate } from './templates.ts';
import { memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { entryOf } from '../../../runtime/registry.ts';
import { renderWorkflow, type WorkflowInputs } from './workflow.ts';

const { ecosystems } = builtins;

describe('purposeTemplate', () => {
  it('produces a purpose without issues and a placeholder summary without a README', () => {
    const purpose = parsePurpose(purposeTemplate(undefined));
    expect(purpose.issues).toEqual([]);
    expect(purpose.summary).toContain('What this repository is for');
    expect(Object.values(purpose.weights).every((weight) => weight === 'normal')).toBe(true);
  });
});

const sha = (n: string) => n.repeat(40);
const pins = new Map([
  ['actions/checkout', `actions/checkout@${sha('a')} # v7`],
  ['anchore/sbom-action', `anchore/sbom-action@${sha('b')} # v0`],
  ['actions/setup-node', `actions/setup-node@${sha('c')} # v7`],
  ['pnpm/action-setup', `pnpm/action-setup@${sha('d')} # v6`],
  ['actions/setup-python', `actions/setup-python@${sha('e')} # v6`],
  ['actions/setup-go', `actions/setup-go@${sha('f')} # v6`],
  ['astral-sh/setup-uv', `astral-sh/setup-uv@${sha('1')} # v7`],
  ...['measure', 'verify', 'record'].map(
    (job) =>
      [
        `tolva-dev/tolva/actions/${job}`,
        `tolva-dev/tolva/actions/${job}@${sha('2')} # v0.1.0`,
      ] as const,
  ),
]);
const facts = (overrides: Partial<RepoFacts>): RepoFacts => ({
  languages: [],
  packageManagers: [],
  testRunners: [],
  ci: ['github-actions'],
  ...overrides,
});

const actions = entryOf(builtins, 'modules', 'actions') as Module;

function workflowTemplate(inputs: WorkflowInputs & { pins: ReadonlyMap<string, string> }) {
  const ci = builtins.ci.find((provider) => inputs.facts.ci.includes(provider.id));
  if (!ci?.workflow) throw new Error('no CI with a workflow');
  return renderWorkflow(ci.workflow, inputs);
}

async function workflow(files: Record<string, string>, repoFacts: RepoFacts) {
  return workflowTemplate({
    defaultBranch: 'main',
    fs: memoryFs(files),
    facts: repoFacts,
    ecosystems,
    pins,
  });
}

type Steps = { steps: { run?: string; uses?: string }[] };

async function actionSignals(text: string) {
  const jobs = (parse(text) as { jobs: Record<string, Steps> }).jobs;
  expect(Object.keys(jobs)).toEqual(['measure', 'verify', 'record']);
  const steps = Object.values(jobs).flatMap((job) => job.steps);
  expect(steps.every((step) => step.run !== undefined || step.uses !== undefined)).toBe(true);
  const report = await runCheck({
    modules: [actions],
    fs: memoryFs({ '.github/workflows/tolva.yml': text }),
    facts: facts({}),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)).map((s) => s.rule);
}

describe('workflowTemplate', () => {
  it('writes measure, verify, and record jobs when no recipe applies, passing tolva’s own workflow rules', async () => {
    const text = await workflow({}, facts({}));
    expect(text).toContain(`actions/checkout@${sha('a')} # v7`);
    expect(text).toContain('    branches: [main]');
    expect(text).toContain(`      - uses: tolva-dev/tolva/actions/measure@${sha('2')} # v0.1.0\n`);
    expect(text).toContain(`      - uses: tolva-dev/tolva/actions/verify@${sha('2')} # v0.1.0\n`);
    expect(text).toContain(`      - uses: tolva-dev/tolva/actions/record@${sha('2')} # v0.1.0\n`);
    expect(text).not.toContain('lcov:');
    expect(await actionSignals(text)).toEqual([]);
  });

  it('tests JavaScript with vitest, writes an SBOM, and passes the reports to tolva', async () => {
    const files = {
      'package.json': JSON.stringify({
        devDependencies: { vitest: '5', '@vitest/coverage-v8': '5' },
      }),
      '.node-version': '24\n',
    };
    const text = await workflow(
      files,
      facts({ languages: ['javascript'], packageManagers: ['pnpm'] }),
    );
    expect(text).toContain(`uses: pnpm/action-setup@${sha('d')} # v6`);
    expect(text).toContain('node-version-file: .node-version');
    expect(text).toContain('run: pnpm install --frozen-lockfile');
    expect(text).toContain(
      '--outputFile.junit=reports/junit.xml --coverage.enabled --coverage.reporter=lcov',
    );
    expect(text).toContain('pnpm licenses list --json --recursive > reports/licenses.json');
    expect(text).not.toContain('anchore/sbom-action');
    expect(text).toContain('          lcov: reports/coverage/lcov.info');
    expect(text).toContain('          sbom: reports/licenses.json');
    expect(await actionSignals(text)).toEqual([]);
  });

  it.each(['pnpm', 'npm'])('writes the SBOM step a %s project reads licenses with', async (pm) => {
    const files = { 'package.json': JSON.stringify({ devDependencies: { vitest: '5' } }) };
    const text = await workflow(files, facts({ languages: ['javascript'], packageManagers: [pm] }));
    await expect(text).toMatchFileSnapshot(`__snapshots__/tolva-${pm}.yml`);
  });

  it('tests Python with pytest through uv or pip, and Go with gotestsum', async () => {
    const uv = await workflow(
      { 'pyproject.toml': '[dependency-groups]\ndev = ["pytest"]\n' },
      facts({ languages: ['python'], packageManagers: ['uv'] }),
    );
    expect(uv).toContain('uv run --with pytest-cov pytest --junitxml=reports/junit.xml');
    const pip = await workflow(
      { 'requirements.txt': 'pytest\n' },
      facts({ languages: ['python'], packageManagers: ['pip'] }),
    );
    expect(pip).toContain('pip install -r requirements.txt pytest pytest-cov');
    const go = await workflow({ 'go.mod': 'module x\n' }, facts({ packageManagers: ['gomod'] }));
    expect(go).toContain('go-version-file: go.mod');
    expect(go).toContain('gcov2lcov');
    expect(go).not.toContain('anchore/sbom-action');
    expect(await actionSignals(go)).toEqual([]);
    await expect(go).toMatchFileSnapshot('__snapshots__/tolva-gomod.yml');
  });

  it.each([
    ['uv', { 'pyproject.toml': '[dependency-groups]\ndev = ["pytest"]\n' }],
    ['pip', { 'requirements.txt': 'pytest\n' }],
  ])('lists the licenses a %s environment holds for the SBOM', async (pm, files) => {
    const text = await workflow(files, facts({ languages: ['python'], packageManagers: [pm] }));
    expect(text).not.toContain('anchore/sbom-action');
    expect(await actionSignals(text)).toEqual([]);
    await expect(text).toMatchFileSnapshot(`__snapshots__/tolva-${pm}.yml`);
  });

  it('falls back to measuring without the recipe when an action could not be pinned', async () => {
    const text = await workflowTemplate({
      defaultBranch: 'trunk',
      fs: memoryFs({ 'go.mod': '' }),
      facts: facts({ packageManagers: ['gomod'] }),
      ecosystems,
      pins: new Map([['actions/checkout', pins.get('actions/checkout') ?? '']]),
    });
    expect(text).not.toContain('setup-go');
    expect(text).toContain('      - uses: tolva-dev/tolva/actions/measure@v0\n');
    expect(text).toContain('branches: [trunk]');
  });
});

describe('workflowTemplate for Rust and .NET', () => {
  const morePins = new Map([
    ...pins,
    ['taiki-e/install-action', `taiki-e/install-action@${sha('3')} # v2`],
    ['actions/setup-dotnet', `actions/setup-dotnet@${sha('4')} # v6`],
  ]);
  const render = (files: Record<string, string>, repoFacts: RepoFacts) =>
    workflowTemplate({
      defaultBranch: 'main',
      fs: memoryFs(files),
      facts: repoFacts,
      ecosystems,
      pins: morePins,
    });

  it('tests Rust with nextest and cargo-llvm-cov', async () => {
    const text = await render(
      { 'Cargo.toml': '' },
      facts({ languages: ['rust'], packageManagers: ['cargo'] }),
    );
    expect(text).toContain('tool: cargo-nextest,cargo-llvm-cov');
    expect(text).toContain(
      'cargo llvm-cov nextest --profile tolva --lcov --output-path reports/lcov.info',
    );
    expect(text).toContain('          junit: reports/junit.xml');
    expect(text).not.toContain('anchore/sbom-action');
    expect(await actionSignals(text)).toEqual([]);
    await expect(text).toMatchFileSnapshot('__snapshots__/tolva-cargo.yml');
  });

  it('tests .NET and passes only the reports its packages can write', async () => {
    const withCoverage = {
      'tests/App.Tests.csproj': '<PackageReference Include="coverlet.collector" Version="6.0.4" />',
    };
    const text = await render(withCoverage, facts({ languages: ['csharp'] }));
    expect(text).toContain(
      'dotnet test --collect:"XPlat Code Coverage" --results-directory reports/coverage',
    );
    expect(text).toContain('          lcov: reports/coverage.cobertura.xml');
    expect(text).not.toContain('junit:');
    const both = await render(
      {
        ...withCoverage,
        'tests/More.Tests.csproj': '<PackageReference Include="JunitXml.TestLogger" Version="4" />',
        'global.json': '{}',
      },
      facts({ languages: ['csharp'] }),
    );
    expect(both).toContain('global-json-file: global.json');
    expect(both).toContain('          junit: reports/junit');
  });
});

describe('workflowTemplate for Java/Kotlin, PHP, and Ruby', () => {
  const morePins = new Map([
    ...pins,
    ['actions/setup-java', `actions/setup-java@${sha('5')} # v5`],
    [
      'danielpalme/ReportGenerator-GitHub-Action',
      `danielpalme/ReportGenerator-GitHub-Action@${sha('6')} # v5`,
    ],
    ['shivammathur/setup-php', `shivammathur/setup-php@${sha('7')} # v2`],
    ['ruby/setup-ruby', `ruby/setup-ruby@${sha('8')} # v1`],
  ]);
  const render = (files: Record<string, string>, repoFacts: RepoFacts) =>
    workflowTemplate({
      defaultBranch: 'main',
      fs: memoryFs(files),
      facts: repoFacts,
      ecosystems,
      pins: morePins,
    });

  it.each([
    [
      'Gradle with JaCoCo',
      { 'build.gradle.kts': 'plugins { jacoco }', gradlew: '' },
      facts({ languages: ['kotlin'], packageManagers: ['gradle'] }),
      ['          lcov: reports/lcov.info', '          junit: reports/junit'],
    ],
    [
      'Maven without JaCoCo',
      { 'pom.xml': '<project/>' },
      facts({ languages: ['jvm'], packageManagers: ['maven'] }),
      ['          junit: reports/junit', '# Coverage: add jacoco-maven-plugin'],
    ],
    [
      'PHPUnit with a source filter',
      {
        'composer.json': '{"require-dev":{"phpunit/phpunit":"^11"}}',
        'phpunit.xml': '<source/>',
      },
      facts({ languages: ['php'], packageManagers: ['composer'] }),
      ['          lcov: reports/cobertura.xml', '          junit: reports/junit.xml'],
    ],
    [
      'RSpec with both gems',
      { Gemfile: "gem 'rspec'\ngem 'rspec_junit_formatter'\ngem 'simplecov-lcov'" },
      facts({ languages: ['ruby'], packageManagers: ['bundler'] }),
      ['          lcov: reports/lcov.info', '          junit: reports/junit.xml'],
    ],
  ])('tests %s and passes the reports to tolva', async (_, files, repoFacts, expected) => {
    const text = await render(files, repoFacts);
    expected.forEach((line) => expect(text).toContain(line));
    expect(await actionSignals(text)).toEqual([]);
  });

  it('lists the licenses of the gems Bundler installed for the SBOM', async () => {
    const text = await render(
      { Gemfile: "gem 'rspec'\ngem 'rspec_junit_formatter'\ngem 'simplecov-cobertura'" },
      facts({ languages: ['ruby'], packageManagers: ['bundler'] }),
    );
    expect(text).not.toContain('anchore/sbom-action');
    expect(text).toContain('          sbom: reports/licenses.yml');
    expect(await actionSignals(text)).toEqual([]);
    await expect(text).toMatchFileSnapshot('__snapshots__/tolva-bundler.yml');
  });
});
