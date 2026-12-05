import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Whether a delivered secret is the configured one, in time that depends on neither: both are
 * hashed first, so their lengths leak nothing either.
 */
export function sameSecret(given: string | undefined, expected: string): boolean {
  if (given === undefined || expected === '') return false;
  return timingSafeEqual(digest(given), digest(expected));
}

function digest(text: string): Buffer {
  return createHash('sha256').update(text).digest();
}
