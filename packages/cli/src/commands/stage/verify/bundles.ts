import { bundleArtifact, type ArtifactSource } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { artifactsFrom } from '../../../runtime/forge/artifacts.ts';
import { ciArtifacts, ciRunning } from '../../../runtime/forge/ci-artifacts.ts';
import { bundleOfFiles, type Bundle } from '../../../runtime/measure/bundle.ts';
import type { BundledTools } from '../../../runtime/measure/bundled-tools.ts';
import {
  assertBundleOf,
  bundleArtifactSource,
  bundleOption,
} from '../../../runtime/measure/option.ts';
import { awaitedBundle, type BaseRun, type Baseline } from './base-bundle.ts';
import { secondsOption } from './seconds.ts';

/** The head's CI contract artifacts: `--bundle`, `--artifacts`, or the head's CI artifacts. */
export async function headArtifacts(
  ctx: CommandContext,
  forge: ForgeView,
  head: string,
): Promise<ArtifactSource> {
  await assertBundleOf(ctx, head);
  const bundled = await bundleArtifactSource(ctx);
  if (bundled) return bundled;
  const local = ctx.values.artifacts;
  return typeof local === 'string' ? artifactsFrom(ctx.cwd, local) : ciArtifacts(ctx, forge, head);
}

/**
 * With `--bundle`, the head's bundle and the base's: the bundle the base's CI recorded (the record
 * job on the default branch uploads it), waiting up to `--base-wait` seconds while the base's run is
 * unfinished, or none, so the base is measured here. The head's tools count as available only when
 * the base has a bundle too, or the two sides would differ. `baseline` says which it was.
 */
export interface ChangeBundles {
  headBundle?: BundledTools;
  baseBundle?: BundledTools;
  baseline?: Baseline;
}

const defaultBaseWait = 600;

export async function changeBundles(
  ctx: CommandContext,
  forge: ForgeView,
  base: string,
): Promise<ChangeBundles> {
  const head = bundleOption(ctx);
  if (!head) return { baseline: { source: 'none', reason: 'no-bundle-option', waited: 0 } };
  const wait = secondsOption(ctx.values['base-wait'], '--base-wait', defaultBaseWait);
  const { bundle, baseline } = await awaitedBundle(baseRun(ctx, forge, base), wait);
  if (!bundle) return { headBundle: { bundle: head, trusted: false }, baseline };
  const baseBundle = { bundle: Promise.resolve(bundle), trusted: true };
  return { headBundle: { bundle: head, trusted: true }, baseBundle, baseline };
}

function baseRun(ctx: CommandContext, forge: ForgeView, base: string): BaseRun {
  return {
    find: () => recordedBundle(ctx, forge, base),
    running: () => ciRunning(ctx, forge, base),
  };
}

async function recordedBundle(
  ctx: CommandContext,
  forge: ForgeView,
  base: string,
): Promise<Bundle | undefined> {
  const files = await (
    await ciArtifacts(ctx, forge, base)
  )
    .get(bundleArtifact)
    .catch(() => undefined);
  const bundle = files && bundleOfFiles(files);
  return bundle?.manifest.commit === base ? bundle : undefined;
}
