import type { Locked } from '@tolva/plugin';

interface Pin {
  identity?: string;
  package?: string;
  state?: { version?: string | null };
}

interface Resolved {
  pins?: Pin[];
  object?: { pins?: Pin[] };
}

/** Packages of a Package.resolved (format 1, 2, or 3) pinned to a version, not a branch or revision. */
export function resolvedPackages(text: string): Locked[] {
  const resolved = parsed(text);
  const pins = resolved?.pins ?? resolved?.object?.pins ?? [];
  return pins.flatMap((pin) => {
    const name = pin.identity ?? pin.package;
    const version = pin.state?.version;
    return name && version ? [{ name, version }] : [];
  });
}

function parsed(text: string): Resolved | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? (value as Resolved) : undefined;
  } catch {
    return undefined;
  }
}
