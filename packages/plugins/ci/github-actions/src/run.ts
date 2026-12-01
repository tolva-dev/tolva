import { appendFile, readFile } from 'node:fs/promises';
import type { CiEnv, CiEvent, FileSystem } from '@tolva/core';
import { workflowGlob } from './workflows.ts';

export async function detect(fs: FileSystem): Promise<boolean> {
  return (await fs.glob(workflowGlob)).length > 0;
}

/** The pull request of the event that triggered the run, from `GITHUB_EVENT_PATH`. */
export async function event(env: CiEnv): Promise<CiEvent | undefined> {
  if (!env.GITHUB_EVENT_PATH) return undefined;
  const payload = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8')) as {
    pull_request?: { number?: number };
  };
  const pull = payload.pull_request?.number;
  return pull === undefined ? {} : { pull };
}

/** Appends to the job summary at `GITHUB_STEP_SUMMARY`. */
export async function summary(env: CiEnv, markdown: string): Promise<void> {
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}
