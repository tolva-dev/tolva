import { processFailure, type AgentResult, type RunProcess } from '@tolva/agents';

/**
 * The plan of the claude.ai login (`max`, `pro`, ...), read once per runner from
 * `claude auth status --json`; only its `subscriptionType` is kept, never the account fields.
 */
export function claudePlan(run: RunProcess, env: Record<string, string>) {
  let plan: Promise<string | undefined> | undefined;
  return (cwd: string) => (plan ??= lookup(run, env, cwd));
}

/** The result with its plan, when it is a subscription call and the plan is known. */
export async function withPlan(
  result: AgentResult,
  plan: (cwd: string) => Promise<string | undefined>,
  cwd: string,
): Promise<AgentResult> {
  if (result.billing?.mode !== 'subscription') return result;
  const known = await plan(cwd);
  return known ? { ...result, billing: { ...result.billing, plan: known } } : result;
}

async function lookup(run: RunProcess, env: Record<string, string>, cwd: string) {
  const args = ['auth', 'status', '--json'];
  const output = await run({ command: 'claude', args, cwd, stdin: '', timeoutMs: 30_000, env });
  if (processFailure(output)) return undefined;
  try {
    const { subscriptionType } = JSON.parse(output.stdout) as { subscriptionType?: unknown };
    return typeof subscriptionType === 'string' ? subscriptionType : undefined;
  } catch {
    return undefined;
  }
}
