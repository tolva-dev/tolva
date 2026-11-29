import type { Command } from './command.ts';
import { checkCommand } from './commands/check/index.ts';
import { daemonCommand } from './commands/daemon/index.ts';
import { doctor } from './commands/doctor.ts';
import { fixCommand } from './commands/fix/index.ts';
import { improveCommand } from './commands/improve/index.ts';
import { learnCommand } from './commands/learn/index.ts';
import { ledgerCommand } from './commands/ledger/index.ts';
import { featureListCommand, featureShowCommand } from './commands/feature.ts';
import { initCommand } from './commands/init/index.ts';
import { landCommand } from './commands/land/index.ts';
import { logCommand } from './commands/log.ts';
import { serveCommand } from './commands/serve/index.ts';
import { modulesCommand } from './commands/modules.ts';
import { purposeShow } from './commands/purpose-show.ts';
import { recordCommand } from './commands/record.ts';
import { reviewCommand } from './commands/review/index.ts';
import { reviseCommand } from './commands/revise/index.ts';
import { statusCommand } from './commands/status.ts';
import { verifyCommand } from './commands/verify/index.ts';

export const commands: Command[] = [
  initCommand() as Command,
  statusCommand() as Command,
  doctor as Command,
  modulesCommand() as Command,
  ledgerCommand() as Command,
  purposeShow as Command,
  featureListCommand() as Command,
  featureShowCommand() as Command,
  checkCommand() as Command,
  fixCommand() as Command,
  improveCommand() as Command,
  learnCommand() as Command,
  recordCommand() as Command,
  verifyCommand() as Command,
  reviewCommand() as Command,
  reviseCommand() as Command,
  landCommand() as Command,
  daemonCommand as Command,
  logCommand() as Command,
  serveCommand as Command,
];
