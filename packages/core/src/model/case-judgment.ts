import type { JudgeCaseResult } from '@tolva/plugin';
import { agentText } from '../outbound/agent-text.ts';
import type { CaseResult, CaseRun } from './claim-cases.ts';

/**
 * An agent's verdict on a case's output as a case result. The case itself is the reproduction:
 * its command is declared on the base branch and its output recorded, so a failing verdict counts
 * only when the text it quotes is really in that output; otherwise the case is not judged.
 */
export function judgedResult(result: JudgeCaseResult, run: CaseRun, agent: string): CaseResult {
  const reason = agentText(result.reason, 'line');
  if (result.verdict === 'pass') return { status: 'pass', reason, judgedBy: agent };
  if (result.evidence !== null && !quotes(run, result.evidence))
    return { status: 'error', reason: `${agent} quoted text the output does not contain` };
  return { status: 'fail', reason: `${reason}${quoted(result.evidence)}`, judgedBy: agent };
}

/** A case with a `judge` expectation that no agent could judge, with why. */
export function unjudgedResult(why: string): CaseResult {
  return { status: 'error', reason: `not judged: ${why}` };
}

function quotes(run: CaseRun, evidence: string): boolean {
  const wanted = squeezed(evidence);
  return wanted !== '' && [run.stdout, run.stderr].some((text) => squeezed(text).includes(wanted));
}

function quoted(evidence: string | null): string {
  return evidence === null ? '' : ` ("${agentText(evidence, 'title')}")`;
}

function squeezed(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
