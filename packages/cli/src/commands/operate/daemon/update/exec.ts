import { execFile } from 'node:child_process';

/** Runs a program to its end and gives its stdout; rejects with its stderr when it fails. */
export type Exec = (file: string, args: readonly string[], cwd: string) => Promise<string>;

const maxBuffer = 64 * 1024 * 1024;

export const execText: Exec = (file, args, cwd) =>
  new Promise((resolve, reject) => {
    execFile(file, [...args], { cwd, maxBuffer, encoding: 'utf8' }, (error, stdout, stderr) => {
      if (!error) return resolve(stdout);
      const detail = stderr.trim().split('\n').slice(-5).join('\n');
      reject(new Error(`${[file, ...args].join(' ')} failed: ${detail || error.message}`));
    });
  });
