import type { FileSystem, Provider, ToolRequirement } from '@tolva/plugin';
import { crateLine } from './cargo-manifest.ts';
import type { UnusedItem } from './knip.ts';

/**
 * cargo-machete at a pinned version over the checkout (`cargo install cargo-machete --version
 * 0.10.1 --locked`). It searches sources for each crate in `[dependencies]` and runs nothing from
 * the repository; without `--with-metadata` it does not call cargo either.
 */
export const cargoMacheteTool: ToolRequirement = {
  name: 'cargo-machete',
  version: '0.10.1',
  releases: { registry: 'crates', name: 'cargo-machete' },
  launcher: 'binary',
  run: ['--json', '{root}'],
};

/** Unused crates by the Cargo.toml that declares them, with the line, as `dependency` items. */
export const cargoMachete: Provider<UnusedItem[]> = {
  id: 'cargo-machete',
  appliesTo: (facts) => facts.languages.includes('rust'),
  requires: { tools: [cargoMacheteTool] },
  run: async ({ tools, fs }) => {
    const output = await tools.run(cargoMacheteTool);
    if (output.exitCode > 1) throw new Error(`cargo-machete exited with ${output.exitCode}`);
    return located(parseMacheteJson(output.stdout), fs);
  },
};

/** The crates of `cargo-machete --json`: each manifest with the dependencies it found unused. */
export function parseMacheteJson(text: string): UnusedItem[] {
  const parsed = JSON.parse(text) as { crates?: { manifest_path?: unknown; unused?: unknown }[] };
  return (parsed.crates ?? []).flatMap((crate) =>
    namesOf(crate.unused).map((name) => ({
      kind: 'dependency' as const,
      path: String(crate.manifest_path ?? ''),
      name,
    })),
  );
}

async function located(items: UnusedItem[], fs: FileSystem): Promise<UnusedItem[]> {
  const paths = [...new Set(items.map((item) => item.path))];
  const texts = new Map(
    await Promise.all(paths.map(async (path) => [path, await fs.read(path)] as const)),
  );
  return items.map((item) => {
    const line = crateLine(texts.get(item.path) ?? '', item.name);
    return line === undefined ? item : { ...item, line };
  });
}

function namesOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((name) => typeof name === 'string') : [];
}
