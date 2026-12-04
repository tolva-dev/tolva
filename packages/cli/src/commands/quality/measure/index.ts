import { bundleVersion, detectFacts, type BundleManifest, type Module } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { version } from '../../../runtime/cli/version.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { loadRegistry, resolveModules } from '../../../runtime/plugins.ts';
import { bundleArtifacts, repositoryRecords } from './artifacts.ts';
import { collectReports } from './collect.ts';
import { renderMeasure } from './render.ts';
import { bundleDir, measuredRevision, reportSources } from './revision.ts';
import { produceTolva } from './tolva.ts';
import { writeBundle } from './write.ts';

export interface MeasureResult {
  out: string;
  manifest: BundleManifest;
}

export function measureCommand(modules: Module[] = builtinModules): Command<MeasureResult> {
  return {
    name: 'quality:measure',
    aliases: ['measure'],
    scope: 'read',
    summary: 'Run the producers and write the measurement bundle verify, check, and record read',
    options: {
      out: { type: 'string' },
      rev: { type: 'string' },
      artifacts: { type: 'string' },
      ci: { type: 'boolean' },
    },
    run: (context) => measureBundle(context, modules),
    render: renderMeasure,
  };
}

async function measureBundle(context: CommandContext, modules: Module[]) {
  const revision = await measuredRevision(context);
  const registry = await loadRegistry(context);
  const { ecosystems, ci, producers } = registry;
  const facts = await detectFacts(revision.fs, { ecosystems, ci });
  const input = { fs: revision.fs, facts, ecosystems };
  const repository = producers.filter((producer) => producer.side === 'repository');
  const collected = await collectReports(repository, input, await reportSources(context, revision));
  const active = await resolveModules(context, modules);
  const tolva = await produceTolva(context, {
    input,
    revision,
    producers,
    modules: active,
    collected,
  });
  const out = await bundleDir(context);
  const manifest = await writeBundle(
    out,
    {
      ...{ version: bundleVersion, tolva: version, commit: revision.commit, tree: revision.tree },
      ...{ dirty: revision.dirty, producers: [...repositoryRecords(collected), ...tolva.records] },
    },
    bundleArtifacts(collected, tolva.produced, tolva.runs),
  );
  return { result: { out, manifest }, effects: [], exitCode: exitCodes.ok };
}
