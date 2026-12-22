import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import type { Launch } from './launch.ts';
import { sha256Of } from './sha256.ts';

/** Starts `name` from the PATH, with the SHA-256 of the executable the PATH finds first. */
export async function pathLaunch(name: string, env: Record<string, string>): Promise<Launch> {
  const found = await onPath(name, env);
  const sha256 = found === undefined ? undefined : await sha256Of(found);
  return { command: name, prefix: [], ...(sha256 !== undefined && { sha256 }) };
}

/** The first executable file named `name` (or `name.exe` on Windows) in the PATH's directories. */
export async function onPath(name: string, env: Record<string, string>) {
  const names = process.platform === 'win32' ? [`${name}.exe`, name] : [name];
  const candidates = (env.PATH ?? '')
    .split(delimiter)
    .filter((dir) => dir !== '')
    .flatMap((dir) => names.map((each) => join(dir, each)));
  const executable = await Promise.all(candidates.map(isExecutable));
  return candidates.find((_, index) => executable[index]);
}

async function isExecutable(path: string): Promise<boolean> {
  return access(path, constants.X_OK).then(
    () => true,
    () => false,
  );
}
