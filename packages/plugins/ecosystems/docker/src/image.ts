/** An image reference as a Dockerfile writes it: `ghcr.io/owner/app:1.2@sha256:…`. */
export interface ImageRef {
  name: string;
  tag?: string;
  digest?: string;
}

/** Where an image's manifests live, and the anonymous token endpoint, if the registry needs one. */
export interface Repository {
  registry: string;
  path: string;
  tokenUrl?: string;
}

/** Splits a reference into its name, tag, and digest. */
export function parseImage(text: string): ImageRef {
  const [rest = '', digest] = text.split('@');
  const colon = rest.lastIndexOf(':');
  const tagged = colon > rest.lastIndexOf('/');
  return {
    name: tagged ? rest.slice(0, colon) : rest,
    ...(tagged ? { tag: rest.slice(colon + 1) } : {}),
    ...(digest ? { digest } : {}),
  };
}

/** A reference's version: `tag`, `tag@digest`, or the digest alone; untagged means `latest`. */
export function versionOf({ tag, digest }: ImageRef): string {
  if (!digest) return tag ?? 'latest';
  return tag ? `${tag}@${digest}` : digest;
}

/** What a manifest is fetched by: the digest when the version pins one, else the tag. */
export function manifestRef(version: string): string {
  return version.split('@')[1] ?? version;
}

const hubNames = new Set(['docker.io', 'index.docker.io', 'registry-1.docker.io']);

/** The registry and repository path of an image name; Docker Hub when no registry is named. */
export function repositoryOf(name: string): Repository {
  const [first = '', ...rest] = name.split('/');
  const named = rest.length > 0 && (/[.:]/.test(first) || first === 'localhost');
  if (named && !hubNames.has(first)) return otherRegistry(first, rest.join('/'));
  const path = named ? rest.join('/') : name;
  return dockerHub(path.includes('/') ? path : `library/${path}`);
}

function dockerHub(path: string): Repository {
  const scope = `repository:${path}:pull`;
  const tokenUrl = `https://auth.docker.io/token?service=registry.docker.io&scope=${scope}`;
  return { registry: 'registry-1.docker.io', path, tokenUrl };
}

function otherRegistry(registry: string, path: string): Repository {
  if (registry !== 'ghcr.io') return { registry, path };
  return {
    registry,
    path,
    tokenUrl: `https://ghcr.io/token?service=ghcr.io&scope=repository:${path}:pull`,
  };
}
