import { describe, expect, it } from 'vitest';
import { readReleaseMarker, releaseMarker } from './release-marker.ts';

describe('release marker', () => {
  it('round-trips the version and the tag it is compared with', () => {
    const body = `notes\n${releaseMarker({ version: '1.2.0', since: 'v1.1.0' })}\n`;
    expect(readReleaseMarker(body)).toEqual({ version: '1.2.0', since: 'v1.1.0' });
    expect(readReleaseMarker(releaseMarker({ version: '0.1.0' }))).toEqual({ version: '0.1.0' });
  });

  it('refuses values that could break out of the marker', () => {
    expect(() => releaseMarker({ version: '1.0.0 -->' })).toThrow('Invalid release marker');
    expect(readReleaseMarker('<!-- tolva:release since=v1 -->')).toBeUndefined();
  });
});
