import { categories, type Category, type Command } from './command.ts';
import { inCategory } from './resolve.ts';

const usage = 'Usage: tolva <category:command> [options]';
/** Each global option's usage and summary, as help prints them. */
export const globalOptionHelp: readonly (readonly [string, string])[] = [
  ['--json', 'Print the result as a JSON envelope'],
  ['--dry-run', 'Report effects without applying them'],
  ['--input <file|->', "Read a previous command's JSON output"],
  ['-h, --help', 'Show help'],
  ['-v, --version', 'Show the version'],
];
const globalOptions = [
  'Global options:',
  ...globalOptionHelp.map(([usage, summary]) => `  ${usage.padEnd(22)}${summary}`),
].join('\n');

export function renderHelp(commands: Command[]): string {
  const sections = (Object.keys(categories) as Category[])
    .filter((category) => inCategory(category, commands).length > 0)
    .map((category) => renderCategory(category, inCategory(category, commands)));
  return [usage, ...sections, renderAliases(commands), globalOptions].filter(Boolean).join('\n\n');
}

export function renderCategory(category: Category, commands: Command[]): string {
  const heading = `${category.padEnd(10)}${categories[category]}`;
  return [heading, ...commands.map(renderLine)].join('\n');
}

export function renderCommandHelp(command: Command): string {
  const options = Object.entries(command.options).map(([name, option]) => {
    const value = option.type === 'string' ? ` <${name}>` : '';
    return `  --${name}${value}`;
  });
  const header = [
    `Usage: tolva ${command.name} [options]`,
    command.summary,
    `Scope: ${command.scope}`,
  ];
  return [
    header.join('\n'),
    options.length > 0 ? ['Options:', ...options].join('\n') : '',
    globalOptions,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function renderLine(command: Command): string {
  return `  ${command.name.padEnd(22)}${command.scope.padEnd(10)}${command.summary}`;
}

function renderAliases(commands: Command[]): string {
  const lines = commands.flatMap((command) =>
    command.aliases.map((alias) => `  ${alias.padEnd(22)}${command.name}`),
  );
  return lines.length > 0 ? ['Aliases:', ...lines].join('\n') : '';
}
