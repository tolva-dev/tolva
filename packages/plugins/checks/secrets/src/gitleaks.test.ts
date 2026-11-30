import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { gitleaksReport } from './gitleaks.fixtures.ts';
import { parseGitleaksJson, secrets } from './index.ts';

// The files gitleaksReport was recorded over, built from parts so this file holds no credentials.
const recordedLeakFiles = {
  'src/config.ts': [
    `export const token = "${['gh', 'p_', 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'].join('')}";`,
    `export const stripeTest = "${['sk', '_test_', '4eC39HqLyjWDarjtT1zdp7dc'].join('')}";`,
    `const auth = { password: "${['hunter2-', 'Zq8xLp3vRt9yWm2n'].join('')}" };`,
    '',
  ].join('\n'),
  '.env': `SLACK_WEBHOOK=${['https://hooks.slack', '.com/services/T01234567/B01234567/abc'].join('')}\n`,
};

const report = { files: { 'gitleaks.json': gitleaksReport } };

async function check(tools: ToolSource) {
  return runCheck({ modules: [secrets], fs: memoryFs(recordedLeakFiles), facts: noFacts, tools });
}

const signals = (result: Awaited<ReturnType<typeof check>>) =>
  result.aspects.flatMap((a) =>
    a.indicators.flatMap((i) =>
      i.signals.map((s) => [s.rule, s.location?.path, s.location?.startLine, s.value.kind]),
    ),
  );

describe('secrets module with gitleaks', () => {
  it('adds what gitleaks finds and keeps a line the built-in patterns report once', async () => {
    const result = await check(toolsOf({ gitleaks: report }));
    expect(result.modules).toEqual([{ id: 'secrets', status: 'ran' }]);
    expect(signals(result)).toEqual([
      ['secrets/committed', 'src/config.ts', 1, 'GitHub token'],
      ['secrets/gitleaks', '.env', 1, 'slack-webhook-url'],
      ['secrets/gitleaks', 'src/config.ts', 2, 'stripe-access-token'],
      ['secrets/gitleaks', 'src/config.ts', 3, 'generic-api-key'],
    ]);
  });

  it('names only the redacted preview in messages', async () => {
    const result = await check(toolsOf({ gitleaks: report }));
    const messages = result.aspects.flatMap((a) =>
      a.indicators.flatMap((i) => i.signals.map((s) => s.message)),
    );
    expect(messages).toContain(
      'Possible stripe-access-token (sk_te...); rotate it, then remove it from the repository',
    );
  });

  it('runs the built-in patterns alone when gitleaks is missing', async () => {
    const result = await check(toolsOf({}));
    expect(result.modules[0]?.skippedProviders).toEqual([
      { id: 'gitleaks', reason: 'gitleaks 8.30.1 is not installed' },
    ]);
    expect(signals(result)).toEqual([['secrets/committed', 'src/config.ts', 1, 'GitHub token']]);
  });

  it('keeps the built-in patterns when gitleaks fails', async () => {
    const result = await check(toolsOf({ gitleaks: '' }));
    expect(result.modules).toEqual([
      {
        id: 'secrets',
        status: 'ran',
        skippedProviders: [{ id: 'gitleaks', reason: 'failed: gitleaks exited with 0' }],
      },
    ]);
    expect(signals(result)).toEqual([['secrets/committed', 'src/config.ts', 1, 'GitHub token']]);
  });
});

describe('parseGitleaksJson', () => {
  it('reads the recorded report', () => {
    expect(parseGitleaksJson(gitleaksReport).map((leak) => [leak.rule, leak.preview])).toEqual([
      ['slack-webhook-url', 'https://hook...'],
      ['github-pat', 'ghp_a1...'],
      ['stripe-access-token', 'sk_te...'],
      ['generic-api-key', 'hunt...'],
    ]);
  });

  it('reads an empty report', () => {
    expect(parseGitleaksJson('[]')).toEqual([]);
  });
});
