import { describe, expect, it } from 'vitest';
import { blocks } from './fences.ts';

const kinds = (text: string) => blocks(text).map((block) => `${block.kind}:${block.text}`);

describe('blocks', () => {
  it.each([
    ['', []],
    ['a\nb', ['prose:a\nb']],
    [
      'a\n```js\nx\ny\n```\nb',
      ['prose:a\n', 'fence:```js\n', 'code:x\ny\n', 'fence:```\n', 'prose:b'],
    ],
    ['~~~~\n~~~\n~~~~', ['fence:~~~~\n', 'code:~~~\n', 'fence:~~~~']],
    ['```\n~~~\n```', ['fence:```\n', 'code:~~~\n', 'fence:```']],
    ['```\nx', ['fence:```\n', 'code:x']],
    ['``\nx', ['prose:``\nx']],
    ['``` a`b\nx', ['prose:``` a`b\nx']],
    ['~~~ a`b\nx', ['fence:~~~ a`b\n', 'code:x']],
    ['   ```\nx\n   ```', ['fence:   ```\n', 'code:x\n', 'fence:   ```']],
    ['    ```\nx', ['prose:    ```\nx']],
    ['```\nx\n``` y\n```', ['fence:```\n', 'code:x\n``` y\n', 'fence:```']],
    ['<div>\n```\nx', ['prose:<div>\n```\nx']],
    ['<div>\n\n```\nx', ['prose:<div>\n\n', 'fence:```\n', 'code:x']],
    ['a -->\n```\nx', ['prose:a -->\n```\nx']],
  ])('splits %j', (text, expected) => {
    expect(kinds(text)).toEqual(expected);
  });
});
