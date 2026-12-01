import { describe, expect, it } from 'vitest';
import { workTypeAnswers, workTypeDecision } from './work-types.ts';

const comment = (author: string, body: string, at: string) => ({ author, body, createdAt: at });
const options = { writers: new Set(['owner']), known: ['bug-fix', 'refactor'] };

describe('workTypeAnswers', () => {
  it('takes the latest answer naming a known work type from someone with write access', () => {
    const comments = [
      comment('owner', '/tolva type bug-fix', '2026-12-01T00:00:00Z'),
      comment('owner', '/tolva type refactor because it is one', '2026-12-02T00:00:00Z'),
      comment('owner', '/tolva type unknown', '2026-12-03T00:00:00Z'),
      comment('stranger', '/tolva type bug-fix', '2026-12-04T00:00:00Z'),
    ];
    const { override, answers } = workTypeAnswers(workTypeDecision(7), comments, options);
    expect(override).toMatchObject({ argument: 'refactor', by: 'owner' });
    expect(answers.ignored).toMatchObject([{ by: 'stranger', because: 'no-authority' }]);
  });

  it('has no override without an answer', () => {
    expect(workTypeAnswers(workTypeDecision(7), [], options).override).toBeUndefined();
  });
});

describe('workTypeDecision', () => {
  it('is about a planned issue, or a pull request', () => {
    expect(workTypeDecision(7).subject).toEqual({ kind: 'issue', number: 7 });
    expect(workTypeDecision(5, 'pull').subject).toEqual({ kind: 'pull', number: 5 });
  });
});
