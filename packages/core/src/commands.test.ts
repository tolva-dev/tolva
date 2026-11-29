import { describe, expect, it } from 'vitest';
import { parseCommands } from './commands.ts';

describe('parseCommands', () => {
  it.each([
    ['/tolva accept', [{ verb: 'accept', words: [] }]],
    ['/tolva accept  abc123 because', [{ verb: 'accept', words: ['abc123', 'because'] }]],
    ['Looks fine.\n/tolva accept abc\nthanks', [{ verb: 'accept', words: ['abc'] }]],
    ['  /tolva reject  too wide ', [{ verb: 'reject', words: ['too', 'wide'] }]],
    [
      '/tolva choose b\n/tolva park',
      [
        { verb: 'choose', words: ['b'] },
        { verb: 'park', words: [] },
      ],
    ],
  ])('parses %j', (body, expected) => {
    expect(parseCommands(body)).toEqual(expected);
  });

  it.each(['please /tolva accept', '> /tolva accept', '/tolvaaccept', '/tolva', 'no command'])(
    'finds nothing in %j',
    (body) => {
      expect(parseCommands(body)).toEqual([]);
    },
  );

  it('reads nothing from text tolva wrote', () => {
    expect(parseCommands('<!-- tolva:verify -->\n/tolva accept')).toEqual([]);
  });
});
