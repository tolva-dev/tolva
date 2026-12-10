import type { Request } from './client.ts';

/** Full commit hashes, which pull requests name only by their first twelve characters. */
export type Commits = (hash: string) => Promise<string>;

/** Resolves abbreviated hashes once each; a full hash is its own answer. */
export function commits(request: Request): Commits {
  const known = new Map<string, Promise<string>>();
  return (hash) => {
    if (hash.length === 40 || hash === '') return Promise.resolve(hash);
    const found = known.get(hash) ?? fullHash(request, hash);
    known.set(hash, found);
    return found;
  };
}

async function fullHash(request: Request, hash: string): Promise<string> {
  return (await request<{ hash: string }>('GET', `/commit/${hash}?fields=hash`)).hash;
}
