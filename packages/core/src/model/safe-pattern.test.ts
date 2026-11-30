import { describe, expect, it } from 'vitest';
import { unsafePatternReason } from './safe-pattern.ts';

describe('unsafePatternReason', () => {
  it.each([
    String.raw`\d{4}-\d{2}-\d{2}T[\d:.]+Z`,
    String.raw`/tmp/[^ ]+`,
    String.raw`(\d+)ms`,
    String.raw`(?:took|ran) \d+ ?s`,
    String.raw`(ab)?c`,
    String.raw`(a+)?`,
    String.raw`[(+*)]+`,
    String.raw`\(a+\)+`,
    String.raw`(?<year>\d{4})`,
  ])('accepts %s', (pattern) => {
    expect(unsafePatternReason(pattern)).toBeUndefined();
  });

  it.each([
    ['(', 'is not a valid regular expression'],
    [String.raw`(a)\1`, 'uses a backreference'],
    [String.raw`(?<a>x)\k<a>`, 'uses a backreference'],
    ['a(?=b)', 'uses a lookaround'],
    ['(?<!a)b', 'uses a lookaround'],
    ['(a+)+$', 'repeats a group'],
    ['(a|aa)*', 'repeats a group'],
    [String.raw`(?:\s*x)+`, 'repeats a group'],
    ['((a)+b){2,}', 'repeats a group'],
    ['(x(a*))+', 'repeats a group'],
  ])('refuses %s', (pattern, reason) => {
    expect(unsafePatternReason(pattern)).toContain(reason);
  });
});
