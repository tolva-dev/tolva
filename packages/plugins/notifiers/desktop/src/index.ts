import { definePlugin, type Notification, type Notifier } from '@tolva/plugin';
import { commandsFor, platformOf, type DesktopCommand } from './commands.ts';
import { runCommand, type RunCommand } from './run.ts';
import { toastOf } from './toast.ts';

/** What a desktop send reads from the machine; tests pass fakes. */
export interface DesktopSources {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  run?: RunCommand;
}

/**
 * A toast on the machine tolva runs on: notify-send on Linux, osascript on macOS, a PowerShell
 * toast on Windows, and under WSL a Windows toast through powershell.exe, else notify-send.
 */
export function desktopNotifier(sources: DesktopSources = {}): Notifier {
  return { id: 'desktop', send: (notification) => sendDesktop(notification, sources) };
}

export const desktop = desktopNotifier();

export const plugin = definePlugin({
  name: '@tolva/plugin-notifiers-desktop',
  notifiers: [desktop],
});
export default plugin;

async function sendDesktop(
  notification: Notification,
  { platform = process.platform, env = process.env, run = runCommand }: DesktopSources,
): Promise<void> {
  const commands = commandsFor(platformOf(platform, env), toastOf(notification));
  const shown = await firstInstalled(commands, run);
  if (!shown) throw new Error(`desktop: none of ${names(commands)} is installed`);
}

/** Runs the commands in order until one is installed; throws when that one fails. */
async function firstInstalled(commands: DesktopCommand[], run: RunCommand): Promise<boolean> {
  const [first, ...rest] = commands;
  if (!first) return false;
  const outcome = await run(first);
  if (outcome.status === 'missing') return firstInstalled(rest, run);
  if (outcome.status === 'failed')
    throw new Error(`desktop: ${first.command} failed (${outcome.code})`);
  return true;
}

function names(commands: DesktopCommand[]): string {
  return commands.map((command) => command.command).join(', ');
}
