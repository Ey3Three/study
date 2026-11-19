import { describe, expect, it } from 'vitest';
import { replay } from '../src/core/replay';
import { day, ev } from './helpers';

const DAY = 86_400_000;
const dueIn = (events: Parameters<typeof replay>[0], key = 'mi/mi-001') => {
  const { progress } = replay(events);
  const p = progress.get(key)!;
  return (p.fsrs.due.getTime() - p.lastTs!) / DAY;
};

describe('FSRS scheduling through replay', () => {
  it('spaces a card further out after each Good', () => {
    const first = ev(day(2026, 11, 1), 3);
    const gap1 = dueIn([first]);
    const second = ev(new Date(first.ts + Math.ceil(gap1) * DAY), 3);
    const gap2 = dueIn([first, second]);
    const third = ev(new Date(second.ts + Math.ceil(gap2) * DAY), 3);
    const gap3 = dueIn([first, second, third]);
    expect(gap1).toBeGreaterThanOrEqual(1);
    expect(gap2).toBeGreaterThan(gap1);
    expect(gap3).toBeGreaterThan(gap2);
  });

  it('brings a card back soon after Again', () => {
    const first = ev(day(2026, 11, 1), 3);
    const second = ev(new Date(first.ts + 20 * DAY), 3);
    const lapse = ev(new Date(second.ts + 60 * DAY), 1);
    const before = dueIn([first, second]);
    const after = dueIn([first, second, lapse]);
    expect(before).toBeGreaterThan(5);
    expect(after).toBeLessThan(before / 2);
    expect(after).toBeLessThanOrEqual(3);
  });

  it('ignores practice reviews and early reviews for the schedule and XP', () => {
    const first = ev(day(2026, 11, 1), 3);
    const practice = ev(day(2026, 11, 1, 10), 1, { mode: 'practice' });
    const early = ev(day(2026, 11, 1, 11), 1); // marked due, but the card isn't due yet
    const { scored } = replay([first, practice, early]);
    expect(scored.map((s) => s.scheduled)).toEqual([true, false, false]);
    expect(scored.map((s) => s.xp)).toEqual([5, 0, 0]);
    const dueAt = (events: Parameters<typeof replay>[0]) => replay(events).progress.get('mi/mi-001')!.fsrs.due.getTime();
    expect(dueAt([first, practice, early])).toBe(dueAt([first]));
  });

  it('counts the same card reviewed on two devices only once', () => {
    const first = ev(day(2026, 11, 1), 3);
    const laterDays = Math.ceil(dueIn([first])) + 1;
    const phone = ev(new Date(first.ts + laterDays * DAY), 3);
    const laptop = ev(new Date(phone.ts + 60_000), 3);
    const { scored } = replay([first, phone, laptop]);
    expect(scored[1].xp).toBeGreaterThan(0);
    expect(scored[2].xp).toBe(0);
    expect(scored[2].scheduled).toBe(false);
  });

  it('pays more for a long-overdue recall than an on-time one', () => {
    const first = ev(day(2026, 1, 1), 3);
    const gap = Math.ceil(dueIn([first]));
    const onTime = replay([first, ev(new Date(first.ts + gap * DAY), 3)]).scored[1].xp;
    const overdue = replay([first, ev(new Date(first.ts + 90 * DAY), 3)]).scored[1].xp;
    expect(overdue).toBeGreaterThan(onTime);
  });

  it('replays in time order whatever order the log arrives in', () => {
    const a = ev(day(2026, 11, 1), 3);
    const b = ev(day(2026, 11, 9), 3);
    expect(replay([b, a]).scored.map((s) => s.xp)).toEqual(replay([a, b]).scored.map((s) => s.xp));
  });
});
