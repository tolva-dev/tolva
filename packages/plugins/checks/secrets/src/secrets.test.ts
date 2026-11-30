import { describe, expect, it } from 'vitest';
import type { Ecosystem } from '@tolva/core';
import { signalsOf } from '@tolva/core/testing';
import { secrets } from './index.ts';

// Built from parts so this file does not itself look like it holds credentials.
const github = ['gh', 'p_', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('');
const aws = ['AK', 'IA', 'Z7Q4R2T8Y6U1I3O5'].join('');
const key = ['-----BEGIN ', 'OPENSSH PRIVATE KEY-----'].join('');
const placeholder = ['AK', 'IA', 'IOSFODNN7EXAMPLE'].join('');
const slack = ['xo', 'xb-', '123456789012-1234567890123-', 'aB3dE6gH9jK2mN5pQ8sT1vW4'].join('');
const fakeSlack = ['xo', 'xp-', 'test-token-value'].join('');
const toy: Ecosystem = { id: 'toy', lockfiles: [{ path: 'toy.lock', packageManager: 'toypm' }] };

describe('secrets module', () => {
  it('finds credentials in source, dotfiles, and dot directories', async () => {
    const files = {
      'src/config.ts': `const token = "${github}";\n`,
      '.env': `AWS_ACCESS_KEY_ID=${aws}\n`,
      '.github/deploy/id_ed25519': `${key}\nb3BlbnNzaC1rZXktdjEAAAAA\n`,
      'docs/aws.md': `Use a key such as ${placeholder}.\n`,
      'src/slack.ts': `const real = '${slack}';\nconst fixture = '${fakeSlack}';\n`,
      'toy.lock': `integrity: ${github}\n`,
      'sub/toy.lock': `integrity: ${github}\n`,
      'logo.png': github,
    };
    const signals = await signalsOf(secrets, files, {}, [toy]);
    expect(signals.map((s) => [s.location?.path, s.value.kind])).toEqual([
      ['.env', 'AWS access key'],
      ['.github/deploy/id_ed25519', 'private key'],
      ['src/config.ts', 'GitHub token'],
      ['src/slack.ts', 'Slack token'],
    ]);
    expect(signals[2]?.message).toBe(
      'Possible GitHub token (ghp_a1B2…); rotate it, then remove it from the repository',
    );
    expect(signals.every((s) => s.fixable === 'none' && s.severity === 'high')).toBe(true);
  });
});
