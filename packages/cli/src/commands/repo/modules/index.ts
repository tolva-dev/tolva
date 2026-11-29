import {
  detectFacts,
  type Ecosystem,
  type FileSystem,
  type Module,
  type RepoFacts,
} from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { resolveEcosystems, resolveModules } from '../../../runtime/plugins.ts';
import { builtinModules, builtins } from '../../../runtime/builtins/index.ts';

export interface ModuleView {
  id: string;
  summary: string;
  applies: boolean;
  enabled: boolean;
  rules: { id: string; aspect: string; severity: string; summary: string }[];
}

export function modulesCommand(
  modules: Module[] = builtinModules,
  fileSystem: (root: string) => FileSystem = nodeFileSystem,
): Command<{ facts: RepoFacts; modules: ModuleView[] }> {
  return {
    name: 'repo:modules',
    aliases: [],
    scope: 'read',
    summary: 'List modules, whether they apply here, and their rules',
    options: {},
    async run(context) {
      const ecosystems = await resolveEcosystems(context);
      const facts = await detectFacts(fileSystem(context.cwd), { ecosystems, ci: builtins.ci });
      const active = await resolveModules(context, modules);
      const views = active.map((module) => toView(module, { facts, ecosystems }, context));
      return { result: { facts, modules: views }, effects: [], exitCode: exitCodes.ok };
    },
    render: ({ facts, modules: views }) =>
      [renderFacts(facts), ...views.map(renderModule)].join('\n\n'),
  };
}

interface Repository {
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
}

function toView(
  module: Module,
  { facts, ecosystems }: Repository,
  context: CommandContext,
): ModuleView {
  const rules = module.rules.map(({ id, aspect, severity, summary }) => ({
    id,
    aspect,
    severity,
    summary,
  }));
  const enabled = context.config.repo?.modules?.[module.id] !== false;
  return {
    id: module.id,
    summary: module.summary,
    applies: module.appliesTo(facts, ecosystems),
    enabled,
    rules,
  };
}

function renderFacts(facts: RepoFacts): string {
  const line = (name: string, values: string[]) =>
    `  ${name.padEnd(17)}${values.join(', ') || '-'}`;
  return [
    'Repository facts:',
    line('languages', facts.languages),
    line('package managers', facts.packageManagers),
    line('test runners', facts.testRunners),
    line('ci', facts.ci),
  ].join('\n');
}

function renderModule(view: ModuleView): string {
  const state = !view.enabled ? 'disabled' : view.applies ? 'applies' : 'does not apply';
  const rules = view.rules.map(
    (rule) => `  ${rule.id.padEnd(40)}${rule.aspect.padEnd(17)}${rule.severity}`,
  );
  return [`${view.id} (${state}): ${view.summary}`, ...rules].join('\n');
}
