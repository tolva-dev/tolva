import { describe, expect, it } from 'vitest';
import { classifyBodyLimit, classifyTask } from './classify-task.ts';

describe('classifyTask', () => {
  it('attaches the work, cut to the limit, and the candidate work types', () => {
    const work = { number: 7, title: 'Crash', body: 'x'.repeat(classifyBodyLimit + 10) };
    const task = classifyTask(work, [{ id: 'bug-fix', summary: 'A bug' }], {
      repository: 'o/r',
      head: 'abc',
    });
    expect(task).toMatchObject({ kind: 'classify-work', mode: 'judgment' });
    const [text, types] = task.context.attachments;
    expect(text?.text).toHaveLength('Crash\n\n'.length + classifyBodyLimit);
    expect(types).toEqual({ name: 'Work types', text: '- bug-fix: A bug' });
  });
});
