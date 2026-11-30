import type { ForgeSite } from '@tolva/plugin';

/** The site part of a forge alone, as plain data a result can carry. */
export function siteOf({ name, web, limits }: ForgeSite): ForgeSite {
  return { name, web, limits };
}
