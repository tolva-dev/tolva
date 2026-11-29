import { createSign } from 'node:crypto';

const clockSkewSeconds = 60;
const lifetimeSeconds = 540;

/** A JSON Web Token that authenticates as the GitHub App itself, valid for under ten minutes. */
export function appJwt(appId: string, privateKey: string, now: number = Date.now()): string {
  const iat = Math.floor(now / 1000) - clockSkewSeconds;
  const claims = {
    iat,
    exp: iat + clockSkewSeconds + lifetimeSeconds,
    iss: /^\d+$/.test(appId) ? Number(appId) : appId,
  };
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(privateKey, 'base64url');
  return `${unsigned}.${signature}`;
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}
