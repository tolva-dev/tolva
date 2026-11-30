import type { CircleciApi } from './api.ts';

/** One stored file of a job, as the artifacts endpoint lists it. */
export interface StoredArtifact {
  path: string;
  url: string;
  node_index: number;
  job: number;
}

interface Page<Item> {
  items: Item[];
  next_page_token: string | null;
}

interface Pipeline {
  id: string;
  vcs?: { revision?: string };
}

/** Pipeline pages searched for a commit, newest first; older commits are not looked up. */
const maxPages = 5;

/** The stored artifacts of every pipeline of the commit, newest pipeline first. */
export async function artifactsByPipeline(
  api: CircleciApi,
  project: string,
  sha: string,
): Promise<StoredArtifact[][]> {
  const pipelines = await pipelinesFor(api, project, sha);
  return Promise.all(pipelines.map((pipeline) => pipelineArtifacts(api, project, pipeline.id)));
}

async function pipelinesFor(
  api: CircleciApi,
  project: string,
  sha: string,
  page: { token?: string; index: number } = { index: 0 },
): Promise<Pipeline[]> {
  const query = page.token ? `?page-token=${encodeURIComponent(page.token)}` : '';
  const listed = await api.json<Page<Pipeline>>(`/project/${project}/pipeline${query}`);
  const matching = listed.items.filter((pipeline) => pipeline.vcs?.revision === sha);
  const next = listed.next_page_token;
  if (matching.length > 0 || !next || page.index + 1 >= maxPages) return matching;
  return pipelinesFor(api, project, sha, { token: next, index: page.index + 1 });
}

async function pipelineArtifacts(api: CircleciApi, project: string, pipeline: string) {
  const workflows = await api.json<Page<{ id: string }>>(`/pipeline/${pipeline}/workflow`);
  const jobs = await Promise.all(workflows.items.map((workflow) => jobNumbers(api, workflow.id)));
  const stored = await Promise.all(jobs.flat().map((job) => jobArtifacts(api, project, job)));
  return stored.flat();
}

async function jobNumbers(api: CircleciApi, workflow: string): Promise<number[]> {
  const jobs = await api.json<Page<{ job_number?: number }>>(`/workflow/${workflow}/job`);
  return jobs.items.flatMap((job) => (job.job_number === undefined ? [] : [job.job_number]));
}

async function jobArtifacts(api: CircleciApi, project: string, job: number) {
  const listed = await api.json<Page<Omit<StoredArtifact, 'job'>>>(
    `/project/${project}/${job}/artifacts`,
  );
  return listed.items.map((artifact) => ({ ...artifact, job }));
}
