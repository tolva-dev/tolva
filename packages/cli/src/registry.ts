import type { Command } from './runtime/cli/command.ts';
import { initCommand } from './commands/repo/init/index.ts';
import { statusCommand } from './commands/repo/status/index.ts';
import { doctor } from './commands/repo/doctor/index.ts';
import { modulesCommand } from './commands/repo/modules/index.ts';
import { ledgerCommand } from './commands/repo/ledger/index.ts';
import { decisionsCommand } from './commands/repo/decisions/index.ts';
import { triageCommand } from './commands/repo/triage/index.ts';
import { purposeShow } from './commands/purpose/show/index.ts';
import { featureListCommand } from './commands/feature/list/index.ts';
import { featureShowCommand } from './commands/feature/show/index.ts';
import { featureCasesCommand } from './commands/feature/cases/index.ts';
import { featureProposeCommand } from './commands/feature/propose/index.ts';
import { featureRetireCommand } from './commands/feature/retire/index.ts';
import { featurePromoteCommand } from './commands/feature/promote/index.ts';
import { checkCommand } from './commands/quality/check/index.ts';
import { fixCommand } from './commands/quality/fix/index.ts';
import { recordCommand } from './commands/quality/record/index.ts';
import { measureCommand } from './commands/quality/measure/index.ts';
import { sbomCommand } from './commands/quality/sbom/index.ts';
import { tradeoffCommand } from './commands/quality/tradeoff/index.ts';
import { buildCommand } from './commands/stage/build/index.ts';
import { improveCommand } from './commands/stage/improve/index.ts';
import { learnCommand } from './commands/stage/learn/index.ts';
import { releaseCommand } from './commands/stage/release/index.ts';
import { verifyCommand } from './commands/stage/verify/index.ts';
import { reviewCommand } from './commands/stage/review/index.ts';
import { reviseCommand } from './commands/stage/revise/index.ts';
import { landCommand } from './commands/stage/land/index.ts';
import { decideCommand } from './commands/stage/decide/index.ts';
import { daemonCommand } from './commands/operate/daemon/index.ts';
import { logCommand } from './commands/operate/log/index.ts';
import { ratesCommand } from './commands/operate/rates/index.ts';
import { daemonStatusCommand } from './commands/operate/status/index.ts';
import { pruneCommand } from './commands/operate/prune/index.ts';
import { indicatorsCommand } from './commands/operate/indicators/index.ts';
import { featuresCommand } from './commands/operate/features/index.ts';
import { openDecisionsCommand } from './commands/operate/decisions/index.ts';
import { serveCommand } from './commands/operate/serve/index.ts';
import { appCommand } from './commands/operate/app/index.ts';

export const commands: Command[] = [
  initCommand() as Command,
  statusCommand() as Command,
  doctor as Command,
  modulesCommand() as Command,
  ledgerCommand() as Command,
  decisionsCommand() as Command,
  triageCommand() as Command,
  purposeShow as Command,
  featureListCommand() as Command,
  featureShowCommand() as Command,
  featureCasesCommand() as Command,
  featureProposeCommand() as Command,
  featureRetireCommand() as Command,
  featurePromoteCommand() as Command,
  checkCommand() as Command,
  fixCommand() as Command,
  buildCommand() as Command,
  improveCommand() as Command,
  learnCommand() as Command,
  releaseCommand() as Command,
  measureCommand() as Command,
  recordCommand() as Command,
  sbomCommand() as Command,
  tradeoffCommand() as Command,
  verifyCommand() as Command,
  reviewCommand() as Command,
  reviseCommand() as Command,
  landCommand() as Command,
  decideCommand() as Command,
  daemonCommand as Command,
  logCommand() as Command,
  ratesCommand() as Command,
  daemonStatusCommand() as Command,
  pruneCommand() as Command,
  indicatorsCommand() as Command,
  featuresCommand() as Command,
  openDecisionsCommand() as Command,
  serveCommand as Command,
  appCommand() as Command,
];
