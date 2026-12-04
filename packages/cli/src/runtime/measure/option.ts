import { resolve } from 'node:path';
import { manifestFile, type ArtifactSource } from '@tolva/core';
import type { CommandContext } from '../cli/command.ts';
import { CliError } from '../cli/errors.ts';
import { artifactsFrom } from '../forge/artifacts.ts';
import { firstArtifacts } from '../forge/ci-artifacts.ts';
import { readBundleDir, type Bundle } from './bundle.ts';
import type { BundledTools } from './bundled-tools.ts';

type BundleContext = Pick<CommandContext, 'cwd' | 'values'>;

const loaded = new Map<string, Promise<Bundle | undefined>>();

/** The bundle `--bundle <dir>` names, read once per directory; undefined without the option. */
export function bundleOption(context: BundleContext): Promise<Bundle | undefined> | undefined {
  const dir = context.values.bundle;
  if (typeof dir !== 'string') return undefined;
  const path = resolve(context.cwd, dir);
  const bundle = loaded.get(path) ?? readBundleDir(path);
  loaded.set(path, bundle);
  return bundle;
}

/**
 * The artifacts of `--bundle`, then of `--artifacts` for what other jobs produced beside it (a
 * benchmark job); throws when the directory holds no bundle.
 */
export async function bundleArtifactSource(
  context: BundleContext,
): Promise<ArtifactSource | undefined> {
  const pending = bundleOption(context);
  if (!pending) return undefined;
  const bundle = await pending;
  if (!bundle)
    throw new CliError(
      `${String(context.values.bundle)} holds no ${manifestFile}; write one with tolva measure --out`,
    );
  const others = context.values.artifacts;
  if (typeof others !== 'string') return bundle.artifacts;
  return firstArtifacts([bundle.artifacts, artifactsFrom(context.cwd, others)]);
}

/** `--bundle` for the measured head; trusted only when nothing beside it is measured without one. */
export function headBundle(context: BundleContext, trusted: boolean): BundledTools | undefined {
  const bundle = bundleOption(context);
  return bundle && { bundle, trusted };
}

/** Throws when `--bundle` measured another commit than the one being judged or recorded. */
export async function assertBundleOf(context: BundleContext, commit: string): Promise<void> {
  const bundle = await bundleOption(context);
  const measured = bundle?.manifest.commit;
  if (measured && measured !== commit)
    throw new CliError(`the bundle measured ${measured.slice(0, 7)}, not ${commit.slice(0, 7)}`);
}
