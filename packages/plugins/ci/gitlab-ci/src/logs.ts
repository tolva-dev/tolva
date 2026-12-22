import { jobsOfChecks } from '@tolva/plugin';
import type { CiJobLog, CiLogContext, CiLogStep, ForgeApi } from '@tolva/core';

interface Pipeline {
  id: number;
  status: string;
}

interface Job {
  id: number;
  name: string;
  web_url?: string;
}

/**
 * The traces of the failing jobs behind the failing checks, read through the GitLab forge's API:
 * every job reports as a commit status of its name, and the newest finished pipeline's is taken.
 */
export async function failedLogs({ sha, forge, checks }: CiLogContext): Promise<CiJobLog[]> {
  if (forge?.forge !== 'gitlab' || checks.length === 0) return [];
  const path = `/pipelines?sha=${sha}&order_by=id&sort=desc&per_page=20`;
  const pipelines = (await forge.json<Pipeline[]>(path)).filter(
    (each) => each.status !== 'running',
  );
  const jobs = (await Promise.all(pipelines.map((each) => failedJobs(forge, each.id)))).flat();
  return Promise.all(jobsOfChecks(jobs, checks).map((job) => trace(forge, job)));
}

function failedJobs(api: ForgeApi, pipeline: number): Promise<Job[]> {
  return api.json<Job[]>(`/pipelines/${pipeline}/jobs?scope[]=failed&per_page=100`);
}

async function trace(api: ForgeApi, job: Job): Promise<CiJobLog> {
  const text = new TextDecoder().decode(await api.bytes(`/jobs/${job.id}/trace`));
  return {
    check: job.name,
    job: String(job.id),
    ...(job.web_url && { url: job.web_url }),
    steps: failingSection(text),
    text,
  };
}

const sectionStart = /section_start:\d+:([\w.-]+)/;

/** The section the job failed in: the last one started before GitLab's `ERROR: Job failed`. */
export function failingSection(text: string): CiLogStep[] {
  const lines = text.split('\n');
  const failed = lines.findIndex((line) => line.includes('ERROR: Job failed'));
  const start = lines.findLastIndex((line, index) => index < failed && sectionStart.test(line));
  if (failed < 0 || start < 0) return [];
  const name = sectionStart.exec(lines[start] ?? '')?.[1] ?? '';
  const ended = lines.findIndex(
    (line, index) => index > start && line.includes(`section_end:`) && line.includes(`:${name}`),
  );
  return [{ name, lines: { start: start + 1, end: (ended < 0 ? failed : ended) + 1 } }];
}
