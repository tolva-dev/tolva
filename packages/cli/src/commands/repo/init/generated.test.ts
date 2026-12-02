import { describe, expect, it } from 'vitest';
import { generatedState, refreshGenerated, refreshable, stampGenerated } from './generated.ts';

const workflow = { path: '.github/workflows/tolva.yml', content: 'on: push\n' };
const purpose = { path: '.tolva/purpose.md', content: '# Purpose\n\nOrders.\n' };
const stamped = stampGenerated(workflow).content;

describe('stampGenerated', () => {
  it.each([
    ['a YAML comment', workflow, /\n# tolva:generated [0-9a-f]{16}\n$/],
    ['an HTML comment in Markdown', purpose, /\n<!-- tolva:generated [0-9a-f]{16} -->\n$/],
  ])('ends the file with %s', (_name, file, pattern) => {
    expect(stampGenerated(file).content).toMatch(pattern);
    expect(stampGenerated(file).content.startsWith(file.content)).toBe(true);
  });
});

describe('generatedState', () => {
  it.each([
    ['what tolva wrote', stamped, 'untouched'],
    ['a line the owner changed', stamped.replace('push', 'pull_request'), 'edited'],
    ['a line the owner appended', `${stamped}# mine\n`, 'edited'],
    ['a file written before stamps', 'on: push\n', 'edited'],
  ])('is %s → %s', (_name, content, state) => {
    expect(generatedState(content)).toBe(state);
  });
});

describe('refreshGenerated', () => {
  const fresh = { ...workflow, content: 'on: [push, pull_request]\n' };
  it.each([
    ['a file nobody edited', stamped, 'refreshed'],
    ['a file already current', stampGenerated(fresh).content, 'unchanged'],
    ['a file the owner edited', 'on: push\n# mine\n', 'edited'],
    ['a file the owner removed', undefined, 'missing'],
  ])('rewrites %s only when it is untouched (%s)', (_name, current, kind) => {
    expect(refreshGenerated(current, fresh).kind).toBe(kind);
  });

  it('stamps the rewritten file again', () => {
    const next = refreshGenerated(stamped, fresh);
    expect(next).toEqual({ kind: 'refreshed', content: stampGenerated(fresh).content });
  });
});

describe('refreshable', () => {
  it.each([
    ['without a drafted purpose', false, [workflow.path]],
    ['with a drafted purpose', true, [purpose.path, workflow.path]],
  ])('picks the workflow, and the purpose %s', (_name, drafted, paths) => {
    const files = [{ path: '.tolva/config.yml', content: '' }, purpose, workflow];
    expect(refreshable(files, workflow, drafted).map((file) => file.path)).toEqual(paths);
  });
});
