import { describe, expect, it } from 'vitest';
import { computeStreak } from '../src/core/streak';
import { day } from './helpers';

// Nov 2026: Mon 16, Tue 17, Wed 18, Thu 19, Fri 20, Sat 21, Sun 22, Mon 23.
const days = (...d: number[]) => d.map((n) => `2026-11-${String(n).padStart(2, '0')}`);
const at = (d: number, h = 12) => day(2026, 11, d, h).getTime();

describe('computeStreak', () => {
  it('is zero with no study', () => {
    expect(computeStreak([], at(19))).toMatchObject({ current: 0, best: 0, todayDone: false });
  });

  it('counts consecutive days', () => {
    expect(computeStreak(days(16, 17, 18, 19), at(19))).toMatchObject({ current: 4, best: 4, todayDone: true });
  });

  it('stays alive while today is still open', () => {
    expect(computeStreak(days(16, 17, 18), at(19))).toMatchObject({ current: 3, todayDone: false });
  });

  it('covers one missed day with the weekly freeze', () => {
    const s = computeStreak(days(16, 17, 19), at(19));
    expect(s.current).toBe(3);
    expect(s.frozenDays).toEqual(days(18));
    expect(s.freezeAvailable).toBe(false);
  });

  it('breaks on two missed days in a row', () => {
    expect(computeStreak(days(16, 17, 20), at(20)).current).toBe(1);
  });

  it('breaks on a second miss in the same week', () => {
    // Missed Tue 17 (frozen) and Thu 19 (no freeze left).
    expect(computeStreak(days(16, 18, 20), at(20)).current).toBe(1);
  });

  it('gives a fresh freeze each Monday', () => {
    // Missed Wed 18 (week of 16th) and Tue 24 (week of 23rd): both covered.
    const s = computeStreak(days(16, 17, 19, 20, 21, 22, 23, 25), at(25));
    expect(s.current).toBe(8);
    expect(s.frozenDays).toEqual(['2026-11-18', '2026-11-24']);
  });

  it('reports freezeAvailable as false on Monday when Sunday was frozen', () => {
    // Active Mon 16..Sat 21, missed Sun 22 (frozen). On Mon 23 before studying,
    // missing Mon 23 would be a 2nd consecutive miss and break the streak, so no freeze can cover today.
    const monBefore = computeStreak(days(16, 17, 18, 19, 20, 21), at(23));
    expect(monBefore.current).toBe(6);
    expect(monBefore.frozenDays).toEqual(days(22));
    expect(monBefore.freezeAvailable).toBe(false);
    // Once Mon 23 is studied, this week's freeze is available again.
    const monAfter = computeStreak(days(16, 17, 18, 19, 20, 21, 23), at(23));
    expect(monAfter.current).toBe(7);
    expect(monAfter.freezeAvailable).toBe(true);
  });

  it('remembers the best streak after a break', () => {
    expect(computeStreak(days(1, 2, 3, 4, 5, 9, 10), at(10))).toMatchObject({ current: 2, best: 5 });
  });

  it('uses local midnight for day boundaries', () => {
    // 11:59 pm and 12:01 am are different days.
    const late = day(2026, 11, 18, 23, 59).getTime();
    const early = day(2026, 11, 19, 0, 1).getTime();
    expect(new Date(late).getDate()).toBe(18);
    expect(computeStreak(days(17, 18), early)).toMatchObject({ current: 2, todayDone: false });
  });
});
