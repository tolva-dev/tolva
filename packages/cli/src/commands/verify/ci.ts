import { appendFile, readFile } from 'node:fs/promises';

type Env = Record<string, string | undefined>;

export async function pullFromEvent(env: Env): Promise<number | undefined> {
  if (!env.GITHUB_EVENT_PATH) return undefined;
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8')) as {
    pull_request?: { number?: number };
  };
  return event.pull_request?.number;
}

export async function writeSummary(env: Env, markdown: string): Promise<void> {
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}
