import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import type { ToolOutput, ToolRequirement } from '@tolva/core';

export interface ToolDirs {
  /** The checkout of the tree the tool analyzes. */
  root: string;
  /** Where the tool writes files, and its working directory. */
  output: string;
  /** Where tolva writes the tool's `files` before the run. */
  input: string;
  /** The repository and the commit, for a tool that reads history (`{repository}`, `{revision}`). */
  repository?: string;
  revision?: string;
}

/** The tool's arguments with `{root}`, `{output}`, `{input}`, `{repository}`, and `{revision}` replaced. */
export function argumentsFor(tool: ToolRequirement, dirs: ToolDirs): string[] {
  return tool.run.map((arg) =>
    arg
      .replaceAll('{root}', dirs.root)
      .replaceAll('{output}', dirs.output)
      .replaceAll('{input}', dirs.input)
      .replaceAll('{repository}', dirs.repository ?? '')
      .replaceAll('{revision}', dirs.revision ?? ''),
  );
}

/** Whether the tool reads the history of a commit: its runs are cached by the commit, not the tree. */
export function readsHistory(tool: ToolRequirement): boolean {
  return tool.run.some((arg) => arg.includes('{revision}'));
}

/** Writes the tool's `files` under `dir`, by path relative to it. */
export async function writeInputs(tool: ToolRequirement, dir: string): Promise<void> {
  const files = Object.entries(tool.files ?? {});
  await Promise.all(
    files.map(async ([path, content]) => {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), content);
    }),
  );
}

/** Stdout and the written files, with checkout paths made relative to the repository root. */
export async function collectOutput(
  printed: { exitCode: number; stdout: string; stderr?: string },
  dirs: ToolDirs,
): Promise<ToolOutput> {
  const paths = await filesUnder(dirs.output);
  const texts = await Promise.all(paths.map((path) => readFile(join(dirs.output, path), 'utf8')));
  const strip = (text: string) => withoutRoot(text, dirs.root);
  const files = new Map(paths.map((path, index) => [path, strip(texts[index] ?? '')]));
  const logged = printed.stderr === undefined ? {} : { stderr: strip(printed.stderr) };
  return { exitCode: printed.exitCode, stdout: strip(printed.stdout), ...logged, files };
}

export function withoutRoot(text: string, root: string): string {
  return text.replaceAll(`${root}/`, '').replaceAll(`${root}${sep}`, '').replaceAll(root, '.');
}

async function filesUnder(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .toSorted();
}
