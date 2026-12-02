import type { ParseArgsOptionsConfig } from 'node:util';
import { commands } from '../../../packages/cli/src/registry.ts';
import {
  categories,
  type Category,
  type Command,
} from '../../../packages/cli/src/runtime/cli/command.ts';
import { globalOptionHelp } from '../../../packages/cli/src/runtime/cli/help.ts';
import { code, orDash, sentence, table, type Page } from './markdown.ts';

export function commandsPage(): Page {
  return {
    file: 'cli.md',
    title: 'CLI commands',
    description: 'Every tolva command with its aliases, scope, and options.',
    order: 1,
    body: [
      'Run a command as `tolva <category:command> [options]`, or through one of its aliases.',
      '',
      ...(Object.keys(categories) as Category[]).flatMap(categorySection),
      '## Global options',
      '',
      'Every command accepts these.',
      '',
      table(
        ['Option', 'Summary'],
        globalOptionHelp.map(([usage, summary]) => [code(usage), summary]),
      ),
      '',
    ],
  };
}

function categorySection(category: Category): string[] {
  const members = commands.filter((command) => command.name.startsWith(`${category}:`));
  if (members.length === 0) return [];
  return [
    `## ${category}`,
    '',
    sentence(categories[category]),
    '',
    ...members.flatMap(commandSection),
  ];
}

function commandSection(command: Command): string[] {
  const aliases = command.aliases.map(code).join(', ');
  return [
    `### ${command.name}`,
    '',
    sentence(command.summary),
    '',
    `- Aliases: ${orDash(aliases)}`,
    `- Scope: ${code(command.scope)}`,
    '',
    ...optionsTable(command.options),
  ];
}

function optionsTable(options: ParseArgsOptionsConfig): string[] {
  const rows = Object.entries(options).map(([name, option]) => [
    code(`--${name}${option.type === 'string' ? ` <${name}>` : ''}`),
    option.short ? code(`-${option.short}`) : '—',
    option.multiple ? 'yes' : 'no',
  ]);
  return rows.length === 0 ? [] : [table(['Option', 'Short', 'Repeatable'], rows), ''];
}
