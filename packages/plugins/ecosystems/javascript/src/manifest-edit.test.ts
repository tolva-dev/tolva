import { describe, expect, it } from 'vitest';
import { withoutDependency } from './manifest-edit.ts';

describe('withoutDependency', () => {
  it('keeps key order, indentation, and the final newline', () => {
    const text =
      '{\n\t"b": 1,\n\t"dependencies": {\n\t\t"x": "1",\n\t\t"y": "2"\n\t},\n\t"a": 2\n}\n';
    expect(withoutDependency(text, 'dependencies', 'x')).toBe(
      '{\n\t"b": 1,\n\t"dependencies": {\n\t\t"y": "2"\n\t},\n\t"a": 2\n}\n',
    );
  });

  it.each([
    ['{"dependencies":{}}', 'dependencies'],
    ['{"name":"a"}', 'devDependencies'],
  ])('is undefined when %s does not list the package in %s', (text, field) => {
    expect(withoutDependency(text, field, 'x')).toBeUndefined();
  });
});
