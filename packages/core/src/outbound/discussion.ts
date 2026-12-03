import { tolvaMarkerPrefix } from './markers.ts';
import { withoutMarkers } from './marker-strip.ts';

/** Where a Build discussion stands: rounds taken, and the spec revision the last one drafted. */
export interface DiscussionMark {
  round: number;
  /** The digest of the current spec draft; absent while there is none. */
  spec?: string;
  /** The digest of the plan recorded once the spec's features are `goal`; absent before. */
  plan?: string;
}

/** An idea's body split into tolva's running summary and the text people wrote around it. */
export interface DiscussionBody {
  mark?: DiscussionMark;
  /** The running summary between the markers, as tolva last wrote it. */
  summary: string;
  /** Everything else in the body: the person's original text. */
  text: string;
}

/** The marker that opens the running summary, carrying the discussion's state. */
export function discussionMarker({ round, spec, plan }: DiscussionMark): string {
  if (!Number.isInteger(round) || round < 0) throw new Error(`Invalid round: ${round}`);
  const digests = Object.entries({ spec, plan }).filter(([, value]) => value !== undefined);
  const bad = digests.find(([, value]) => !isDigest(value));
  if (bad) throw new Error(`Invalid ${bad[0]}: ${bad[1]}`);
  const fields = digests.map(([key, value]) => ` ${key}=${value}`).join('');
  return `${startPrefix}round=${round}${fields} -->`;
}

export const discussionEndMarker = `${tolvaMarkerPrefix}discussion-end -->`;

/** Pure: the body's running summary, its mark, and the person's text around them. */
export function readDiscussion(body: string): DiscussionBody {
  const start = body.indexOf(startPrefix);
  if (start < 0) return { summary: '', text: body.trim() };
  const close = body.indexOf(' -->', start);
  const mark = markOf(body.slice(start + startPrefix.length, close < 0 ? undefined : close));
  const end = body.indexOf(discussionEndMarker, start);
  if (close < 0 || end < 0) return { ...(mark && { mark }), summary: '', text: stripped(body) };
  const summary = body.slice(close + ' -->'.length, end).trim();
  const text = `${body.slice(0, start)}${body.slice(end + discussionEndMarker.length)}`;
  return { ...(mark && { mark }), summary, text: text.trim() };
}

/** Pure: the body with its running summary replaced, or put first, and the person's text kept. */
export function withDiscussion(body: string, mark: DiscussionMark, summary: string): string {
  const { text } = readDiscussion(body);
  const block = [discussionMarker(mark), summary.trim(), discussionEndMarker].join('\n');
  return text === '' ? block : `${block}\n\n${text}`;
}

const startPrefix = `${tolvaMarkerPrefix}discussion `;

function markOf(fields: string): DiscussionMark | undefined {
  const pairs = new Map(
    fields.split(' ').map((pair): [string, string] => {
      const [key = '', value = ''] = pair.split('=');
      return [key, value];
    }),
  );
  const round = Number(pairs.get('round'));
  if (!Number.isInteger(round) || round < 0) return undefined;
  const spec = pairs.get('spec');
  const plan = pairs.get('plan');
  return { round, ...(isDigest(spec) && { spec }), ...(isDigest(plan) && { plan }) };
}

function isDigest(value: string | undefined): value is string {
  return value !== undefined && /^[0-9a-f]+$/.test(value);
}

function stripped(body: string): string {
  return withoutMarkers(body).trim();
}
