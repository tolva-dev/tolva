import { bundleMeasured, toolLabel, type ToolRequirement, type ToolSource } from '@tolva/core';
import type { GitTree } from '../git/tree.ts';
import { readsHistory } from '../tools/output.ts';
import { entryPath } from './bundle-entries.ts';
import type { Bundle } from './bundle.ts';

export interface BundledTools {
  bundle: Promise<Bundle | undefined>;
  /**
   * Whether a tool the bundle ran counts as available although it is not installed here. Only when
   * nothing measured beside it runs without the bundle, or the two sides would see different tools.
   */
  trusted: boolean;
}

/** No bundle: passed where a revision must not pick up `--bundle`, which measured another one. */
export const noBundle: BundledTools = { bundle: Promise.resolve(undefined), trusted: false };

/** Tool runs from a bundle of the same tree (or commit), the other source's runs otherwise. */
export function bundledTools(inner: ToolSource, given: BundledTools, tree: GitTree): ToolSource {
  let at: Promise<{ commit: string; tree: string }> | undefined;
  const here = () =>
    (at ??= Promise.all([tree.commit(), tree.hash()]).then(([c, t]) => ({ commit: c, tree: t })));
  const measuredHere = async (tool: ToolRequirement) => {
    const bundle = await given.bundle;
    return bundle && bundleMeasured(bundle.manifest, await here(), readsHistory(tool))
      ? bundle
      : undefined;
  };
  const bundled = async (tool: ToolRequirement) =>
    (await measuredHere(tool))?.outputs.get(entryPath(tool))?.output;
  const ranThere = async (tool: ToolRequirement) =>
    [...((await measuredHere(tool))?.outputs.values() ?? [])].some(
      (entry) => entry.label === toolLabel(tool),
    );
  return {
    ...inner,
    missing: async (tool) =>
      given.trusted && (await ranThere(tool)) ? undefined : inner.missing(tool),
    run: async (tool) => (await bundled(tool)) ?? inner.run(tool),
  };
}
