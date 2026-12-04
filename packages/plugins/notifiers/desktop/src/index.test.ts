import type { Notification, NotificationItem } from '@tolva/plugin';
import { describe, expect, it, vi } from 'vitest';
import type { DesktopCommand } from './commands.ts';
import { desktopNotifier } from './index.ts';
import type { RunOutcome } from './run.ts';

const item = (n: number, text = 'needs a person'): NotificationItem => ({
  ...{ key: `escalation/o/r/pull/${n}/h`, reason: 'escalation', repo: 'o/r' },
  ...{ subject: `pull/${n}`, text, at: '2026-11-30T09:00:00.000Z' },
});

const single: Notification = {
  title: 'o/r pull/1 needs a person',
  digest: false,
  items: [item(1)],
};

/** A fake runner: each command name answers with its outcome, `ok` when not listed. */
function fakeRun(outcomes: Record<string, RunOutcome> = {}) {
  return vi.fn(
    async ({ command }: DesktopCommand) => outcomes[command] ?? { status: 'ok' as const },
  );
}

async function sent(platform: NodeJS.Platform, run = fakeRun(), env: NodeJS.ProcessEnv = {}) {
  const notifier = desktopNotifier({ platform, env, run });
  const error = await notifier.send(single, { config: {}, fetch }).then(() => undefined, String);
  return { error, commands: run.mock.calls.map(([call]) => call) };
}

describe('desktop notifier', () => {
  it('runs notify-send on Linux with the text as arguments', async () => {
    const { error, commands } = await sent('linux');
    expect(error).toBeUndefined();
    expect(commands).toEqual([
      {
        command: 'notify-send',
        args: ['--app-name=tolva', '--', 'o/r pull/1 needs a person', 'o/r pull/1: needs a person'],
      },
    ]);
  });

  it('runs osascript on macOS, passing the text outside the script', async () => {
    const { commands } = await sent('darwin');
    expect(commands[0]?.command).toBe('osascript');
    expect(commands[0]?.args.slice(-2)).toEqual([
      'o/r pull/1 needs a person',
      'o/r pull/1: needs a person',
    ]);
  });

  it('shows a PowerShell toast on Windows', async () => {
    const { commands } = await sent('win32');
    expect(commands[0]?.command).toBe('powershell.exe');
    expect(commands[0]?.args.slice(0, 3)).toEqual([
      '-NoProfile',
      '-NonInteractive',
      '-EncodedCommand',
    ]);
  });

  it('bridges WSL to a Windows toast, falling back to notify-send without powershell.exe', async () => {
    const env = { WSL_DISTRO_NAME: 'Ubuntu' };
    const bridged = await sent('linux', fakeRun(), env);
    expect(bridged.commands.map((command) => command.command)).toEqual(['powershell.exe']);
    const missing = fakeRun({ 'powershell.exe': { status: 'missing' } });
    const fallback = await sent('linux', missing, env);
    expect(fallback.commands.map((command) => command.command)).toEqual([
      'powershell.exe',
      'notify-send',
    ]);
  });

  it('fails when the command fails or none is installed', async () => {
    const failing = await sent(
      'linux',
      fakeRun({ 'notify-send': { status: 'failed', code: '1' } }),
    );
    expect(failing.error).toBe('Error: desktop: notify-send failed (1)');
    const none = await sent('linux', fakeRun({ 'notify-send': { status: 'missing' } }));
    expect(none.error).toBe('Error: desktop: none of notify-send is installed');
    expect((await sent('aix')).error).toBe('Error: desktop notifications are not supported on aix');
  });
});
