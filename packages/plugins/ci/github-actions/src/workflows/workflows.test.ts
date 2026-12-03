import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { actionlintOutput, recordedWorkflows } from './actionlint.fixtures.ts';
import { zizmorOutput } from './zizmor.fixtures.ts';
import { parseActionlintJson, parseZizmorJson, workflows } from './index.ts';

const facts = { ...noFacts, ci: ['github-actions'] };
const recorded = toolsOf({ actionlint: actionlintOutput, zizmor: zizmorOutput });

async function check(tools: ToolSource, files = recordedWorkflows) {
  return runCheck({ modules: [workflows], fs: memoryFs(files), facts, tools });
}

const signalsOf = async (tools: ToolSource, files?: Record<string, string>) =>
  (await check(tools, files)).aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));

describe('workflows module', () => {
  it('reports actionlint errors without the untrusted input actions/* reports', async () => {
    const signals = (await signalsOf(recorded)).filter((s) => s.rule === 'workflows/actionlint');
    expect(signals.map((s) => [s.location?.path, s.location?.startLine, s.message])).toEqual([
      ['.github/workflows/ci.yml', 7, 'runner-label: label "ubuntu-latst" is unknown.'],
      [
        '.github/workflows/ci.yml',
        13,
        'expression: property "version" is not defined in object type {}',
      ],
      [
        '.github/workflows/ci.yml',
        18,
        `if-cond: if: condition "\${{ github.event_name == 'push' }} && true" is always evaluated to true because extra characters are around \${{ }}`,
      ],
    ]);
  });

  it('reports zizmor findings at their severity without the audits actions/* covers', async () => {
    const signals = (await signalsOf(recorded)).filter((s) => s.rule === 'workflows/zizmor');
    expect(
      signals.map((s) => [s.location?.path, s.location?.startLine, s.value.audit, s.severity]),
    ).toEqual([
      ['.github/workflows/ci.yml', 3, 'dangerous-triggers', 'high'],
      ['.github/workflows/ci.yml', 6, 'excessive-permissions', 'medium'],
      ['.github/workflows/ci.yml', 9, 'artipacked', 'medium'],
      ['.github/workflows/ci.yml', 18, 'unsound-condition', 'high'],
      ['.github/workflows/release.yml', 9, 'artipacked', 'medium'],
    ]);
    expect(signals[2]?.message).toBe(
      'artipacked: credential persistence through GitHub Actions artifacts: does not set persist-credentials: false',
    );
  });

  it('keys actionlint errors by line text, so moving them keeps fingerprints', async () => {
    const before = await signalsOf(recorded);
    const ci = recordedWorkflows['.github/workflows/ci.yml'] ?? '';
    const moved = actionlintOutput.replaceAll(/"line":(\d+)/g, (_, n) => `"line":${Number(n) + 1}`);
    const tools = toolsOf({ actionlint: moved, zizmor: zizmorOutput });
    const after = await signalsOf(tools, {
      ...recordedWorkflows,
      '.github/workflows/ci.yml': `# ci\n${ci}`,
    });
    const actionlintPrints = (signals: typeof before) =>
      signals.filter((s) => s.rule === 'workflows/actionlint').map((s) => s.fingerprint);
    expect(actionlintPrints(after)).toEqual(actionlintPrints(before));
  });

  it('keys zizmor findings by job and step, so adding a step keeps fingerprints', async () => {
    const before = await signalsOf(recorded);
    const added = Object.fromEntries(
      Object.entries(recordedWorkflows).map(([path, text]) => [
        path,
        text.replace('    steps:\n', '    steps:\n      - run: echo first\n'),
      ]),
    );
    const shifted = zizmorOutput.replaceAll(
      /"Index": (\d+)/g,
      (_, n) => `"Index": ${Number(n) + 1}`,
    );
    const after = await signalsOf(
      toolsOf({ actionlint: actionlintOutput, zizmor: shifted }),
      added,
    );
    const zizmorPrints = (signals: typeof before) =>
      signals.filter((s) => s.rule === 'workflows/zizmor').map((s) => s.fingerprint);
    expect(zizmorPrints(after)).toEqual(zizmorPrints(before));
  });

  it('passes the zizmor.yml of the repository, which zizmor does not discover in the checkout', async () => {
    const runs: string[][] = [];
    const tools: ToolSource = {
      ...recorded,
      run: (tool) => (runs.push(tool.run), recorded.run(tool)),
    };
    await signalsOf(tools, { ...recordedWorkflows, '.github/zizmor.yml': 'rules: {}\n' });
    expect(runs.find((run) => run.includes('--offline'))?.slice(-3)).toEqual([
      '--config',
      '{root}/.github/zizmor.yml',
      '{root}',
    ]);
  });

  it('runs zizmor alone when actionlint is missing', async () => {
    const report = await check(toolsOf({ zizmor: zizmorOutput }));
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'actionlint', reason: 'actionlint 1.7.12 is not installed' },
    ]);
  });

  it('is skipped when neither tool is installed', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules[0]?.status).toBe('skipped');
  });

  it('applies only to GitHub Actions repositories', () => {
    expect(workflows.appliesTo(noFacts)).toBe(false);
  });
});

describe('parseActionlintJson', () => {
  it('matches the paths actionlint prints back to the workflows', () => {
    const known = new Set(Object.keys(recordedWorkflows));
    expect(parseActionlintJson(actionlintOutput, known).map((f) => f.path)).toEqual(
      Array(4).fill('.github/workflows/ci.yml'),
    );
    expect(parseActionlintJson('[]', known)).toEqual([]);
  });
});

describe('parseZizmorJson', () => {
  it('reads the route of each primary location', () => {
    expect(parseZizmorJson(zizmorOutput).map((f) => f.route)).toEqual([
      'jobs.test.steps[0]',
      'jobs.test',
      'on.pull_request_target',
      'jobs.test.steps[1].run',
      'jobs.test.steps[0].uses',
      'jobs.test.steps[3].uses',
      'jobs.test.steps[4].if',
      'jobs.publish.steps[0]',
    ]);
  });
});
