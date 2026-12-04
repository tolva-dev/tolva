/** When notifications go out: `notifications` in the owner config, without its channels. */
export interface NotificationSchedule {
  /** `daily` collects the items into one message a day; one message per item otherwise. */
  digest?: 'daily' | undefined;
  /** When the daily digest goes out, `HH:MM` local time; 09:00 when omitted. */
  at?: string | undefined;
  /** Local times between which nothing is sent; `from` after `to` spans midnight. */
  quiet?: { from: string; to: string } | undefined;
  /** An IANA time zone for `at` and `quiet`; the machine's when omitted. */
  timeZone?: string | undefined;
  /**
   * The channel's least time between two messages, in milliseconds, from its notifier: items that
   * come meanwhile wait and go out together. Every item goes out on its own when omitted.
   */
  interval?: number | undefined;
}

const defaultDigestAt = '09:00';

/** Whether `now` falls in the quiet hours; never without them, or when `from` equals `to`. */
export function inQuietHours(now: Date, schedule: NotificationSchedule): boolean {
  if (!schedule.quiet) return false;
  const minutes = localClock(now, schedule.timeZone).minutes;
  const from = minutesOf(schedule.quiet.from);
  const to = minutesOf(schedule.quiet.to);
  return from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}

/** Whether the daily digest is due: past `at` today, and none was sent earlier today. */
export function digestDue(
  now: Date,
  schedule: NotificationSchedule,
  lastSent: string | undefined,
): boolean {
  const today = localClock(now, schedule.timeZone);
  if (today.minutes < minutesOf(schedule.at ?? defaultDigestAt)) return false;
  return (
    lastSent === undefined || localClock(new Date(lastSent), schedule.timeZone).date < today.date
  );
}

/** Whether a paced channel may send again: nothing was sent yet, or the interval has passed. */
export function intervalDue(now: Date, interval: number, lastSent: string | undefined): boolean {
  return lastSent === undefined || now.getTime() - new Date(lastSent).getTime() >= interval;
}

/** `HH:MM` as minutes since midnight. */
export function minutesOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** The local date (`YYYY-MM-DD`) and minutes since midnight in the time zone. */
function localClock(now: Date, timeZone: string | undefined) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    ...(timeZone !== undefined && { timeZone }),
    ...{ year: 'numeric', month: '2-digit', day: '2-digit' },
    ...{ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? '00';
  const date = `${part('year')}-${part('month')}-${part('day')}`;
  return { date, minutes: Number(part('hour')) * 60 + Number(part('minute')) };
}
