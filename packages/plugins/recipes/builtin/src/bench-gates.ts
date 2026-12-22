import {
  compareBenchmarks,
  comparisonText,
  type BenchProbe,
  type DeterministicStep,
  type StepContext,
  type StepResult,
} from '@tolva/plugin';

/** The benchmarks at the base, measured before any change: the data the agent starts from. */
export function profile(): DeterministicStep {
  return {
    id: 'profile',
    type: 'deterministic',
    summary: 'Benchmark the base with the repository’s bench command',
    evidence: { kind: 'profile', summary: 'the base’s benchmarks, measured on this machine' },
    run: checkProfile,
  };
}

/** The head against the base on one machine: something faster beyond the noise, nothing slower. */
export function benchGate(): DeterministicStep {
  return {
    id: 'bench',
    type: 'deterministic',
    summary: 'A benchmark is faster beyond the noise and none is slower',
    evidence: { kind: 'bench', summary: 'the base and the head benchmarked on one machine' },
    run: checkBench,
  };
}

async function checkProfile(context: StepContext): Promise<StepResult> {
  const base = await benchAt(context, 'base');
  if (typeof base === 'string') return failed(base);
  const detail = base.benchmarks.map(
    ({ name, value, unit, stddev, samples }) =>
      `${name} ${value} ${unit} ±${stddev} (${samples} samples)`,
  );
  return {
    status: 'passed',
    evidence: [{ kind: 'profile', detail: detail.join('; '), paths: [] }],
  };
}

async function checkBench(context: StepContext): Promise<StepResult> {
  const base = await benchAt(context, 'base');
  if (typeof base === 'string') return failed(base);
  const head = await benchAt(context, 'head');
  if (typeof head === 'string') return failed(head);
  const compared = compareBenchmarks(head.benchmarks, base.benchmarks, head.limits);
  const slower = compared.filter((each) => each.outcome === 'regressed');
  if (slower.length > 0) return failed(`slower: ${slower.map(comparisonText).join('; ')}`);
  const faster = compared.filter((each) => each.outcome === 'improved');
  if (faster.length === 0) return failed('no benchmark is faster beyond the noise');
  const detail = faster.map(comparisonText).join('; ');
  return { status: 'passed', evidence: [{ kind: 'bench', detail, paths: [] }] };
}

/** The benchmarks at one side, or why there are none. */
async function benchAt(context: StepContext, at: 'base' | 'head') {
  const run: BenchProbe | undefined = await context.bench?.(at);
  if (!run?.ran) return 'no bench command is configured (`revise.bench`)';
  if (!run.ok) return `the benchmarks fail on the ${at}`;
  if (run.benchmarks.length === 0) return `the bench command printed no benchmark on the ${at}`;
  return run;
}

function failed(detail: string): StepResult {
  return { status: 'failed', detail };
}
