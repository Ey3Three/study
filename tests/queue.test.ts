import { describe, expect, it } from 'vitest';
import { buildQueue, interleave } from '../src/core/queue';
import { replay } from '../src/core/replay';
import type { Deck } from '../src/core/types';
import { day, ev } from './helpers';

const mc = (id: string, extra = {}) => ({ id, q: 'q', o: ['a', 'b'], c: 0, ...extra });
const deck: Deck = {
  id: 'mi',
  title: 'MI',
  cards: [mc('mi-001'), mc('mi-002'), mc('mi-003'), mc('mi-004', { x: 'GAP' }), mc('mi-005', { gaps: ['concept'] })],
};

describe('buildQueue', () => {
  it('keeps cards with gaps out of reviews', () => {
    const { progress, scored } = replay([]);
    const q = buildQueue([deck], progress, scored, day(2026, 11, 19).getTime(), 10);
    expect(q.fresh.map((i) => i.card.id)).toEqual(['mi-001', 'mi-002', 'mi-003']);
    expect(q.gaps.map((i) => i.card.id)).toEqual(['mi-004', 'mi-005']);
  });

  it('limits new cards per day, counting ones already started today', () => {
    const { progress, scored } = replay([ev(day(2026, 11, 19, 8), 3, { cardId: 'mi-001' })]);
    const q = buildQueue([deck], progress, scored, day(2026, 11, 19, 9).getTime(), 2);
    expect(q.fresh.map((i) => i.card.id)).toEqual(['mi-002']);
  });

  it('lists a learned card as due once its date arrives', () => {
    const { progress, scored } = replay([ev(day(2026, 11, 1), 3, { cardId: 'mi-001' })]);
    const q = buildQueue([deck], progress, scored, day(2026, 12, 30).getTime(), 0);
    expect(q.due.map((i) => i.card.id)).toEqual(['mi-001']);
  });
});

describe('interleave', () => {
  it('alternates decks', () => {
    const a = { id: 'a', title: 'A', cards: [] };
    const b = { id: 'b', title: 'B', cards: [] };
    const items = [{ deck: a, n: 1 }, { deck: a, n: 2 }, { deck: b, n: 3 }];
    expect(interleave(items).map((i) => i.n)).toEqual([1, 3, 2]);
  });
});
