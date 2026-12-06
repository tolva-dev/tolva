import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { ProcessOutput } from '@tolva/agents';
import { decodedOutput, isInsidePath, redactOutput, type RunOutput } from '@tolva/core';
import { maxFileBytes, type CopiedFile } from './files.ts';
import { cappedStream } from './streams.ts';
import { writeFileAtomic } from '../storage/atomic.ts';

type Env = Record<string, string | undefined>;

/** stdout as `stdout.txt` when it is text, else its bytes as `stdout.bin`. */
export async function writeStdout(dir: string, output: ProcessOutput, env: Env): Promise<string> {
  const stdout = output.stdoutBytes ? decodedOutput(output.stdoutBytes) : output.stdout;
  const name = typeof stdout === 'string' ? 'stdout.txt' : 'stdout.bin';
  const written = await writeOutput(join(dir, name), stdout, env);
  return written ? name : `${name} (larger than ${maxFileBytes} bytes, not kept)`;
}

/**
 * What a check wrote to `{out}`, under `out/` at the same paths: text capped and redacted like a
 * stream, bytes as they are (secret values masked) up to the file cap.
 */
export function writeWritten(
  dir: string,
  written: Readonly<Record<string, RunOutput>>,
  env: Env,
): Promise<CopiedFile[]> {
  return Promise.all(
    Object.entries(written).map(async ([path, output]): Promise<CopiedFile> => {
      if (!isInsidePath(path)) return { path, skipped: 'outside the output directory' };
      const kept = await writeOutput(join(dir, 'out', path), output, env);
      return kept
        ? { path, kept: `out/${path}` }
        : { path, skipped: `larger than ${maxFileBytes} bytes` };
    }),
  );
}

async function writeOutput(path: string, output: RunOutput, env: Env): Promise<boolean> {
  if (typeof output !== 'string' && output.length > maxFileBytes) return false;
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const content =
    typeof output === 'string'
      ? cappedStream(redactOutput(output, env))
      : redactedBytes(output, env);
  await writeFileAtomic(path, content, { mode: 0o600 });
  return true;
}

/** Bytes with each secret-like value's UTF-8 bytes masked, as `redactOutput` masks text. */
export function redactedBytes(bytes: Uint8Array, env: Env): Buffer {
  const masked = Buffer.from('***');
  return secretBuffers(env).reduce(
    (out, secret) => replaceAll(out, secret, masked),
    Buffer.from(bytes),
  );
}

/** The values `redactOutput` masks, longest first, as bytes. */
function secretBuffers(env: Env): Buffer[] {
  return Object.entries(env)
    .filter(([name, value]) => value && redactOutput(value, { [name]: value }) !== value)
    .map(([, value]) => Buffer.from(value ?? ''))
    .toSorted((a, b) => b.length - a.length);
}

function replaceAll(bytes: Buffer, secret: Buffer, mask: Buffer): Buffer {
  const at = bytes.indexOf(secret);
  if (at < 0) return bytes;
  const rest = replaceAll(bytes.subarray(at + secret.length), secret, mask);
  return Buffer.concat([bytes.subarray(0, at), mask, rest]);
}
