type Dependency = string | { name?: string };

interface Manifest {
  dependencies?: Dependency[];
  features?: Record<string, { dependencies?: Dependency[] }>;
  overrides?: { name?: string }[];
}

/** The ports a vcpkg.json manifest depends on, in its features and overrides too; none when it is not JSON. */
export function manifestPorts(text: string | undefined): string[] {
  const manifest = parsed(text);
  const listed = [
    ...(manifest.dependencies ?? []),
    ...Object.values(manifest.features ?? {}).flatMap((feature) => feature.dependencies ?? []),
    ...(manifest.overrides ?? []),
  ];
  const names = listed.flatMap((each) => {
    const name = typeof each === 'string' ? each : each.name;
    return name ? [name] : [];
  });
  return [...new Set(names)];
}

function parsed(text: string | undefined): Manifest {
  try {
    const value: unknown = JSON.parse(text ?? '');
    return typeof value === 'object' && value !== null ? (value as Manifest) : {};
  } catch {
    return {};
  }
}
