import type { Download, Request } from './client.ts';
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

export async function artifactFor(request: Request, download: Download, sha: string, name: string) {
  const { workflow_runs: runs } = await request<{ workflow_runs: Run[] }>(
    'GET',
    `/actions/runs?head_sha=${sha}&per_page=20`,
  );
  for (const run of runs.filter((each) => each.status === 'completed')) {
    const { artifacts } = await request<{ artifacts: Artifact[] }>(
      'GET',
      `/actions/runs/${run.id}/artifacts?per_page=100`,
    );
    const artifact = artifacts.find((each) => each.name === name && !each.expired);
    if (artifact) return textFiles(unzip(await download(`/actions/artifacts/${artifact.id}/zip`)));
  }
  return undefined;
}

function textFiles(files: Map<string, Uint8Array>): Map<string, string> {
  const decoder = new TextDecoder();
  return new Map([...files.entries()].map(([path, data]) => [path, decoder.decode(data)]));
}
