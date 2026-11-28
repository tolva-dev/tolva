import { categories, categoryOf, type Category, type Command } from './command.ts';

export type Target =
  | { kind: 'command'; command: Command }
  | { kind: 'category'; category: Category; commands: Command[] }
  | { kind: 'unknown' };

export function resolve(token: string, commands: Command[]): Target {
  const command = commands.find((each) => each.name === token || each.aliases.includes(token));
  if (command) return { kind: 'command', command };
  if (isCategory(token))
    return { kind: 'category', category: token, commands: inCategory(token, commands) };
  return { kind: 'unknown' };
}

export function inCategory(category: Category, commands: Command[]): Command[] {
  return commands.filter((command) => categoryOf(command) === category);
}

function isCategory(token: string): token is Category {
  return Object.hasOwn(categories, token);
}
