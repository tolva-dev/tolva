import type { Ecosystem, FileSystem, Module, RepoFacts } from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import type { PlannedFile } from './body.ts';
import { runtimeLines, type RuntimeSuggestion } from './runtime-hints.ts';
import { configTemplate, purposeTemplate } from './templates.ts';

/** The config, the purpose template, and the workflow `repo:init` proposes. */
export async function proposedFiles(
  fs: FileSystem,
  modules: Module[],
  { facts, ecosystems, runtime }: ProposedFrom,
  workflow: FileChange | undefined,
) {
  const [readmePath] = await fs.glob('README*');
  const readme = readmePath ? await fs.read(readmePath) : undefined;
  const lines = runtimeLines(runtime);
  const files: FileChange[] = [
    { path: '.tolva/config.yml', content: configTemplate(modules, facts, ecosystems, lines) },
    { path: '.tolva/purpose.md', content: purposeTemplate(readme) },
  ];
  return workflow ? [...files, workflow] : files;
}

/** Whether the file is new on the default branch or kept as it is. */
export async function planned(fs: FileSystem, file: FileChange): Promise<PlannedFile> {
  return {
    path: file.path,
    action: (await fs.read(file.path)) === undefined ? 'create' : 'exists',
  };
}

interface ProposedFrom {
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
  runtime: RuntimeSuggestion;
}
