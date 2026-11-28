import type { Command } from './command.ts';
import { doctor } from './commands/doctor.ts';

export const commands: Command[] = [doctor as Command];
