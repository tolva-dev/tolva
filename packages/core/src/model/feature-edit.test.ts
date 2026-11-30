import { describe, expect, it } from 'vitest';
import { featurePath, featureTitle, renderFeature, withFeatureClaims } from './feature-edit.ts';
import { parseFeature } from './features.ts';

const existing = `---
id: order-cancel
status: invariant # proposed | goal | invariant | retired
---
# Cancel an order

Users can cancel an open order by id.

## Claims

- cancels
- refuses unknown ids

Notes after the claims.
`;

describe('renderFeature', () => {
  it('writes a feature file that parses back without issues', () => {
    const draft = {
      id: 'order-export',
      status: 'goal' as const,
      title: featureTitle('order-export'),
      description: 'Export orders.',
      claims: ['exports CSV', 'exports `JSON`'],
    };
    const text = renderFeature(draft);
    expect(parseFeature(featurePath('order-export'), text)).toEqual({
      ...draft,
      claims: [...draft.claims],
      path: '.tolva/features/order-export.md',
      issues: [],
    });
    expect(featurePath('order-export')).toBe('.tolva/features/order-export.md');
  });
});

describe('withFeatureClaims', () => {
  it.each([
    ['after the last claim', existing, ['cancels', 'refuses unknown ids', 'emails the owner']],
    [
      'under an empty claims heading',
      '---\nid: order-cancel\nstatus: invariant\n---\n# Cancel\n\n## Claims\n',
      ['emails the owner'],
    ],
    ['in a new claims section', '---\nid: order-cancel\n---\n# Cancel\n', ['emails the owner']],
  ])('adds claims %s and sets the status', (_, text, claims) => {
    const edited = withFeatureClaims(text, 'goal', ['emails the owner']);
    const parsed = parseFeature('.tolva/features/order-cancel.md', edited);
    expect(parsed).toMatchObject({ id: 'order-cancel', status: 'goal', claims, issues: [] });
  });

  it('keeps the rest of the file as it was', () => {
    const edited = withFeatureClaims(existing, 'goal', ['emails the owner']);
    expect(edited).toBe(
      existing
        .replace('status: invariant # proposed | goal | invariant | retired', 'status: goal')
        .replace('- refuses unknown ids\n', '- refuses unknown ids\n- emails the owner\n'),
    );
  });
});
