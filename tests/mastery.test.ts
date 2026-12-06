import { describe, expect, it } from 'vitest';
import { computeBadges } from '../src/core/badges';
import { makeMark, sanitizeEvents } from '../src/core/log';
import { computeMarks, NO_MARKS } from '../src/core/marks';
import { conceptInfo, isLeech, LEECH_LAPSES } from '../src/core/mastery';
import { replay } from '../src/core/replay';
import { computeStats } from '../src/core/stats';
import type { Deck, LogEvent } from '../src/core/types';
import { day, ev } from './helpers';

const DAY = 86_400_000;
const deck: Deck = {
  id: 'sh',
  title: 'Shoulder',
  concepts: [{ id: 'joints', label: 'Joints' }],
  cards: [
    { id: 'a', type: 'flip', front: 'fa', back: 'b', concept: 'joints' },
    { id: 'b', type: 'flip', front: 'fb', back: 'b', concept: 'joints' },
    { id: 'gap', type: 'flip', front: 'fg', back: 'GAP', concept: 'joints' },
  ],
};

/** Reviews a card with Good each time it comes due, until `until`. */
function goodUntil(cardId: string, start: Date, until: number): LogEvent[] {
  const out: LogEvent[] = [];
  let t = start.getTime();
  while (t < until) {
    out.push(ev(new Date(t), 3, { deckId: 'sh', cardId }));
    const p = replay(out).progress.get(`sh/${cardId}`)!;
    t = p.fsrs.due.getTime() + 60_000;
  }
  return out;
}

const stageOf = (events: LogEvent[]) => conceptInfo(deck, replay(events).progress, computeMarks(events))[0];

describe('mastery stages', () => {
  it('starts new, becomes rookie once studied', () => {
    expect(stageOf([]).stage).toBe('new');
    expect(stageOf([makeMark({ mark: 'studied', on: true, deckId: 'sh', target: 'joints' }, 1)]).stage).toBe('rookie');
  });

  it('reaches ranger only when every playable card holds for a week (GAP cards are ignored)', () => {
    const start = day(2026, 1, 1);
    const end = start.getTime() + 60 * DAY;
    const onlyA = goodUntil('a', start, end);
    expect(stageOf(onlyA).stage).toBe('rookie');
    const both = [...onlyA, ...goodUntil('b', start, end)];
    const info = stageOf(both);
    expect(info.playable).toHaveLength(2);
    expect(info.stage).toBe('ranger');
  });

  it('is retired only when you mark it, and the mark can be undone', () => {
    const studied = makeMark({ mark: 'studied', on: true, deckId: 'sh', target: 'joints' }, 1);
    const retired = makeMark({ mark: 'retired', on: true, deckId: 'sh', target: 'joints' }, 2);
    expect(stageOf([studied, retired]).stage).toBe('retired');
    const undo = makeMark({ mark: 'retired', on: false, deckId: 'sh', target: 'joints' }, 3);
    expect(stageOf([studied, retired, undo]).stage).toBe('rookie');
  });

  it('a retired mark on a concept you never studied does nothing', () => {
    expect(stageOf([makeMark({ mark: 'retired', on: true, deckId: 'sh', target: 'joints' }, 1)]).stage).toBe('new');
  });
});

describe('leeches', () => {
  it(`tags a card after ${LEECH_LAPSES} lapses`, () => {
    const events: LogEvent[] = [];
    let t = day(2026, 1, 1).getTime();
    for (let i = 0; i <= LEECH_LAPSES; i++) {
      events.push(ev(new Date(t), i === 0 ? 3 : 1, { deckId: 'sh', cardId: 'a' }));
      t = replay(events).progress.get('sh/a')!.fsrs.due.getTime() + 60_000;
      // After each lapse, recall it once so the next Again counts as a fresh lapse.
      events.push(ev(new Date(t), 3, { deckId: 'sh', cardId: 'a' }));
      t = replay(events).progress.get('sh/a')!.fsrs.due.getTime() + 60_000;
    }
    const p = replay(events).progress.get('sh/a')!;
    expect(p.fsrs.lapses).toBeGreaterThanOrEqual(LEECH_LAPSES);
    expect(isLeech(p)).toBe(true);
  });
});

describe('marks in the log', () => {
  it('survive sanitizing, and replay ignores them for scheduling and XP', () => {
    const m = makeMark({ mark: 'suspended', on: true, deckId: 'sh', target: 'a' }, 5);
    const r = ev(day(2026, 1, 1), 3, { deckId: 'sh', cardId: 'a' });
    expect(sanitizeEvents([m, r, { id: 'x', ts: 1, deckId: 'sh', kind: 'mark', mark: 'bogus', on: true, target: 'a' }])).toEqual([m, r]);
    expect(replay([m, r]).scored).toHaveLength(1);
    expect(computeMarks([m]).suspended.has('sh/a')).toBe(true);
  });
});

describe('badges', () => {
  it('are earned by milestones, not by taps', () => {
    const none = computeBadges(computeStats([], Date.now()), [{ deck, info: conceptInfo(deck, new Map(), NO_MARKS) }]);
    expect(none.every((b) => !b.earned)).toBe(true);
    const start = day(2026, 1, 1);
    const events = [...goodUntil('a', start, start.getTime() + 60 * DAY), ...goodUntil('b', start, start.getTime() + 60 * DAY)];
    const { progress, scored } = replay(events);
    const badges = computeBadges(computeStats(scored, start.getTime() + 60 * DAY), [
      { deck, info: conceptInfo(deck, progress, computeMarks(events)) },
    ]);
    const earned = badges.filter((b) => b.earned).map((b) => b.id);
    expect(earned).toContain('first-ranger');
    expect(earned).toContain('deck-ranger');
    expect(earned).not.toContain('first-retired');
  });
});
