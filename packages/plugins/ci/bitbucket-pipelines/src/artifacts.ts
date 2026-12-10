import { noArtifacts, type ArtifactSource, type CiArtifactContext } from '@tolva/core';
import { unzip } from '@tolva/plugin';

/** The file a pipeline uploads to the repository's Downloads for a commit. */
function archiveName(sha: string): string {
  return `tolva-${sha}.zip`;
}

/**
 * The commit's CI contract artifacts, read through the Bitbucket forge's API. Pipelines keeps a
 * step's artifacts only for the steps after it, so the pipeline uploads them to the repository's
 * Downloads as one archive per commit, holding files under each artifact's name such as
 * `tolva-coverage/lcov.info`. The archive is downloaded at most once.
 */
export function artifacts({ sha, forge }: CiArtifactContext): ArtifactSource {
  if (forge?.forge !== 'bitbucket') return noArtifacts;
  let archive: Promise<Map<string, Uint8Array>> | undefined;
  return {
    get: async (name) => {
      archive ??= forge.bytes(`/downloads/${archiveName(sha)}`).then(unzip, absent);
      const files = under(await archive, name);
      return files.size ? files : undefined;
    },
  };
}

function absent(error: unknown): Map<string, Uint8Array> {
  if (/ 404\b/.test(String(error))) return new Map();
  throw error;
}

/** The files below `<name>/` in the archive, as text, by their path below it. */
function under(files: Map<string, Uint8Array>, name: string): Map<string, string> {
  const decoder = new TextDecoder();
  const prefix = `${name}/`;
  return new Map(
    [...files.entries()]
      .filter(([path]) => path.startsWith(prefix) && path.length > prefix.length)
      .map(([path, data]): [string, string] => [path.slice(prefix.length), decoder.decode(data)]),
  );
}
