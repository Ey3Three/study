import { describe, expect, it } from 'vitest';
import { buildQueue, forecast, interleave, isHeavyWeek } from '../src/core/queue';
import { computeMarks, NO_MARKS } from '../src/core/marks';
import { makeMark } from '../src/core/log';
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
    const q = buildQueue([deck], progress, scored, day(2026, 11, 19).getTime(), 10, NO_MARKS);
    expect(q.fresh.map((i) => i.card.id).sort()).toEqual(['mi-001', 'mi-002', 'mi-003']);
    expect(q.gaps.map((i) => i.card.id)).toEqual(['mi-004', 'mi-005']);
  });

  it('limits new cards per day, counting ones already started today', () => {
    const { progress, scored } = replay([ev(day(2026, 11, 19, 8), 3, { cardId: 'mi-001' })]);
    const q = buildQueue([deck], progress, scored, day(2026, 11, 19, 9).getTime(), 2, NO_MARKS);
    expect(q.fresh).toHaveLength(1);
    expect(q.fresh[0].card.id).not.toBe('mi-001');
  });

  it('lists a learned card as due once its date arrives', () => {
    const { progress, scored } = replay([ev(day(2026, 11, 1), 3, { cardId: 'mi-001' })]);
    const q = buildQueue([deck], progress, scored, day(2026, 12, 30).getTime(), 0, NO_MARKS);
    expect(q.due.map((i) => i.card.id)).toEqual(['mi-001']);
  });
});

const shoulder: Deck = {
  id: 'sh',
  title: 'Shoulder',
  concepts: [{ id: 'joints', label: 'Joints' }, { id: 'cuff', label: 'Rotator cuff' }],
  cards: [
    { id: 'sh-1', type: 'flip', front: 'f1', back: 'b', concept: 'joints' },
    { id: 'sh-2', type: 'flip', front: 'f2', back: 'b', concept: 'cuff' },
    { id: 'sh-3', type: 'flip', front: 'f3', back: 'b' },
  ],
};

describe('concept unlock', () => {
  const now = day(2026, 11, 19).getTime();

  const focusAll = [
    makeMark({ mark: 'focus', on: true, deckId: 'sh', target: 'joints' }, now - 5000),
    makeMark({ mark: 'focus', on: true, deckId: 'sh', target: 'cuff' }, now - 5000),
  ];

  it('holds back new cards until their concept is studied; cards with no concept are open', () => {
    const { progress, scored } = replay([]);
    const q = buildQueue([shoulder], progress, scored, now, 10, computeMarks(focusAll));
    expect(q.fresh.map((i) => i.card.id)).toEqual(['sh-3']);
    expect(q.locked.map((i) => i.card.id).sort()).toEqual(['sh-1', 'sh-2']);
  });

  it('unlocks a concept once you mark it studied, and locks it again if you undo', () => {
    const on = makeMark({ mark: 'studied', on: true, deckId: 'sh', target: 'joints' }, now - 1000);
    const { progress, scored } = replay([on]);
    let q = buildQueue([shoulder], progress, scored, now, 10, computeMarks([...focusAll, on]));
    expect(q.fresh.map((i) => i.card.id).sort()).toEqual(['sh-1', 'sh-3']);
    const off = makeMark({ mark: 'studied', on: false, deckId: 'sh', target: 'joints' }, now - 500);
    q = buildQueue([shoulder], progress, scored, now, 10, computeMarks([...focusAll, off, on]));
    expect(q.fresh.map((i) => i.card.id)).toEqual(['sh-3']);
  });

  it('treats a concept you already started as unlocked', () => {
    const events = [ev(day(2026, 11, 1), 3, { deckId: 'sh', cardId: 'sh-2' })];
    const { progress, scored } = replay(events);
    const q = buildQueue([shoulder], progress, scored, now, 10, computeMarks(focusAll));
    expect(q.locked.map((i) => i.card.id)).toEqual(['sh-1']);
  });

  it('adds new cards only from focus concepts; the rest wait as unfocused', () => {
    const studied = ['joints', 'cuff'].map((t) => makeMark({ mark: 'studied', on: true, deckId: 'sh', target: t }, now - 4000));
    const { progress, scored } = replay([]);
    const focus = makeMark({ mark: 'focus', on: true, deckId: 'sh', target: 'cuff' }, now - 3000);
    let q = buildQueue([shoulder], progress, scored, now, 10, computeMarks([...studied, focus]));
    expect(q.fresh.map((i) => i.card.id).sort()).toEqual(['sh-2', 'sh-3']);
    expect(q.unfocused.map((i) => i.card.id)).toEqual(['sh-1']);
    const stop = makeMark({ mark: 'focus', on: false, deckId: 'sh', target: 'cuff' }, now - 2000);
    q = buildQueue([shoulder], progress, scored, now, 10, computeMarks([...studied, focus, stop]));
    expect(q.fresh.map((i) => i.card.id)).toEqual(['sh-3']);
  });

  it('keeps reviewing started cards of a concept that is not a focus', () => {
    const { progress, scored } = replay([ev(day(2026, 10, 1), 3, { deckId: 'sh', cardId: 'sh-1' })]);
    const q = buildQueue([shoulder], progress, scored, now, 10, NO_MARKS);
    expect(q.due.map((i) => i.card.id)).toEqual(['sh-1']);
  });

  it('keeps suspended cards out of due and new', () => {
    const events = [ev(day(2026, 10, 1), 3, { deckId: 'sh', cardId: 'sh-3' })];
    const sus = makeMark({ mark: 'suspended', on: true, deckId: 'sh', target: 'sh-3' }, now - 1);
    const { progress, scored } = replay([...events, sus]);
    const q = buildQueue([shoulder], progress, scored, now, 10, computeMarks([sus]));
    expect(q.due).toEqual([]);
    expect(q.fresh).toEqual([]);
    expect(q.suspended.map((i) => i.card.id)).toEqual(['sh-3']);
  });

  it('orders new cards the same way all day, and differently on another day', () => {
    const many: Deck = { id: 'm', title: 'M', cards: Array.from({ length: 20 }, (_, i) => mc(`c${i}`)) };
    const { progress, scored } = replay([]);
    const ids = (t: number) => buildQueue([many], progress, scored, t, 20, NO_MARKS).fresh.map((i) => i.card.id);
    expect(ids(day(2026, 11, 19, 8).getTime())).toEqual(ids(day(2026, 11, 19, 20).getTime()));
    expect(ids(day(2026, 11, 19).getTime())).not.toEqual(ids(day(2026, 11, 20).getTime()));
  });
});

describe('forecast', () => {
  it('counts scheduled reviews per day, with overdue ones today', () => {
    const events = [
      ev(day(2026, 9, 1), 3, { cardId: 'mi-001' }), // long overdue by Nov 19
      ev(day(2026, 11, 18), 3, { cardId: 'mi-002' }), // comes back in a few days
    ];
    const { progress } = replay(events);
    const counts = forecast([deck], progress, NO_MARKS, day(2026, 11, 19).getTime());
    expect(counts).toHaveLength(7);
    expect(counts[0]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it('flags a heavy week only past the limit, and never when the limit is off', () => {
    expect(isHeavyWeek([100, 0, 0, 0, 0, 0, 0], 10, 150)).toBe(false); // 100 + 20
    expect(isHeavyWeek([140, 0, 0, 0, 0, 0, 0], 10, 150)).toBe(true);
    expect(isHeavyWeek([999, 0, 0, 0, 0, 0, 0], 10, 0)).toBe(false);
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
