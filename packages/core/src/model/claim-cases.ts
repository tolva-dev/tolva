import { z } from 'zod';

/** One executable case for a claim: a shell command and what it must print and exit with. */
export const claimCaseSchema = z.strictObject({
  claim: z.string().min(1),
  run: z.string().min(1),
  exit: z.number().int().optional(),
  stdout: z.string().optional(),
  stderr: z.string().optional(),
  /** What the output must show that no exact text can state, judged by an agent. */
  judge: z.string().min(1).optional(),
  timeoutSeconds: z.number().positive().optional(),
});

export const claimCasesSchema = z.array(claimCaseSchema);

export type ClaimCase = z.infer<typeof claimCaseSchema>;

/** What the runner needs of a case: the command, its timeout, and what it must exit with and print. */
export type RunnableCase = Omit<ClaimCase, 'claim'>;

/** What running a case's command produced. */
export interface CaseRun {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export interface CaseResult {
  /** `error` when the case ran but could not be judged, such as with no agent to judge it. */
  status: 'pass' | 'fail' | 'error';
  reason?: string;
  /** The agent that judged the output against the case's `judge` expectation. */
  judgedBy?: string;
}

/** `.tolva/features/order-cancel.md` → `.tolva/features/order-cancel.cases.yml`. */
export function casesPath(featurePath: string): string {
  return featurePath.replace(/\.md$/, '.cases.yml');
}

/** Pass when the exit code (0 unless given) matches and each expected text is in its stream. */
export function judgeCase(
  claimCase: RunnableCase,
  run: CaseRun,
  timeoutSeconds: number,
): CaseResult {
  if (run.timedOut) return { status: 'fail', reason: `timed out after ${timeoutSeconds}s` };
  const reason = failureOf(claimCase, run);
  return reason === undefined ? { status: 'pass' } : { status: 'fail', reason };
}

function failureOf(claimCase: RunnableCase, run: CaseRun): string | undefined {
  const exit = claimCase.exit ?? 0;
  if (run.exitCode !== exit) return `exited with ${run.exitCode ?? 'a signal'}, expected ${exit}`;
  if (claimCase.stdout !== undefined && !run.stdout.includes(claimCase.stdout))
    return `stdout does not contain "${claimCase.stdout}"`;
  if (claimCase.stderr !== undefined && !run.stderr.includes(claimCase.stderr))
    return `stderr does not contain "${claimCase.stderr}"`;
  return undefined;
}
