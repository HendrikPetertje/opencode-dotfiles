/** Pure helpers: how a trigger reads, and how the weekday picker maps to cron. No UI, no OpenCode imports. */

export type Trigger =
  | { type: 'at'; at: string; tz?: string }
  | { type: 'every'; every: string; tz?: string }
  | { type: 'cron'; cron: string; tz?: string }
  | { type: 'event'; server: string; event: string; args?: Record<string, unknown> };

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const DAY_ALIASES: Record<string, number[]> = {
  daily: [0, 1, 2, 3, 4, 5, 6],
  everyday: [0, 1, 2, 3, 4, 5, 6],
  weekdays: [1, 2, 3, 4, 5],
  weekends: [0, 6],
};

export interface DaysSchedule {
  days: number[];
  hour: number;
  minute: number;
}

/** "mon,tue", "mon-fri", "weekdays", "daily" -> sorted day numbers (0 = Sunday); undefined when it isn't days. */
export function parseDays(input: string): number[] | undefined {
  const text = input.trim().toLowerCase();
  if (DAY_ALIASES[text]) return DAY_ALIASES[text];
  const index = (name: string) => DAY_NAMES.findIndex((day) => day.toLowerCase() === name.slice(0, 3));
  const found = new Set<number>();
  for (const part of text.split(/[\s,]+/).filter(Boolean)) {
    const [from, to] = part.split('-');
    const start = index(from);
    if (start === -1) return undefined;
    if (to === undefined) {
      found.add(start);
      continue;
    }
    const end = index(to);
    if (end === -1) return undefined;
    for (let day = start; ; day = (day + 1) % 7) {
      found.add(day);
      if (day === end) break;
    }
  }
  return found.size ? [...found].sort((a, b) => a - b) : undefined;
}

/** "9:00", "09:00" or "9" -> hour and minute. */
export function parseTime(input: string): { hour: number; minute: number } | undefined {
  const match = /^(\d{1,2})(?::(\d{2}))?$/.exec(input.trim());
  if (!match) return undefined;
  const hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  return hour < 24 && minute < 60 ? { hour, minute } : undefined;
}

export function daysToCron({ days, hour, minute }: DaysSchedule): string {
  const all = days.length === 7;
  return `${minute} ${hour} * * ${all ? '*' : days.join(',')}`;
}

/** The cron of a weekday picker ("M H * * days"), or undefined for any other cron. */
export function cronToDays(cron: string): DaysSchedule | undefined {
  const match = /^(\d{1,2}) (\d{1,2}) \* \* ([\d,*-]+)$/.exec(cron.trim());
  if (!match) return undefined;
  const days = new Set<number>();
  for (const part of match[3].split(',')) {
    if (part === '*') for (let day = 0; day < 7; day++) days.add(day);
    else {
      const [from, to = from] = part.split('-').map(Number);
      if (Number.isNaN(from) || Number.isNaN(to) || from > 7 || to > 7 || from > to) return undefined;
      for (let day = from; day <= to; day++) days.add(day % 7);
    }
  }
  const hour = Number(match[2]);
  const minute = Number(match[1]);
  if (hour > 23 || minute > 59) return undefined;
  return { days: [...days].sort((a, b) => a - b), hour, minute };
}

export function formatClock(hour: number, minute: number): string {
  const suffix = hour < 12 ? 'AM' : 'PM';
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function formatDays(days: number[]): string {
  const key = days.join(',');
  if (key === '0,1,2,3,4,5,6') return 'Daily';
  if (key === '1,2,3,4,5') return 'Weekdays';
  if (key === '0,6') return 'Weekends';
  return days.map((day) => DAY_NAMES[day]).join(', ');
}

/** "Weekdays at 9:00 AM", "Every 2 hours", "Once at 2026-10-27T09:00", and "cron" followed by the expression for any other cron. */
export function describeTrigger(trigger: Trigger): string {
  switch (trigger.type) {
    case 'at':
      return `Once ${/^in /i.test(trigger.at) ? trigger.at : `at ${trigger.at}`}`;
    case 'every':
      return `Every ${trigger.every.replace(/^1 /, '')}`;
    case 'cron': {
      const days = cronToDays(trigger.cron);
      return days ? `${formatDays(days.days)} at ${formatClock(days.hour, days.minute)}` : `cron ${trigger.cron}`;
    }
    case 'event':
      return `On ${trigger.server}: ${trigger.event}`;
  }
}

/** "in 11 hours", "in 5 minutes", "2 days ago"; relative to `now`. */
export function relativeTime(at: number, now = Date.now()): string {
  const diff = at - now;
  const abs = Math.abs(diff);
  const units: [string, number][] = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ];
  let text = 'moments';
  for (const [name, size] of units) {
    if (abs >= size) {
      const count = Math.floor(abs / size);
      text = `${count} ${name}${count === 1 ? '' : 's'}`;
      break;
    }
  }
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

export function formatDateTime(at: number, timeZone?: string): string {
  try {
    return new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone });
  } catch {
    return new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  }
}
