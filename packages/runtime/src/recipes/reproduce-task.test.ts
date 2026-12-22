import { describe, expect, it } from 'vitest';
import { bugBodyLimit, reproduceTask } from './reproduce-task.ts';

const revision = { repository: 'o/r', head: 'abc' };

describe('reproduceTask', () => {
  it('attaches the report and the reproduction steps, cut to the limit', () => {
    const bug = {
      number: 7,
      title: 'Crash',
      body: 'x'.repeat(bugBodyLimit + 10),
      reproduction: 'run it',
    };
    const task = reproduceTask(bug, revision);
    expect(task).toMatchObject({ kind: 'reproduce-bug', mode: 'edit' });
    expect(task.context.attachments.map((a) => a.name)).toEqual(['Bug #7', 'Reproduction steps']);
    expect(task.context.attachments[0]?.text).toHaveLength('Crash\n\n'.length + bugBodyLimit);
  });

  it('leaves out reproduction steps the report did not give', () => {
    const task = reproduceTask({ number: 7, title: 't', body: 'b', reproduction: null }, revision);
    expect(task.context.attachments).toHaveLength(1);
  });
});
