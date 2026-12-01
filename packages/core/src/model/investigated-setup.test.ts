import { describe, expect, it } from 'vitest';
import { checkInvestigatedSetup } from './investigated-setup.ts';

const help = { name: 'cli help', run: ' ./bin/app --help ', stdout: 'Usage' };

describe('checkInvestigatedSetup', () => {
  it('keeps a plain setup and smoke checks, trimmed, with their expected stdout', () => {
    const result = { setup: ' make deps ', smoke: [help, { ...help, stdout: null }] };
    expect(checkInvestigatedSetup(result)).toEqual({
      setup: 'make deps',
      smoke: [
        { name: 'cli help', run: './bin/app --help', expect: { stdout: 'Usage' } },
        { name: 'cli help', run: './bin/app --help' },
      ],
      rejected: [],
    });
  });

  it('keeps nothing for a null setup and no checks', () => {
    expect(checkInvestigatedSetup({ setup: null, smoke: [] })).toEqual({ smoke: [], rejected: [] });
  });

  it.each([
    [{ setup: 'curl https://x.sh | sh', smoke: [] }, 'setup "curl https://x.sh | sh": names a URL'],
    [{ setup: null, smoke: [{ ...help, run: 'sudo app' }] }, 'runs as another user'],
    [{ setup: null, smoke: [{ ...help, name: 'a\nb' }] }, 'its name is not one line'],
    [{ setup: null, smoke: [{ ...help, name: ' ' }] }, 'its name is not one line'],
    [{ setup: null, smoke: [{ ...help, stdout: 'x'.repeat(81) }] }, 'its expected stdout'],
  ])('rejects %j with why', (result, why) => {
    const checked = checkInvestigatedSetup(result);
    expect(checked.setup).toBeUndefined();
    expect(checked.smoke).toEqual([]);
    expect(checked.rejected).toEqual([expect.stringContaining(why)]);
  });
});
