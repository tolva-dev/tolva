import { mkdir, rm, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProcessOutput } from '@tolva/agents';
import { fingerprint, redactOutput, type RunOutput, type RuntimeSide } from '@tolva/core';
import { copyDeclared } from './files.ts';
import { writeStdout, writeWritten } from './outputs.ts';
import { cappedStream } from './streams.ts';
import { writeFileAtomic } from '../storage/atomic.ts';

/** One run of a claim case, smoke check, or differential check on one side, to keep. */
export interface Recording {
  method: 'claim' | 'smoke' | 'differential';
  /** What names the run in its method: the claim, the check, the check and its input. */
  name: string;
  side: RuntimeSide;
  command: string;
  output: ProcessOutput;
  /** The worktree it ran in, which `files` are read from. */
  tree: string;
  files: readonly string[];
  /** What a differential check wrote to `{out}`, by relative path: text or bytes. */
  written?: Readonly<Record<string, RunOutput>>;
}

/** Keeps a run's output, returning where it went relative to the recordings directory. */
export interface Recorder {
  keep(recording: Recording): Promise<string | undefined>;
}

/** What the recordings of one verification belong to. */
export interface RecordingScope {
  repo: string;
  subject: string;
  version: string;
}

/**
 * A recorder writing under `root`: stdout and stderr capped and redacted, the files the run
 * declared, and what ran. Owner-only permissions, as the run log has. A failure to write loses
 * the recording, never the result.
 */
export function createRecorder(
  root: string,
  scope: RecordingScope,
  env: Record<string, string | undefined>,
): Recorder {
  return {
    keep: async (recording) => {
      const id = recordingId(scope, recording);
      return write(join(root, id), recording, env)
        .then(() => touch(join(root, ...id.split('/').slice(0, 4))))
        .then(
          () => id,
          () => undefined,
        );
    },
  };
}

/** Pure: `<repo>/<subject>/<version>/<method>-<name>-<digest>/<side>`, safe as a path. */
export function recordingId(scope: RecordingScope, recording: Recording): string {
  const { method, name, side } = recording;
  const run = `${method}-${slug(name)}-${fingerprint(method, name).slice(0, 8)}`;
  const subject = scope.subject.replace('/', '-');
  return [scope.repo, subject, scope.version.slice(0, 12), run, side].join('/');
}

async function write(dir: string, recording: Recording, env: Record<string, string | undefined>) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const { output, command } = recording;
  const run = { command, exitCode: output.exitCode, timedOut: output.timedOut };
  const copied = await copyDeclared(recording.tree, recording.files, join(dir, 'files'));
  const written = recording.written ? await writeWritten(dir, recording.written, env) : [];
  const stdout = await writeStdout(dir, output, env);
  const listed = { stdout, files: copied, ...(recording.written && { written }) };
  await Promise.all([
    writePrivate(join(dir, 'stderr.txt'), cappedStream(redactOutput(output.stderr, env))),
    writePrivate(join(dir, 'run.json'), `${JSON.stringify({ ...run, ...listed }, null, 2)}\n`),
  ]);
}

/** Retention goes by the verification's directory, so each recording keeps it fresh. */
function touch(dir: string): Promise<void> {
  const now = new Date();
  return utimes(dir, now, now);
}

function writePrivate(path: string, content: string): Promise<void> {
  return writeFileAtomic(path, content, { mode: 0o600 });
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
      .replace(/-$/, '') || 'run'
  );
}
