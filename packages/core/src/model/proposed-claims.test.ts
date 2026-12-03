import { describe, expect, it } from 'vitest';
import { checkProposedClaims, type ProposedClaim } from './proposed-claims.ts';

const known = [
  { id: 'greet', status: 'goal' as const, claims: ['Prints hello.'] },
  { id: 'cancel', status: 'invariant' as const, claims: ['Cancels.'] },
];
const proposed = (feature: string, claim: string, extra: Partial<ProposedClaim> = {}) => ({
  ...{ feature, claim, run: 'node greet.js --name x', exit: null, stdout: 'x', stderr: null },
  ...{ title: null, ...extra },
});
const none = () => false;

describe('checkProposedClaims', () => {
  it.each([
    ['an invariant feature', proposed('cancel', 'Cancels twice.'), 'the feature is invariant'],
    ['a claim it has', proposed('greet', 'Prints hello.'), 'the feature already claims it'],
    ['a claim on two lines', proposed('greet', 'Greets\nloudly.'), 'a claim over several lines'],
    ['a network command', proposed('greet', 'Greets.', { run: 'curl x' }), 'network client'],
  ])('rejects %s', (_, claim, issue) => {
    const { proposals, rejected } = checkProposedClaims(known, [claim], none);
    expect(proposals).toEqual([]);
    expect(rejected[0]).toContain(issue);
  });

  it('leaves a feature an open proposal covers to it', () => {
    const { rejected } = checkProposedClaims(known, [proposed('greet', 'Greets.')], () => true);
    expect(rejected).toEqual(['greet: "Greets.": an open proposal covers the feature']);
  });

  it('keeps claims per feature, new features as goals with their title, each with its case', () => {
    const drafted = [
      proposed('greet', 'Greets by name.'),
      proposed('greet', 'Greets by name.'),
      proposed('farewell', 'Says bye.', { title: 'Say farewell', exit: 0, stdout: null }),
      proposed('wave', 'Waves.', { title: 'A\ntitle' }),
    ];
    const { proposals, rejected } = checkProposedClaims(known, drafted, none);
    expect(rejected).toEqual(['greet: "Greets by name.": proposed twice']);
    expect(proposals).toEqual([
      {
        ...{ feature: 'greet', created: false, title: 'Greet', claims: ['Greets by name.'] },
        cases: [{ claim: 'Greets by name.', run: 'node greet.js --name x', stdout: 'x' }],
      },
      {
        ...{ feature: 'farewell', created: true, title: 'Say farewell', claims: ['Says bye.'] },
        cases: [{ claim: 'Says bye.', run: 'node greet.js --name x' }],
      },
      {
        ...{ feature: 'wave', created: true, title: 'Wave', claims: ['Waves.'] },
        cases: [{ claim: 'Waves.', run: 'node greet.js --name x', stdout: 'x' }],
      },
    ]);
  });
});
