import type { IncomingMessage } from 'node:http';
import { clientScript } from './ui/client.ts';
import { styles } from './ui/styles.ts';

/**
 * What every page may load: its own stylesheet and script, nothing inline, nothing from elsewhere,
 * and it may not be framed. Inline SVG is markup, not script, so the charts still draw.
 */
export const contentPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const pageHeaders = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': contentPolicy,
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

/** The favicon: the app icon, a night tile with sodium strokes and the ice dot. */
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#070B14"/><path d="M12 16 H52 L37 34 V46 H27 V34 Z" fill="none" stroke="#FFB547" stroke-width="4" stroke-linejoin="round"/><path d="M19 24 H45" stroke="#FFB547" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="54" r="3.2" fill="#A8E6FF"/></svg>`;

/** The static files the pages load, by path. */
export const assets: Record<string, { type: string; body: string }> = {
  '/assets/app.css': { type: 'text/css; charset=utf-8', body: styles },
  '/assets/app.js': { type: 'text/javascript; charset=utf-8', body: clientScript },
  '/assets/mark.svg': { type: 'image/svg+xml', body: icon },
};

/**
 * A request another site makes the browser send without showing it, such as an image or a
 * script tag pointing here: refused, so no other site can make this server read or measure.
 * A person following a link here (a document navigation) and tools without the header pass.
 */
export function embeddedElsewhere(request: IncomingMessage): boolean {
  const site = request.headers['sec-fetch-site'];
  const dest = request.headers['sec-fetch-dest'];
  return (site === 'cross-site' || site === 'same-site') && dest !== 'document';
}

/** Sent by this server's own pages, typed into the address bar, or by a tool without the header. */
export function sentFromHere(request: IncomingMessage): boolean {
  const site = request.headers['sec-fetch-site'];
  return site === undefined || site === 'same-origin' || site === 'none';
}
