import { describe, expect, it } from 'vitest';
import { python } from './index.ts';

const [spec] = python.typeEscapes ?? [];

describe('python escapes', () => {
  it.each([
    ['def f(x: Any) -> int:', true],
    ['def f() -> Any:', true],
    ['x = f()  # type: ignore', true],
    ['x = f()  #type:ignore[attr]', true],
    ['from typing import Any', false],
    ['class AnyThing: pass', false],
  ])('%s → %s', (line, escapes) => {
    expect(!!spec && (spec.code.test(line) || spec.directive.test(line))).toBe(escapes);
  });
});
