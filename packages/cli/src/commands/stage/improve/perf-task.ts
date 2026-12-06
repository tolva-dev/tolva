import { buildTask, type AgentTask } from '@tolva/agents';
import type { Benchmark } from '@tolva/core';
import { findingsAttachments } from './fix-task.ts';
import type { Candidate } from './select.ts';

/** What the perf task gets as data: the benchmarks to beat, and the profile command's output. */
export interface PerfData {
  current: readonly Benchmark[];
  profile?: string | undefined;
}

/** The `fix-signals` task of one perf round: the slow benchmarks, the brief, the numbers to beat. */
export function perfTask(
  candidate: Candidate,
  revision: { repository: string; head: string },
  data: PerfData,
  budget: AgentTask['budget'] = {},
) {
  const targets = candidate.signals.map((signal) => signal.target.id);
  return buildTask('fix-signals', {
    budget,
    goal: `Make ${targets.join(', ')} faster without changing behavior (rule ${candidate.rule}).`,
    instructions: perfPrompt(),
    context: { ...revision, files: [], attachments: perfAttachments(candidate, data) },
    constraints: ['keep-behavior', 'no-test-weakening', 'no-shell'],
  });
}

function perfAttachments(candidate: Candidate, { current, profile }: PerfData) {
  const lines = current.map(
    ({ name, value, unit, stddev, samples }) =>
      `${name}: ${value} ${unit} ±${stddev} (${samples} samples)`,
  );
  return [
    ...findingsAttachments(candidate),
    { name: 'Benchmarks to beat, measured on this machine', text: lines.join('\n') },
    ...(profile ? [{ name: 'Profile of the base', text: profile }] : []),
  ];
}

function perfPrompt(): string {
  return [
    'This repository (the current directory) has slow benchmarks attached, with the numbers to beat',
    'and, when the repository declares one, a profile. Earlier rounds may already have made changes',
    'here; build on them. Make one focused change to the code the benchmarks exercise so it does',
    'less work, keeping every output and public interface the same. Do not touch tests, benchmarks,',
    'or the bench harness. Your change is benchmarked against the code before it: it is kept only',
    'when a named benchmark is faster beyond the noise and none is slower. You cannot run commands;',
    'read the code. In `result`, list the fingerprints you believe you improved as `resolved`.',
  ].join('\n');
}
