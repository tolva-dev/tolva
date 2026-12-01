import type { Agent, AgentRun } from '@tolva/agents';
import {
  panelVerdict,
  reviewFindingFingerprint,
  type MemberVerdict,
  type ModelFinding,
  type PanelVerdict,
  type Spent,
} from '@tolva/core';
import { refute, type RefuteInput, type Refutation } from './refute.ts';

/** A merged finding, and the panel members whose reviews reported it. */
export interface Reported {
  finding: ModelFinding;
  reporters: number[];
}

/** One refutation a panel member made. */
export interface PanelRefutation {
  member: number;
  finding: number;
  refutation: Refutation;
}

export interface PanelRefuteInput extends Omit<RefuteInput, 'refuter'> {
  panel: Agent[];
  /** Why spending `cost` more than the reviews did would exceed the budget, or undefined. */
  allows(cost: Spent): string | undefined;
}

/**
 * Each finding is refuted by the members that did not report it, one round per member: the first
 * round always runs, a later one only while the budget has room for it. Two or more members
 * reporting a finding count as one confirmation, since they reproduced it independently.
 */
export async function refuteByPanel(reported: readonly Reported[], input: PanelRefuteInput) {
  const judges = reported.map(({ reporters }) =>
    input.panel.map((_, index) => index).filter((index) => !reporters.includes(index)),
  );
  const rounds = Math.max(0, ...judges.map((each) => each.length));
  const { done, skipped } = await roundsFrom(0, rounds, judges, reported, input, []);
  const verdicts = reported.map((each, index) => verdictOf(each, index, done));
  return { refutations: done, verdicts, skipped };
}

async function roundsFrom(
  round: number,
  rounds: number,
  judges: number[][],
  reported: readonly Reported[],
  input: PanelRefuteInput,
  done: PanelRefutation[],
): Promise<{ done: PanelRefutation[]; skipped?: { attempts: number; reason: string } }> {
  if (round >= rounds) return { done };
  const due = judges.flatMap((members, finding) =>
    members[round] === undefined ? [] : [{ member: members[round], finding }],
  );
  const stop = round > 0 ? input.allows(roundCost(done, due.length)) : undefined;
  if (stop) return { done, skipped: { attempts: rounds - round, reason: stop } };
  const ran = await Promise.all(
    due.map(async ({ member, finding }) => ({
      member,
      finding,
      refutation: await refute((reported[finding] as Reported).finding, {
        ...input,
        refuter: input.panel[member] as Agent,
      }),
    })),
  );
  return roundsFrom(round + 1, rounds, judges, reported, input, [...done, ...ran]);
}

function verdictOf(each: Reported, index: number, done: PanelRefutation[]): PanelVerdict {
  const votes: MemberVerdict[] = done
    .filter((refutation) => refutation.finding === index)
    .map(({ refutation }) => refutation.verdict);
  return panelVerdict([...votes, ...(each.reporters.length > 1 ? ['confirmed' as const] : [])]);
}

/** What the earlier rounds spent and another one is expected to: each call as costly as the costliest. */
function roundCost(done: PanelRefutation[], calls: number): Spent {
  const costs = done.flatMap(({ refutation }) => refutation.runs.map(costOf));
  const spent = costs.reduce((sum, cost) => sum + cost, 0);
  return { calls: costs.length + calls, costUsd: spent + calls * Math.max(0, ...costs) };
}

function costOf(run: AgentRun): number {
  return run.usage.costUsd ?? 0;
}

/** The members whose candidates hold each merged finding. */
export function reportersOf(merged: readonly ModelFinding[], lists: ModelFinding[][]): Reported[] {
  const keyOf = (finding: ModelFinding) => reviewFindingFingerprint(finding.path, finding.title);
  return merged.map((finding) => ({
    finding,
    reporters: lists.flatMap((list, member) =>
      list.some((other) => keyOf(other) === keyOf(finding)) ? [member] : [],
    ),
  }));
}
