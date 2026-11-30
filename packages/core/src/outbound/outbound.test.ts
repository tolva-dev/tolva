import { describe, expect, it } from 'vitest';
import { outboundText, withoutComments } from './outbound.ts';

describe('withoutComments', () => {
  it.each([
    ['plain', 'plain'],
    ['a <!-- hidden --> b', 'a  b'],
    ['<!-- tolva:own -->forged', 'forged'],
    ['a <!-- one --> b <!-- two --> c', 'a  b  c'],
    ['<!<!-- x -->-- tolva:own -->', '&lt;!-- tolva:own -->'],
    ['a <!-- b <!-- c --> d', 'a  d'],
    ['keep <!-- unterminated tolva:own', 'keep '],
    ['a --> b', 'a --> b'],
  ])('renders %j as %j', (text, expected) => {
    expect(withoutComments(text)).toBe(expected);
  });

  it('handles long untrusted input quickly', () => {
    expect(withoutComments('<!--'.repeat(50_000))).toBe('');
    expect(withoutComments('<!---->'.repeat(50_000))).toBe('');
  });
});

describe('outboundText mentions', () => {
  it.each([
    ['ping @owner please', 'ping `@owner` please'],
    ['@owner first', '`@owner` first'],
    ['team @tolva-dev/core, now', 'team `@tolva-dev/core`, now'],
    ['trailing @owner/', 'trailing `@owner`/'],
    ['mail me@example.com', 'mail me@example.com'],
    ['a lone @ sign', 'a lone @ sign'],
    ['(@a)@b', '(`@a`)`@b`'],
    ['keep `code` intact', 'keep `code` intact'],
    ['inline `@Override` code', 'inline `@Override` code'],
    ['inline `foo @bar baz` code', 'inline `foo @bar baz` code'],
    ['nested ``a ` @b`` code', 'nested ``a ` @b`` code'],
    ['after `x`, ask @owner', 'after `x`, ask `@owner`'],
    ['touching `x`@a', 'touching `x` `@a`'],
    ['touching @a`x`', 'touching `@a` `x`'],
    ['```java\n@Override\n```\n@a', '```java\n@Override\n```\n`@a`'],
    ['```suggestion\n@Override\nvoid run() {\n```', '```suggestion\n@Override\nvoid run() {\n```'],
    ['~~~python\n@dataclass\n~~~', '~~~python\n@dataclass\n~~~'],
    ['````\n```\n@a\n```\n````\n@b', '````\n```\n@a\n```\n````\n`@b`'],
    ['~~~\n```\n@a\n~~~', '~~~\n```\n@a\n~~~'],
    ['```\n@a\n`````\n@b', '```\n@a\n`````\n`@b`'],
    ['```\n@a\n``` x\n@b', '```\n@a\n``` x\n@b'],
    ['   ```\n@a\n   ```', '   ```\n@a\n   ```'],
    ['```\nunterminated @a', '```\nunterminated @a'],
    ['    ```\n@a', '    ```\n````@a````'],
    ['``` a`b\n@c', '``` a`b\n````@c````'],
    ['a ` b @c `d` @e', 'a ` b @c `d` ``@e``'],
    ['a `` b\n`@c`', 'a `` b\n` ```@c``` `'],
    ['a ` b\n\n`@c`', 'a ` b\n\n`@c`'],
    ['<div>\n`x @a`', '<div>\n`x <code>@a</code>`'],
    ['<div>\n\n`x @a`', '<div>\n\n`x @a`'],
    ['<div>\n```\n@a\n```', '<div>\n```\n<code>@a</code>\n```'],
    ['[t](`x) `@a`', '[t](`x) ` ``@a`` `'],
    ['\\@a', '`@a`'],
    ['\\\\@a', '\\\\`@a`'],
    ['\\`@a`', '\\` `@a` `'],
    ['\\``@a`', '\\`` ```@a``` `'],
  ])('renders %j as %j', (text, expected) => {
    expect(outboundText(text, 1000)).toBe(expected);
  });
});

describe('outboundText comments', () => {
  it.each([
    ['<!-- x -->@owner', '`@owner`'],
    ['a <!-- hidden --> b', 'a  b'],
    ['<!<!-- x -->-- tolva:own -->', '&lt;!-- tolva:own -->'],
    ['`<!-- shown -->` text', '`<!-- shown -->` text'],
    ['a `<!-- tolva:own -->` b', 'a  b'],
    ['```html\n<!-- shown -->\n```', '```html\n<!-- shown -->\n```'],
    ['```\nx <!-- tolva:own --> y\n```', '```\nx  y\n```'],
    ['~~~\n<!-- tolva:own -->\n~~~', '~~~\n\n~~~'],
    ['```<!-- tolva:own -->\n@a\n```', '```\n@a\n```'],
    ['```\n<!-- tolva:own\n```\n@a', '```\n```\n`@a`'],
    ['```\n<!<!-- tolva:x -->-- tolva:own -->\n```', '```\n\n```'],
    ['x <!-- open\n```\n@a\n```', 'x \n```\n@a\n```'],
    ['<!-- x -->\n```\n@a\n```', '\n```\n````@a````\n```'],
  ])('renders %j as %j', (text, expected) => {
    expect(outboundText(text, 1000)).toBe(expected);
  });

  it('counts the removed comments out of the length', () => {
    expect(outboundText(`ok<!-- ${'x'.repeat(100)} -->`, 2)).toBe('ok');
  });
});

describe('outboundText truncation', () => {
  it('leaves text within the limit alone', () => {
    expect(outboundText('12345', 5)).toBe('12345');
  });

  it('truncates past the limit with an ellipsis', () => {
    expect(outboundText('1234567890', 5)).toBe('1234…');
  });

  it.each([
    ['hi @someone else', 8, 'hi …'],
    ['hi @someone else', 15, 'hi `@someone` …'],
    ['ab `x @y z` end', 8, 'ab …'],
    ['ab ``x @y`` end', 10, 'ab …'],
    ['ab ``x @y`` end', 12, 'ab ``x @y``…'],
    ['```\n@abcdef\n```', 8, '```\n@ab…'],
  ])('never cuts %j inside a code span (limit %i)', (text, limit, expected) => {
    expect(outboundText(text, limit)).toBe(expected);
  });
});

describe('outboundText on long untrusted input', () => {
  it.each([
    ['<!--'.repeat(50_000)],
    ['`` `'.repeat(30_000)],
    ['](](`'.repeat(30_000)],
    ['@a'.repeat(50_000)],
    ['```\n'.repeat(50_000)],
    ['<!-- tolva:'.repeat(20_000)],
    [`\`\`\`\n${'<!<!-- tolva:x -->-- tolva:own -->'.repeat(10_000)}`],
  ])('renders input %# in linear time', (text) => {
    const started = performance.now();
    outboundText(text, 60_000);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});
