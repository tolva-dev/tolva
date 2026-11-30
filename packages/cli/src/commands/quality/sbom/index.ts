import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { reportArtifacts, type ReportFormat, type SbomComponent } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';

export interface SbomResult {
  /** The report format the input was read in. */
  from: string;
  components: number;
  licensed: number;
}

type Reader = (path: string) => Promise<string>;

/** Converts a listing of the installed packages into the CycloneDX JSON of the `tolva-sbom` artifact. */
export function sbomCommand(read: Reader = (path) => readFile(path, 'utf8')): Command<SbomResult> {
  return {
    name: 'quality:sbom',
    aliases: [],
    scope: 'read',
    summary: `Convert a package license listing into the ${reportArtifacts.sbom} CycloneDX JSON`,
    options: {},
    run: async (context) => convert(context, read),
    render: ({ from, components, licensed }) =>
      `${components} components from ${from}, ${licensed} with a license`,
  };
}

async function convert(context: CommandContext, read: Reader) {
  const [path] = context.positionals;
  if (!path) throw new CliError('quality:sbom needs the path of a license listing');
  const text = await read(resolve(context.cwd, path));
  const formats = await sbomFormats(context);
  const writer = formats.find((format) => format.write);
  const source = formats.find((format) => format.sniff(path, text));
  if (!writer?.write || !source) {
    throw new CliError(`${path} is not in a format tolva can convert into ${reportArtifacts.sbom}`);
  }
  const components = source.parse(text);
  const licensed = components.filter((component) => component.licenses.length > 0).length;
  const result = { from: source.id, components: components.length, licensed };
  return { result, effects: [], exitCode: exitCodes.ok, output: writer.write(components) };
}

/** The SBOM's report formats, the one tolva writes last: it reads any JSON object. */
async function sbomFormats(context: CommandContext): Promise<ReportFormat<SbomComponent>[]> {
  const formats = (await loadRegistry(context)).reports.filter(
    (format) => format.artifact === reportArtifacts.sbom,
  ) as ReportFormat<SbomComponent>[];
  return [
    ...formats.filter((format) => !format.write),
    ...formats.filter((format) => format.write),
  ];
}
