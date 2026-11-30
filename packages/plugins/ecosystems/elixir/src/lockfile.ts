import type { Locked } from '@tolva/plugin';

const hexPackage = /^\s*"([^"]+)": \{:hex, :[\w]+, "([^"]+)"/gm;

/** Hex packages of a mix.lock; git and path deps carry no version. */
export function mixPackages(text: string): Locked[] {
  return [...text.matchAll(hexPackage)].map(([, name = '', version = '']) => ({ name, version }));
}
