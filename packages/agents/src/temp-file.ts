import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Makes a new directory whose name starts with `prefix`. */
export type TempDirFactory = (prefix: string) => Promise<string>;

let makeTempDir: TempDirFactory = (prefix) => mkdtemp(join(tmpdir(), prefix));

/** Where temporary files go: the cli passes its managed temp root, so they are cleaned up with it. */
export function useTempDirs(factory: TempDirFactory): void {
  makeTempDir = factory;
}

/**
 * Writes `content` to a file of its own for the duration of `use`, for agent CLIs that read an
 * input such as a schema or a system prompt from a path; nothing written leaves a file behind.
 */
export async function withTempFile<T>(
  name: string,
  content: string | undefined,
  use: (path?: string) => Promise<T>,
): Promise<T> {
  if (content === undefined) return use();
  const dir = await makeTempDir('agent-');
  try {
    const path = join(dir, name);
    await writeFile(path, content);
    return await use(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
