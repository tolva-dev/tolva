import { git } from './git.ts';

let batchNul: Promise<boolean> | undefined;

/** Whether this machine's git takes NUL-terminated `cat-file --batch -z` input (2.41 and later). */
export function batchTakesNul(): Promise<boolean> {
  batchNul ??= git(process.cwd(), ['--version']).then(atLeast241, () => false);
  return batchNul;
}

/** Whether `git version X.Y...` names 2.41 or later. */
export function atLeast241(output: string): boolean {
  const [major = 0, minor = 0] = (/(\d+)\.(\d+)/.exec(output) ?? []).slice(1).map(Number);
  return major > 2 || (major === 2 && minor >= 41);
}
