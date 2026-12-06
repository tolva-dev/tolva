import { describe, expect, it } from 'vitest';
import { redactSecrets } from './secret-text.ts';

/** Fake credentials, assembled here so that no secret scanner reads one in the source. */
const fake = (prefix: string, length: number, sep = '_') =>
  `${prefix}${sep}${'Ab3'.repeat(length).slice(0, length)}`;

describe('redactSecrets', () => {
  it.each([
    ['a GitHub token', `token ${fake('ghp', 36)} used`, 'token *** used'],
    ['a GitHub app token', `x=${fake('ghs', 36)}`, 'x=***'],
    ['a fine-grained token', fake('github_pat', 40), '***'],
    ['a GitLab token', `${fake('glpat', 20, '-')} here`, '*** here'],
    ['a Slack token', fake('xoxb', 24, '-'), '***'],
    ['an AWS key id', `id ${fake('AKIA', 16, '').toUpperCase()}`, 'id ***'],
    ['a model API key', fake('sk-ant', 30, '-'), '***'],
    ['an npm token', fake('npm', 36), '***'],
    ['an Authorization header', 'AUTHORIZATION: basic dXNlcjpwYXNz', 'AUTHORIZATION: ***'],
    ['a bearer token', 'curl -H "x: Bearer abcdefgh12345"', 'curl -H "x: Bearer ***"'],
    ['URL credentials', 'https://user:pa55word@example.com/x', 'https://***@example.com/x'],
    ['a secret-named variable', 'NPM_TOKEN=abcd1234', 'NPM_TOKEN=***'],
    ['a secret-named key', '  client_secret: "hunter22"', '  client_secret: "***"'],
    ['text already masked', '  token: ***', '  token: ***'],
    ['ordinary text', 'GITHUB_TOKEN Permissions', 'GITHUB_TOKEN Permissions'],
  ])('masks %s', (_, text, expected) => {
    expect(redactSecrets(text, {})).toBe(expected);
  });

  it('masks the environment’s secret values and keeps the lines of a private key', () => {
    const fence = (word: string) => `-----${word} RSA ${['PRIVATE', 'KEY'].join(' ')}-----`;
    const key = [fence('BEGIN'), 'MIIE', fence('END')];
    const text = ['a', ...key, 'value s3cr3t-value-x'].join('\n');
    const out = redactSecrets(text, { DEPLOY_SECRET: 's3cr3t-value-x' });
    expect(out.split('\n')).toEqual(['a', '***', '***', '***', 'value ***']);
  });

  it('masks a long log in linear time', () => {
    const fence = `-----BEGIN ${['PRIVATE', 'KEY'].join(' ')}-----`;
    const started = performance.now();
    redactSecrets(`${fence}\n`.repeat(50_000) + 'A_'.repeat(100_000), {});
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});
