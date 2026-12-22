import { describe, expect, it } from 'vitest';
import { launchdPlist, launchdPlistPath } from './launchd.ts';
import { spec } from './service.fixtures.ts';

describe('launchdPlist', () => {
  const plist = launchdPlist(spec);

  it('runs the daemon through sh, which reads the env file first', () => {
    const program = plist.slice(
      plist.indexOf('<key>ProgramArguments</key>'),
      plist.indexOf('</array>'),
    );
    expect(program.match(/<string>(.*)<\/string>/g)).toEqual([
      '<string>/bin/sh</string>',
      '<string>-c</string>',
      '<string>set -a; [ ! -r "$0" ] || . "$0"; set +a; exec "$@"</string>',
      '<string>/home/u/.config/tolva/env</string>',
      '<string>/usr/bin/node</string>',
      '<string>/src/tolva/packages/cli/src/main.ts</string>',
      '<string>operate:daemon</string>',
      '<string>--health</string>',
      '<string>7878</string>',
      '<string>--self-update</string>',
    ]);
  });

  it('starts again after any exit but a clean one, with its PATH and no secret', () => {
    expect(plist).toContain('<key>KeepAlive</key>\n<dict>\n<key>SuccessfulExit</key>\n<false/>');
    expect(plist).toContain('<key>PATH</key>\n<string>/home/u/.cargo/bin:/usr/bin</string>');
    expect(plist).toContain('<key>TOLVA_SUPERVISOR</key>\n<string>launchd</string>');
    expect(plist).toContain('<string>/home/u/Library/Logs/tolva-daemon.log</string>');
    expect(plist).not.toContain('TOKEN');
  });

  it('escapes XML and goes in the launch agents', () => {
    expect(launchdPlist({ ...spec, cwd: '/a&b<c>' })).toContain(
      '<string>/a&amp;b&lt;c&gt;</string>',
    );
    expect(launchdPlistPath('/Users/u')).toBe(
      '/Users/u/Library/LaunchAgents/dev.tolva.daemon.plist',
    );
  });
});
