import { apiBase, type Request } from './client.ts';

/** One page of a Bitbucket list, and the address of the next one. */
interface Page<T> {
  values: T[];
  next?: string;
}

/** The items of a paged list, following `next` under the API until there are `max` of them. */
export async function paged<T>(request: Request, path: string, max = 100): Promise<T[]> {
  const page = await request<Page<T>>('GET', path);
  const next = page.next?.startsWith(`${apiBase}/`) ? page.next : undefined;
  if (!next || page.values.length >= max) return page.values.slice(0, max);
  const rest = await paged<T>(request, next, max - page.values.length);
  return [...page.values, ...rest];
}

/** A BBQL query, ready for a query string. */
export function query(q: string): string {
  return `q=${encodeURIComponent(q)}`;
}

/** A string literal in BBQL. */
export function literal(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/** Whether a request failed because Bitbucket has no such thing, such as a disabled issue tracker. */
export function missing(error: unknown): boolean {
  return / 404\b/.test(String(error));
}
