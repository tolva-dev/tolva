import { noArtifacts, type ArtifactSource, type CiArtifactContext } from '@tolva/core';
import { circleciApi, type CircleciApi } from './api.ts';
import { artifactsByPipeline, type StoredArtifact } from './pipelines.ts';
import { projectOf, tokenOf } from './project.ts';

/**
 * The commit's CI contract artifacts: files a job stored under the artifact's name, such as
 * `tolva-coverage/lcov.info`, from the newest pipeline of the commit that stored any.
 */
export function artifacts(context: CiArtifactContext): ArtifactSource {
  const project = projectOf(context);
  if (!project) return noArtifacts;
  const api = circleciApi(tokenOf(context), context.fetch);
  let listing: Promise<StoredArtifact[][]> | undefined;
  return {
    get: async (name) => {
      listing ??= artifactsByPipeline(api, project, context.sha);
      const stored = (await listing)
        .map((files) => under(files, name))
        .find((files) => files.length);
      return stored ? download(api, stored, name) : undefined;
    },
  };
}

function under(files: StoredArtifact[], name: string): StoredArtifact[] {
  return files.filter((file) => file.path.startsWith(`${name}/`));
}

async function download(api: CircleciApi, files: StoredArtifact[], name: string) {
  const contents = await Promise.all(files.map((file) => api.bytes(file.url)));
  const decoder = new TextDecoder();
  const keys = keysOf(files, name);
  return new Map(files.map((_, index) => [keys[index] ?? '', decoder.decode(contents[index])]));
}

/** Paths below the artifact's name; a path two jobs or nodes both stored is kept per job and node. */
function keysOf(files: StoredArtifact[], name: string): string[] {
  const paths = files.map((file) => file.path.slice(name.length + 1));
  const shared = (path: string) => paths.filter((each) => each === path).length > 1;
  return files.map((file, index) => {
    const path = paths[index] ?? '';
    return shared(path) ? `${file.job}.${file.node_index}/${path}` : path;
  });
}
