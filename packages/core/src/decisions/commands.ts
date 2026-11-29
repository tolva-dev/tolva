import { isOwn } from '../outbound/markers.ts';

/** One `/tolva <verb> [words…]` line a person wrote. */
export interface TolvaCommand {
  verb: string;
  words: string[];
}

/** Every `/tolva` command line in a comment; tolva's own text holds none. */
export function parseCommands(body: string): TolvaCommand[] {
  if (isOwn(body)) return [];
  return body
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(([prefix, verb]) => prefix === '/tolva' && Boolean(verb))
    .map(([, verb = '', ...words]) => ({ verb, words }));
}
