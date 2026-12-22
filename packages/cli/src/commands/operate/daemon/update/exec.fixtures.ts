import type { Exec } from './exec.ts';

/** An exec that answers each command line from a table, records every call, and fails the rest. */
export function fakeExec(answers: Record<string, string | Error>) {
  const calls: string[] = [];
  const exec: Exec = async (file, args) => {
    const line = [file, ...args].join(' ');
    calls.push(line);
    const answer = answers[line];
    if (answer === undefined) throw new Error(`unexpected: ${line}`);
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { exec, calls };
}
