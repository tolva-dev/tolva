import { join } from 'node:path';
import type { ServiceSpec } from './spec.ts';

/** The user unit's name; `systemctl --user ... tolva` names it. */
const systemdUnitName = 'tolva.service';

/** `$XDG_CONFIG_HOME/systemd/user/tolva.service`, `~/.config/systemd/user/...` by default. */
export function systemdUnitPath(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'systemd', 'user', systemdUnitName);
}

/**
 * Pure: a systemd user unit that runs the daemon, restarts it when it fails or asks to (a
 * self-update exits 75), and reads secrets from the owner's environment file, not the unit.
 */
export function systemdUnit(spec: ServiceSpec): string {
  const env = { ...spec.env, TOLVA_SUPERVISOR: 'systemd' };
  return [
    '# Written by `tolva operate:daemon --install-service`; run it again to rewrite this file.',
    '[Unit]',
    'Description=tolva daemon',
    'After=network-online.target',
    'Wants=network-online.target',
    '',
    '[Service]',
    'Type=simple',
    `WorkingDirectory=${quoted(spec.cwd)}`,
    ...Object.entries(env).map(([name, value]) => `Environment=${quoted(`${name}=${value}`)}`),
    `EnvironmentFile=-${specifiers(spec.envFile)}`,
    `ExecStart=${[spec.program, ...spec.args].map(command).join(' ')}`,
    'Restart=on-failure',
    'RestartSec=30',
    '# SIGTERM drains: running work finishes or passes its deadline, and nothing new starts.',
    'KillSignal=SIGTERM',
    'TimeoutStopSec=3h',
    '',
    '[Install]',
    'WantedBy=default.target',
    '',
  ].join('\n');
}

/** What to run once the unit is written. */
export function systemdNext(path: string): string[] {
  return [
    'systemctl --user daemon-reload',
    `systemctl --user enable --now ${systemdUnitName}  # ${path}`,
    'loginctl enable-linger "$USER"  # keeps it running without a login session',
  ];
}

/** A unit-file word: quoted when it needs to be, with systemd's specifiers escaped. */
function quoted(word: string): string {
  const escaped = specifiers(word.replaceAll('\\', '\\\\').replaceAll('"', '\\"'));
  return escaped !== word || /[\s']/.test(word) ? `"${escaped}"` : word;
}

/** An `ExecStart` word, where `$` also expands a variable unless doubled. */
function command(word: string): string {
  return quoted(word.replaceAll('$', '$$$$'));
}

function specifiers(text: string): string {
  return text.replaceAll('%', '%%');
}
