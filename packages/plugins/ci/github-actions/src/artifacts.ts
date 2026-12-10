import {
  noArtifacts,
  type ArtifactSource,
  type CiArtifactContext,
  type ForgeApi,
} from '@tolva/core';
import { unzip } from '@tolva/plugin';

interface Run {
  id: number;
  status: string;
}

interface Artifact {
  id: number;
  name: string;
  expired: boolean;
}

/** Artifacts of the commit's completed workflow runs, read through the GitHub forge's API. */
export function artifacts({ sha, forge }: CiArtifactContext): ArtifactSource {
  if (forge?.forge !== 'github') return noArtifacts;
  return { get: (name) => artifactFor(forge, sha, name) };
}

/** Whether a workflow run of the commit is queued or in progress, so its artifacts may still come. */
export async function running({ sha, forge }: CiArtifactContext): Promise<boolean> {
  if (forge?.forge !== 'github') return false;
  return (await runsOf(forge, sha)).some((run) => run.status !== 'completed');
}

/** The commit's workflow runs, newest first. */
export async function runsOf(api: ForgeApi, sha: string): Promise<Run[]> {
  const path = `/actions/runs?head_sha=${sha}&per_page=20`;
  return (await api.json<{ workflow_runs: Run[] }>(path)).workflow_runs;
}

async function artifactFor(api: ForgeApi, sha: string, name: string) {
  const runs = await runsOf(api, sha);
  for (const run of runs.filter((each) => each.status === 'completed')) {
    const listed = await api.json<{ artifacts: Artifact[] }>(
      `/actions/runs/${run.id}/artifacts?per_page=100`,
    );
    const artifact = listed.artifacts.find((each) => each.name === name && !each.expired);
    if (artifact) return textFiles(unzip(await api.bytes(`/actions/artifacts/${artifact.id}/zip`)));
  }
  return undefined;
}

function textFiles(files: Map<string, Uint8Array>): Map<string, string> {
  const decoder = new TextDecoder();
  return new Map([...files.entries()].map(([path, data]) => [path, decoder.decode(data)]));
}
