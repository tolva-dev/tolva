import type { Command } from './command.ts';
import { checkCommand } from './commands/check/index.ts';
import { doctor } from './commands/doctor.ts';
import { recordCommand } from './commands/record.ts';

export const commands: Command[] = [
  doctor as Command,
  checkCommand() as Command,
  recordCommand() as Command,
];
