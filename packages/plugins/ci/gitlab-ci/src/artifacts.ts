import {
  noArtifacts,
  type ArtifactSource,
  type CiArtifactContext,
  type ForgeApi,
} from '@tolva/core';
import { unzip } from '@tolva/plugin';

interface Pipeline {
  id: number;
  status: string;
}

interface Job {
  id: number;
  artifacts_file?: { filename: string } | null;
}

const finished = new Set(['success', 'failed', 'canceled', 'skipped']);

/**
 * The commit's CI contract artifacts, read through the GitLab forge's API: files a job kept under
 * the artifact's name, such as `tolva-coverage/lcov.info`, from the newest finished pipeline that
 * kept any. Each job's archive is downloaded at most once.
 */
export function artifacts({ sha, forge }: CiArtifactContext): ArtifactSource {
  if (forge?.forge !== 'gitlab') return noArtifacts;
  let archives: Promise<Map<string, Uint8Array>[][]> | undefined;
  return {
    get: async (name) => {
      archives ??= archivesByPipeline(forge, sha);
      const found = (await archives).map((jobs) => under(jobs, name)).find((files) => files.size);
      return found;
    },
  };
}

async function archivesByPipeline(api: ForgeApi, sha: string) {
  const pipelines = await api.json<Pipeline[]>(
    `/pipelines?sha=${sha}&order_by=id&sort=desc&per_page=20`,
  );
  const done = pipelines.filter((pipeline) => finished.has(pipeline.status));
  return Promise.all(done.map((pipeline) => jobArchives(api, pipeline.id)));
}

async function jobArchives(api: ForgeApi, pipeline: number) {
  const jobs = await api.json<Job[]>(`/pipelines/${pipeline}/jobs?per_page=100`);
  const kept = jobs.filter((job) => job.artifacts_file);
  return Promise.all(kept.map(async (job) => unzip(await api.bytes(`/jobs/${job.id}/artifacts`))));
}

/** The files below `<name>/` in the jobs' archives, as text, by their path below it. */
function under(jobs: Map<string, Uint8Array>[], name: string): Map<string, string> {
  const decoder = new TextDecoder();
  const prefix = `${name}/`;
  return new Map(
    jobs.flatMap((files) =>
      [...files.entries()]
        .filter(([path]) => path.startsWith(prefix) && path.length > prefix.length)
        .map(([path, data]): [string, string] => [path.slice(prefix.length), decoder.decode(data)]),
    ),
  );
}
