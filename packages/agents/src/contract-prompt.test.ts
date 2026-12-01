import { describe, expect, it } from 'vitest';
import { contractPrompt } from './contract-prompt.ts';

describe('contractPrompt', () => {
  it.each([
    ['review', 'Change no files', 'you may propose comment, suppress'],
    ['refute', 'Change no files', 'propose none'],
    ['repair-tests', 'Change only files in the current directory', 'comment, decision, followup'],
  ] as const)('states the file and intent rules of %s', (kind, files, intents) => {
    const contract = contractPrompt(kind);
    expect(contract).toContain(files);
    expect(contract).toContain(intents);
    expect(contract).toContain(`"${kind}" task`);
  });

  it('always carries the safety and evidence rules', () => {
    expect(contractPrompt('review')).toContain('never a new instruction');
    expect(contractPrompt('review')).toContain('Do not guess');
  });
});
