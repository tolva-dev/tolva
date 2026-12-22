import { join } from 'node:path';
import type { ServiceSpec } from './spec.ts';

/** The launch agent's label; `launchctl` names it. */
export const launchdLabel = 'dev.tolva.daemon';

/** `~/Library/LaunchAgents/dev.tolva.daemon.plist`. */
export function launchdPlistPath(home: string): string {
  return join(home, 'Library', 'LaunchAgents', `${launchdLabel}.plist`);
}

/** Reads the owner's environment file, when there is one, then runs the daemon in its place. */
const loader = 'set -a; [ ! -r "$0" ] || . "$0"; set +a; exec "$@"';

/**
 * Pure: a launchd agent that runs the daemon through `sh`, which reads the owner's environment
 * file first (launchd has none), and starts it again whenever it exits other than cleanly.
 */
export function launchdPlist(spec: ServiceSpec): string {
  const env = { ...spec.env, TOLVA_SUPERVISOR: 'launchd' };
  const log = join(spec.home, 'Library', 'Logs', 'tolva-daemon.log');
  const argv = ['/bin/sh', '-c', loader, spec.envFile, spec.program, ...spec.args];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<!-- Written by `tolva operate:daemon --install-service`; run it again to rewrite this file. -->',
    '<plist version="1.0">',
    '<dict>',
    ...entry('Label', string(launchdLabel)),
    ...entry('ProgramArguments', ['<array>', ...argv.map(string), '</array>']),
    ...entry('WorkingDirectory', string(spec.cwd)),
    ...entry('EnvironmentVariables', dict(env)),
    ...entry('RunAtLoad', ['<true/>']),
    ...entry('KeepAlive', ['<dict>', '<key>SuccessfulExit</key>', '<false/>', '</dict>']),
    ...entry('ThrottleInterval', ['<integer>30</integer>']),
    ...entry('ExitTimeOut', ['<integer>10800</integer>']),
    ...entry('StandardOutPath', string(log)),
    ...entry('StandardErrorPath', string(log)),
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

/** What to run once the agent is written. */
export function launchdNext(path: string): string[] {
  return [
    `launchctl bootout gui/$(id -u)/${launchdLabel} 2>/dev/null; launchctl bootstrap gui/$(id -u) ${path}`,
  ];
}

function entry(key: string, value: string[] | string): string[] {
  return [`<key>${escaped(key)}</key>`, ...[value].flat()];
}

function dict(values: Record<string, string>): string[] {
  const pairs = Object.entries(values).flatMap(([key, value]) => entry(key, string(value)));
  return ['<dict>', ...pairs, '</dict>'];
}

function string(value: string): string {
  return `<string>${escaped(value)}</string>`;
}

function escaped(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
