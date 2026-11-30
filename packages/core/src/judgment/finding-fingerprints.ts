import { fingerprint } from '../signals/fingerprint.ts';

/** A model finding's fingerprint: its path and its title, lowercased with whitespace collapsed. */
export function reviewFindingFingerprint(path: string, title: string): string {
  return fingerprint('review/finding', path, title.toLowerCase().replace(/\s+/g, ' ').trim());
}

/** A transition finding's fingerprint, namespaced by its kind: the path, or no part at all. */
export function transitionFingerprint(kind: string, path: string | undefined): string {
  return fingerprint(kind, ...(path ? [path] : []));
}
