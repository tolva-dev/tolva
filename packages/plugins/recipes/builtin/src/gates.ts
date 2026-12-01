import type { DeterministicStep, StepContext, StepRecord, StepResult } from '@tolva/plugin';

/** The reproduction from `source` fails on the base and the whole suite passes on the head. */
export function redGreen(source: string): DeterministicStep {
  return {
    id: 'red-green',
    type: 'deterministic',
    summary: 'The reproduction fails on the base and the tests pass on the head',
    when: [{ step: source, status: ['passed'] }],
    evidence: {
      kind: 'red-green',
      summary: 'the reproduction, red on the base and green on the head',
    },
    run: (context) => checkRedGreen(context, source),
  };
}

/** No test changed, and the tests pass on the base and on the head alike. */
export function differential(): DeterministicStep {
  return {
    id: 'differential',
    type: 'deterministic',
    summary: 'The unchanged tests pass on the base and on the head',
    evidence: { kind: 'differential', summary: 'the same passing tests on the base and the head' },
    run: checkDifferential,
  };
}

async function checkRedGreen(context: StepContext, source: string): Promise<StepResult> {
  const paths = evidencePaths(context.steps, source, 'failing-test');
  if (paths.length === 0) return failed('the reproduction left no failing test');
  const red = await context.tests('base', paths);
  if (!red.ran) return failed('no test command is configured, so the reproduction cannot run');
  if (red.ok) return failed('the reproduction passes on the base, so it does not show the bug');
  const green = await context.tests('head');
  if (!green.ok) return failed('the tests fail on the head');
  const detail = 'fails on the base, passes on the head';
  return { status: 'passed', evidence: [{ kind: 'red-green', detail, paths }] };
}

async function checkDifferential(context: StepContext): Promise<StepResult> {
  const tests = (await context.changed()).filter(context.isTest);
  if (tests.length > 0) return failed(`the refactor changes tests (${tests.join(', ')})`);
  const base = await context.tests('base');
  if (!base.ran) return failed('no test command is configured, so there is nothing to compare');
  if (!base.ok) return failed('the tests fail on the base, so there is nothing to compare');
  const head = await context.tests('head');
  if (!head.ok) return failed('the tests pass on the base and fail on the head');
  const detail = 'the same tests pass on the base and the head';
  return { status: 'passed', evidence: [{ kind: 'differential', detail, paths: [] }] };
}

function evidencePaths(steps: readonly StepRecord[], source: string, kind: string): string[] {
  return (steps.find((record) => record.step === source)?.evidence ?? [])
    .filter((evidence) => evidence.kind === kind)
    .flatMap((evidence) => evidence.paths);
}

function failed(detail: string): StepResult {
  return { status: 'failed', detail };
}
