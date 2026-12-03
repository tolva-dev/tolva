import type { ProcessOutput } from '@tolva/agents';
import type { RuntimeSide } from '@tolva/core';
import type { Recorder, Recording } from '../../../../runtime/recordings/recorder.ts';

/** What names one run in its recording. */
export type NamedRun = Pick<Recording, 'method' | 'name' | 'command'> & {
  files?: readonly string[];
  written?: NonNullable<Recording['written']>;
};

/** Keeps one run's output and says where; undefined when nothing records or it failed. */
export type Keep = (run: NamedRun, output: ProcessOutput) => Promise<string | undefined>;

/** The runs on one side, in one worktree, kept by the recorder; nothing without one. */
export function keeper(
  recorder: Recorder | undefined,
  side: RuntimeSide,
  tree: string,
): Keep | undefined {
  if (!recorder) return undefined;
  return (run, output) => recorder.keep({ ...run, files: run.files ?? [], side, tree, output });
}

/** A result with where its output was kept, when it was. */
export function withRecording<T extends object>(result: T, recording: string | undefined): T {
  return recording === undefined ? result : { ...result, recording };
}
