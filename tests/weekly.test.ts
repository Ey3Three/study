import { describe, expect, it } from 'vitest';
import { makeMark, makeNote } from '../src/core/log';
import { computeMarks } from '../src/core/marks';
import { conceptInfo } from '../src/core/mastery';
import { computeNotes } from '../src/core/notes';
import { replay } from '../src/core/replay';
import type { Deck, Grade, LogEvent } from '../src/core/types';
import { weeklyReview } from '../src/core/weekly';
import { day, ev } from './helpers';

const deck: Deck = {
  id: 'sh',
  title: 'Shoulder',
  concepts: [{ id: 'joints', label: 'Joints' }, { id: 'cuff', label: 'Rotator cuff' }],
  cards: [
    { id: 'a', type: 'flip', front: 'fa', back: 'b', concept: 'joints' },
    { id: 'b', type: 'flip', front: 'fb', back: 'b', concept: 'joints' },
    { id: 'c', type: 'flip', front: 'fc', back: 'b', concept: 'cuff' },
  ],
};

/** Answers a card each time it comes due with the given grades. */
function answer(cardId: string, grades: Grade[], start = day(2026, 11, 1).getTime()): LogEvent[] {
  const out: LogEvent[] = [];
  let t = start;
  for (const g of grades) {
    out.push(ev(new Date(t), g, { deckId: 'sh', cardId }));
    t = replay(out).progress.get(`sh/${cardId}`)!.fsrs.due.getTime() + 60_000;
  }
  return out;
}

function review(events: LogEvent[], now: number) {
  const { progress, scored } = replay(events);
  const marks = computeMarks(events);
  const concepts = [{ deck, info: conceptInfo(deck, progress, marks, computeNotes(events)) }];
  return weeklyReview([deck], scored, marks, concepts, now);
}

const lastTs = (events: LogEvent[]) => Math.max(...events.map((e) => e.ts));

describe('weekly review', () => {
  it('lists 3 misses in a row to go deeper and 3 recalls in a row to upgrade', () => {
    const a = answer('a', [3, 1, 1, 1]);
    const b = answer('b', [3, 3, 3]);
    const events = [...a, ...b];
    const w = review(events, lastTs(events) + 1000);
    expect(w.deeper.map((i) => i.card.id)).toEqual(['a']);
    expect(w.upgrade.map((i) => i.card.id)).toEqual(['b']);
  });

  it('needs a full run: 2 in a row is not enough, and a break resets it', () => {
    const events = [...answer('a', [3, 1, 1]), ...answer('b', [3, 3, 1, 3, 3])];
    const w = review(events, lastTs(events) + 1000);
    expect(w.deeper).toEqual([]);
    expect(w.upgrade).toEqual([]);
  });

  it('drops a card once handled, until a new run starts', () => {
    const b = answer('b', [3, 3, 3]);
    const handled = makeMark({ mark: 'weekly', on: true, deckId: 'sh', target: 'b' }, lastTs(b) + 1);
    expect(review([...b, handled], lastTs(b) + 2).upgrade).toEqual([]);
    // Another recall continues the same run: still handled.
    const more = answer('b', [3, 3, 3, 3]);
    expect(review([...more, handled], lastTs(more) + 2).upgrade).toEqual([]);
  });

  it('re-flags deeper after 3 additional consecutive misses following weeklyAt', () => {
    const initial = answer('a', [3, 1, 1, 1]);
    const handledAt = lastTs(initial) + 1;
    const handled = makeMark({ mark: 'weekly', on: true, deckId: 'sh', target: 'a' }, handledAt);
    expect(review([...initial, handled], handledAt + 1).deeper).toEqual([]);

    // 1 or 2 more consecutive misses after weeklyAt: not re-flagged yet.
    const plus2 = answer('a', [3, 1, 1, 1, 1, 1]);
    expect(review([...plus2, handled], lastTs(plus2) + 1).deeper).toEqual([]);

    // 3rd consecutive miss after weeklyAt: re-flagged to go deeper.
    const plus3 = answer('a', [3, 1, 1, 1, 1, 1, 1]);
    expect(review([...plus3, handled], lastTs(plus3) + 1).deeper.map((i) => i.card.id)).toEqual(['a']);
  });

  it('asks to consolidate concepts reviewed this week with no dump since Monday, and previews the next locked one', () => {
    const now = day(2026, 11, 19, 20).getTime(); // a Thursday
    const events = [ev(day(2026, 11, 18), 3, { deckId: 'sh', cardId: 'a' })];
    let w = review(events, now);
    expect(w.consolidate.map((c) => c.info.id)).toEqual(['joints']);
    expect(w.preview.map((c) => c.info.id)).toEqual(['cuff']);
    const dumped = makeNote({ note: 'dump', deckId: 'sh', target: 'joints', text: 't', covered: [], of: 2 }, day(2026, 11, 19).getTime());
    w = review([...events, dumped], now);
    expect(w.consolidate).toEqual([]);
  });

  it('ignores reviews and dumps dated after today in consolidate', () => {
    const now = day(2026, 11, 18, 20).getTime(); // Wednesday
    const reviewedToday = ev(day(2026, 11, 18), 3, { deckId: 'sh', cardId: 'a' });
    const futureReview = ev(day(2026, 11, 20), 3, { deckId: 'sh', cardId: 'c' });
    const futureDump = makeNote({ note: 'dump', deckId: 'sh', target: 'joints', text: 'future', covered: [], of: 2 }, day(2026, 11, 20).getTime());
    const w = review([reviewedToday, futureReview, futureDump], now);
    // joints was reviewed today and only dumped in the future -> still needs consolidation; cuff was only reviewed in the future -> excluded.
    expect(w.consolidate.map((c) => c.info.id)).toEqual(['joints']);
  });
});
