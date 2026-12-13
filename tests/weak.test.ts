import { describe, expect, it } from 'vitest';
import { conceptsInProgress, dailyPlan, weakCards, weakestConcept } from '../src/core/weak';
import { buildQueue } from '../src/core/queue';
import { conceptInfo } from '../src/core/mastery';
import { makeNote } from '../src/core/log';
import { NO_MARKS } from '../src/core/marks';
import { computeNotes } from '../src/core/notes';
import { replay } from '../src/core/replay';
import type { Deck } from '../src/core/types';
import { day, ev } from './helpers';

const mc = (id: string, concept = 'c1') => ({ id, q: 'q', o: ['a', 'b'], c: 0, concept });
const deck: Deck = {
  id: 'mi',
  title: 'MI',
  concepts: [{ id: 'c1', label: 'First' }, { id: 'c2', label: 'Second' }],
  cards: [mc('mi-001'), mc('mi-002'), mc('mi-003'), mc('mi-004', 'c2')],
};

function setup(events: ReturnType<typeof ev>[], now: number) {
  const { progress, scored } = replay(events);
  const queue = buildQueue([deck], progress, scored, now, 10, NO_MARKS);
  const concepts = [{ deck, info: conceptInfo(deck, progress, NO_MARKS) }];
  return { progress, scored, queue, concepts };
}

describe('daily plan', () => {
  it('drills cards you missed lately and leaves due cards to the review', () => {
    const events = [
      ev(day(2026, 12, 1), 3, { cardId: 'mi-001' }),
      ev(day(2026, 12, 1), 3, { cardId: 'mi-002' }),
      ev(day(2026, 12, 3), 1, { cardId: 'mi-001' }),
    ];
    const now = day(2026, 12, 6).getTime();
    const { progress, scored, queue } = setup(events, now);
    const weak = weakCards([deck], progress, scored, queue, now);
    const due = new Set(queue.due.map((i) => i.card.id));
    for (const w of weak) expect(due.has(w.card.id)).toBe(false);
    const missed = weak.find((w) => w.card.id === 'mi-001');
    if (!due.has('mi-001')) expect(missed?.misses).toBe(1);
  });

  it('puts due cards first and points to the next concept to study', () => {
    const events = [ev(day(2026, 12, 1), 3, { cardId: 'mi-001' })];
    const now = day(2026, 12, 20).getTime();
    const s = setup(events, now);
    const plan = dailyPlan({ decks: [deck], ...s, newToday: [], now });
    expect(plan.steps[0].kind).toBe('due');
    expect(plan.steps.at(-1)?.kind).toBe('study');
    expect(plan.steps.at(-1)?.title).toMatch(/Second/);
  });

  it('is empty on a clear day with nothing to study', () => {
    const now = day(2026, 12, 6).getTime();
    const empty: Deck = { id: 'x', title: 'X', cards: [] };
    const { progress, scored } = replay([]);
    const queue = buildQueue([empty], progress, scored, now, 10, NO_MARKS);
    const plan = dailyPlan({ decks: [empty], progress, scored, queue, concepts: [{ deck: empty, info: [] }], newToday: [], now });
    expect(plan.steps).toEqual([]);
  });
});

describe('Sung features', () => {
  const info = (id: string, stage: string, extra: object = {}) =>
    ({ id, label: id, stage, cards: [], playable: [mc(`${id}-1`, id)], started: 1, steady: 0, dumps: [], clean: false, ...extra }) as never;

  it('counts started, unsteady concepts as in progress', () => {
    const busy = conceptsInProgress([{ deck, info: [info('a', 'rookie'), info('b', 'rookie', { steady: 1 }), info('c', 'new')] }]);
    expect(busy.map((b) => b.concept.id)).toEqual(['a']);
  });

  it('turns the next concept into a preview when you are at the concept cap', () => {
    const now = day(2026, 12, 6).getTime();
    const { progress, scored, queue } = setup([], now);
    const concepts = [{ deck, info: [info('a', 'rookie'), info('b', 'rookie'), info('c', 'new')] }];
    const capped = dailyPlan({ decks: [deck], progress, scored, queue, concepts, newToday: [], now, conceptCap: 2 });
    expect(capped.steps.at(-1)?.kind).toBe('preview');
    const open = dailyPlan({ decks: [deck], progress, scored, queue, concepts, newToday: [], now, conceptCap: 0 });
    expect(open.steps.at(-1)?.kind).toBe('study');
  });

  it('weights weakestConcept by importance rating', () => {
    const now = day(2026, 12, 12).getTime();
    // c1 reviewed 5 days ago (slightly higher recall), c2 reviewed 8 days ago (slightly lower recall).
    // Rating c1 = 10 and c2 = 1 should make c1 outrank c2 as the concept most needing attention.
    const events = [
      ev(day(2026, 12, 7), 3, { cardId: 'mi-001' }),
      ev(day(2026, 12, 4), 3, { cardId: 'mi-004' }),
    ];
    const { progress } = replay(events);
    const unratedConcepts = [{ deck, info: conceptInfo(deck, progress, NO_MARKS) }];
    expect(weakestConcept(unratedConcepts, progress, now)?.concept.id).toBe('c2');

    const notes = computeNotes([
      makeNote({ note: 'rank', deckId: 'mi', target: 'c1', text: '10' }, 1),
      makeNote({ note: 'rank', deckId: 'mi', target: 'c2', text: '1' }, 2),
    ]);
    const ratedConcepts = [{ deck, info: conceptInfo(deck, progress, NO_MARKS, notes) }];
    expect(weakestConcept(ratedConcepts, progress, now)?.concept.id).toBe('c1');
  });
});
