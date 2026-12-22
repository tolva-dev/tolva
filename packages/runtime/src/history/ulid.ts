import { randomBytes } from 'node:crypto';

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A ULID: 48 bits of milliseconds and 80 random bits in Crockford base32, so ids sort by time. */
export function ulid(now: number = Date.now(), random: Uint8Array = randomBytes(10)): string {
  return encodeTime(now) + encodeRandom(random);
}

function encodeTime(ms: number): string {
  return Array.from(
    { length: 10 },
    (_, index) => alphabet[Math.floor(ms / 32 ** (9 - index)) % 32],
  ).join('');
}

function encodeRandom(bytes: Uint8Array): string {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return Array.from(
    { length: 16 },
    (_, index) => alphabet[parseInt(bits.slice(index * 5, index * 5 + 5), 2)],
  ).join('');
}
