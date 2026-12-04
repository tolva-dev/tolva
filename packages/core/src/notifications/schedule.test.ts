import { describe, expect, it } from 'vitest';
import { digestDue, inQuietHours, intervalDue, minutesOf } from './schedule.ts';

const utc = (time: string) => new Date(`2026-11-30T${time}:00.000Z`);

describe('inQuietHours', () => {
  it.each([
    ['inside a span over midnight', '23:30', { from: '22:00', to: '07:00' }, true],
    ['after midnight', '03:00', { from: '22:00', to: '07:00' }, true],
    ['at its end', '07:00', { from: '22:00', to: '07:00' }, false],
    ['inside a span in the day', '12:00', { from: '12:00', to: '13:00' }, true],
    ['outside a span in the day', '13:30', { from: '12:00', to: '13:00' }, false],
    ['with equal ends', '12:00', { from: '12:00', to: '12:00' }, false],
  ])('%s', (_name, time, quiet, expected) => {
    expect(inQuietHours(utc(time), { quiet, timeZone: 'UTC' })).toBe(expected);
  });

  it('is never quiet without quiet hours', () => {
    expect(inQuietHours(utc('03:00'), {})).toBe(false);
  });

  it('reads the hours in the time zone', () => {
    const quiet = { from: '22:00', to: '07:00' };
    expect(inQuietHours(utc('14:00'), { quiet, timeZone: 'Asia/Tokyo' })).toBe(true);
    expect(inQuietHours(utc('14:00'), { quiet, timeZone: 'UTC' })).toBe(false);
  });
});

describe('digestDue', () => {
  const schedule = { digest: 'daily' as const, timeZone: 'UTC' };

  it.each([
    ['before 09:00', '08:59', undefined, false],
    ['at 09:00 with none sent', '09:00', undefined, true],
    ['after one went out today', '18:00', '2026-11-30T09:01:00.000Z', false],
    ['when the last went out yesterday', '09:05', '2026-11-29T09:01:00.000Z', true],
  ])('%s', (_name, time, lastSent, expected) => {
    expect(digestDue(utc(time), schedule, lastSent)).toBe(expected);
  });

  it('honours `at`', () => {
    expect(digestDue(utc('07:00'), { ...schedule, at: '06:30' }, undefined)).toBe(true);
  });
});

describe('intervalDue', () => {
  it.each([
    ['nothing sent yet', undefined, true],
    ['sent within the interval', '2026-11-30T09:50:00.000Z', false],
    ['sent exactly one interval ago', '2026-11-30T09:45:00.000Z', true],
  ])('%s', (_name, lastSent, expected) => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    expect(intervalDue(now, 15 * 60_000, lastSent)).toBe(expected);
  });
});

describe('minutesOf', () => {
  it.each([
    ['00:00', 0],
    ['07:30', 450],
    ['23:59', 1439],
  ])('%s', (time, expected) => {
    expect(minutesOf(time)).toBe(expected);
  });
});
