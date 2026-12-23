import { describe, expect, it } from 'vitest';
import { envFileNote, installService, supervisorFor } from './install.ts';
import { spec } from './service.fixtures.ts';

function fakeFiles(mode?: number) {
  const written = new Map<string, string>();
  return {
    written,
    write: async (path: string, content: string) => void written.set(path, content),
    mode: async () => mode,
  };
}

describe('installService', () => {
  it('writes the systemd unit on Linux and says how to enable it', async () => {
    const files = fakeFiles(0o600);
    const options = { platform: 'linux' as const, env: {}, dryRun: false };
    const service = await installService(spec, options, files);
    expect(service).toMatchObject({
      supervisor: 'systemd',
      path: '/home/u/.config/systemd/user/tolva.service',
      written: true,
    });
    expect(files.written.get(service.path)).toBe(service.content);
    expect(service.next[0]).toBe('systemctl --user daemon-reload');
  });

  it('writes nothing under --dry-run, and the launchd agent on macOS', async () => {
    const files = fakeFiles();
    const options = { platform: 'darwin' as const, env: {}, dryRun: true };
    const service = await installService(spec, options, files);
    expect(service).toMatchObject({ supervisor: 'launchd', written: false });
    expect(service.content).toContain('<key>Label</key>');
    expect(files.written.size).toBe(0);
    expect(service.next[0]).toContain('put tokens such as GITHUB_TOKEN=...');
  });

  it('refuses a platform without a supported service manager', () => {
    expect(() => supervisorFor('win32')).toThrow('--install-service supports Linux');
  });
});

describe('envFileNote', () => {
  it.each([
    [
      'missing',
      undefined,
      ['# put tokens such as GITHUB_TOKEN=... in /e (KEY=value lines, chmod 600)'],
    ],
    ['closed to others', 0o600, []],
    ['readable by others', 0o644, ['chmod 600 /e  # others can read its secrets now']],
  ])('asks nothing or the right thing of a file %s', (_name, mode, expected) => {
    expect(envFileNote('/e', mode)).toEqual(expected);
  });
});
