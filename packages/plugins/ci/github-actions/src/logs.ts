import { jobsOfChecks } from '@tolva/plugin';
import type { CiJobLog, CiLogContext, ForgeApi } from '@tolva/core';
import { runsOf } from './artifacts.ts';
import { failingSteps } from './log-sections.ts';

interface Job {
  id: number;
  name: string;
  conclusion: string | null;
  html_url?: string;
  steps?: { name: string; conclusion: string | null }[];
}

const failed = new Set(['failure', 'timed_out']);

/**
 * The logs of the failing jobs behind the failing checks, read through the GitHub forge's API: a
 * job's check run carries the job's name, and the newest completed run's job of that name is taken.
 */
export async function failedLogs({ sha, forge, checks }: CiLogContext): Promise<CiJobLog[]> {
  if (forge?.forge !== 'github' || checks.length === 0) return [];
  const runs = (await runsOf(forge, sha)).filter((run) => run.status === 'completed');
  const jobs = (await Promise.all(runs.map((run) => failedJobs(forge, run.id)))).flat();
  return Promise.all(jobsOfChecks(jobs, checks).map((job) => jobLog(forge, job)));
}

async function failedJobs(api: ForgeApi, run: number): Promise<Job[]> {
  const path = `/actions/runs/${run}/jobs?filter=latest&per_page=100`;
  const { jobs } = await api.json<{ jobs: Job[] }>(path);
  return jobs.filter((job) => failed.has(job.conclusion ?? ''));
}

async function jobLog(api: ForgeApi, job: Job): Promise<CiJobLog> {
  const text = new TextDecoder().decode(await api.bytes(`/actions/jobs/${job.id}/logs`));
  const names = (job.steps ?? [])
    .filter((step) => failed.has(step.conclusion ?? ''))
    .map((step) => step.name);
  return {
    check: job.name,
    job: String(job.id),
    ...(job.html_url && { url: job.html_url }),
    steps: failingSteps(text, names),
    text,
  };
}
