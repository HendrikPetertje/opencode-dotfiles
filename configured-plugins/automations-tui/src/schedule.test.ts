import { describe, expect, test } from 'bun:test';
import { cronToDays, daysToCron, describeTrigger, parseDays, parseTime, relativeTime } from './schedule.ts';

describe('days', () => {
  test('parses names, ranges and aliases', () => {
    expect(parseDays('mon-fri')).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays('Mon, wed')).toEqual([1, 3]);
    expect(parseDays('weekends')).toEqual([0, 6]);
    expect(parseDays('fri-mon')).toEqual([0, 1, 5, 6]);
    expect(parseDays('someday')).toBeUndefined();
  });
  test('round-trips with cron', () => {
    const cron = daysToCron({ days: [1, 2, 3, 4, 5], hour: 9, minute: 0 });
    expect(cron).toBe('0 9 * * 1,2,3,4,5');
    expect(cronToDays(cron)).toEqual({ days: [1, 2, 3, 4, 5], hour: 9, minute: 0 });
    expect(cronToDays('0 9 * * 1-5')?.days).toEqual([1, 2, 3, 4, 5]);
    expect(daysToCron({ days: [0, 1, 2, 3, 4, 5, 6], hour: 7, minute: 30 })).toBe('30 7 * * *');
  });
  test('rejects crons the picker cannot show', () => {
    expect(cronToDays('*/5 * * * *')).toBeUndefined();
    expect(cronToDays('0 9 1 * *')).toBeUndefined();
  });
});

test('parseTime', () => {
  expect(parseTime('09:05')).toEqual({ hour: 9, minute: 5 });
  expect(parseTime('9')).toEqual({ hour: 9, minute: 0 });
  expect(parseTime('24:00')).toBeUndefined();
  expect(parseTime('nine')).toBeUndefined();
});

test('describeTrigger', () => {
  expect(describeTrigger({ type: 'cron', cron: '0 9 * * 1-5' })).toBe('Weekdays at 9:00 AM');
  expect(describeTrigger({ type: 'cron', cron: '30 17 * * 1,3' })).toBe('Mon, Wed at 5:30 PM');
  expect(describeTrigger({ type: 'cron', cron: '*/5 * * * *' })).toBe('cron */5 * * * *');
  expect(describeTrigger({ type: 'every', every: '1 hour' })).toBe('Every hour');
  expect(describeTrigger({ type: 'at', at: 'in 10 minutes' })).toBe('Once in 10 minutes');
  expect(describeTrigger({ type: 'at', at: '2026-10-27T09:00' })).toBe('Once at 2026-10-27T09:00');
});

test('relativeTime', () => {
  expect(relativeTime(11 * 3_600_000, 0)).toBe('in 11 hours');
  expect(relativeTime(0, 2 * 86_400_000)).toBe('2 days ago');
});
