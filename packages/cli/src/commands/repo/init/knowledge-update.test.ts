import { describe, expect, it } from 'vitest';
import { markedLines, type KnowledgeSection } from './knowledge.ts';
import { refreshKnowledge, updatedKnowledge } from './knowledge-update.ts';

const facts = (line: string): KnowledgeSection => ({ name: 'facts', lines: [line] });
const draft = (line: string): KnowledgeSection => ({ name: 'draft', lines: [line] });

function file(...parts: (string | KnowledgeSection)[]): string {
  return parts
    .flatMap((part) => (typeof part === 'string' ? [part] : markedLines(part)))
    .join('\n');
}

describe('refreshKnowledge', () => {
  it('rewrites only the marked sections and keeps the owner text byte for byte', () => {
    const current = file('# Mine  ', facts('old'), 'owner\n\n  notes', draft('drafted'), '');
    const refresh = refreshKnowledge(current, [facts('new'), draft('redrafted')]);
    expect(refresh).toEqual({
      kind: 'refreshed',
      content: file('# Mine  ', facts('new'), 'owner\n\n  notes', draft('redrafted'), ''),
      sections: ['facts', 'draft'],
    });
  });

  it.each([
    ['nothing changed', file(facts('same')), [facts('same')]],
    ['the owner removed the markers', '# Mine\nold facts\n', [facts('new')]],
  ])('leaves the file alone when %s', (_, current, fresh) => {
    expect(refreshKnowledge(current, fresh)).toEqual({ kind: 'unchanged' });
  });

  it('keeps the drafted section when there is no new draft', () => {
    const current = file(facts('old'), draft('drafted'));
    const refresh = refreshKnowledge(current, [facts('new')]);
    expect(refresh).toMatchObject({ content: file(facts('new'), draft('drafted')) });
  });

  it.each([
    ['an unclosed section', '<!-- tolva:knowledge:begin facts -->\nx', 'do not pair up'],
    ['crossed markers', file(facts('a')).replace('end facts', 'end draft'), 'do not pair up'],
    ['a repeated section', file(facts('a'), facts('b')), 'marked more than once'],
  ])('reports %s rather than guessing', (_, current, reason) => {
    const refresh = refreshKnowledge(current, [facts('new')]);
    expect(refresh).toMatchObject({ kind: 'unreadable', reason: expect.stringContaining(reason) });
  });
});

describe('updatedKnowledge', () => {
  it('creates the file when the repository has none', () => {
    const known = { facts: { languages: [], packageManagers: [], testRunners: [], ci: [] } };
    const refresh = updatedKnowledge(undefined, { ...known, paths: [], runtime: { smoke: [] } });
    expect(refresh).toMatchObject({
      kind: 'created',
      content: expect.stringContaining('# Knowledge'),
    });
  });
});
