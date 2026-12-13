import { describe, expect, it } from 'vitest';
import { makeMark, makeNote, sanitizeEvents } from '../src/core/log';
import { computeMarks } from '../src/core/marks';
import { conceptInfo } from '../src/core/mastery';
import { computeNotes } from '../src/core/notes';
import {
  countedDays,
  dayRecord,
  dayState,
  dumpsByDay,
  minimumMet,
  missedToday,
  PLAN,
  recallCandidates,
  REVIEW_CAP,
  reviewsDone,
  stepKey,
  weekScore,
} from '../src/core/plan';
import { replay } from '../src/core/replay';
import { computeStats } from '../src/core/stats';
import type { Deck, LogEvent } from '../src/core/types';
import { day, ev } from './helpers';

// Dec 2026: Mon 7, Tue 8, Wed 9, Thu 10 (PLAN_START), Fri 11, Sat 12, Sun 13.
const at = (m: number, d: number, h = 12) => day(2026, m, d, h).getTime();
const dk = (m: number, d: number) => `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

const deck: Deck = {
  id: 'sh',
  title: 'Shoulder',
  concepts: [{ id: 'joints', label: 'Joints' }, { id: 'cuff', label: 'Rotator cuff' }],
  cards: [
    { id: 'sh-1', type: 'flip', front: 'f1', back: 'b', concept: 'joints' },
    { id: 'sh-2', type: 'flip', front: 'f2', back: 'b', concept: 'joints' },
    { id: 'sh-3', type: 'flip', front: 'f3', back: 'b', concept: 'cuff' },
  ],
};

const dump = (ts: number, target: string, covered: string[], of: number, depth?: 'integrated' | 'isolated') =>
  makeNote({ note: 'dump', deckId: 'sh', target, text: 'my recall', covered, of, ...(depth ? { depth } : {}) }, ts);
const step = (ts: number, d: string, s: 'recall' | 'patch' | 'reviews' | 'close') =>
  makeMark({ mark: 'step', on: true, deckId: PLAN, target: stepKey(d, s) }, ts);
const studied = (target: string, ts: number) => makeMark({ mark: 'studied', on: true, deckId: 'sh', target }, ts);
const focus = (target: string, ts: number, on = true) => makeMark({ mark: 'focus', on, deckId: 'sh', target }, ts);

function world(events: LogEvent[], now: number) {
  const marks = computeMarks(events);
  const notes = computeNotes(events);
  const { progress } = replay(events.filter((e) => !('kind' in e)) as never);
  return { marks, notes, concepts: [{ deck, info: conceptInfo(deck, progress, marks, notes) }], now };
}

describe('the daily minimum', () => {
  const cards = new Map([[dk(12, 9), 5], [dk(12, 11), 5]]);

  it('counts any answered card before the plan started', () => {
    const { marks, notes } = world([], at(12, 11));
    expect(minimumMet(dk(12, 9), dayRecord(dk(12, 9), notes, marks, cards))).toBe(true);
  });

  it('needs recall and reviews from the plan start on', () => {
    const d = dk(12, 11);
    let w = world([], at(12, 11));
    expect(minimumMet(d, dayRecord(d, w.notes, w.marks, cards))).toBe(false);
    w = world([dump(at(12, 11, 8), 'joints', ['sh-1'], 2)], at(12, 11));
    expect(minimumMet(d, dayRecord(d, w.notes, w.marks, cards))).toBe(false);
    w = world([dump(at(12, 11, 8), 'joints', ['sh-1'], 2), step(at(12, 11, 9), d, 'reviews')], at(12, 11));
    expect(minimumMet(d, dayRecord(d, w.notes, w.marks, cards))).toBe(true);
  });

  it('calls a day full when patch and close are done too', () => {
    const d = dk(12, 11);
    const events = [
      dump(at(12, 11, 8), 'joints', ['sh-1'], 2),
      step(at(12, 11, 9), d, 'reviews'),
      makeNote({ note: 'close', deckId: PLAN, target: d, text: 'cue / question' }, at(12, 11, 10)),
    ];
    let w = world(events, at(12, 11));
    expect(dayState(d, dayRecord(d, w.notes, w.marks, cards), d, new Set())).toBe('minimum');
    w = world([...events, step(at(12, 11, 11), d, 'patch')], at(12, 11));
    expect(dayState(d, dayRecord(d, w.notes, w.marks, cards), d, new Set())).toBe('full');
  });

  it('marks patch done by itself when the dump covered every card', () => {
    const d = dk(12, 11);
    const w = world([dump(at(12, 11, 8), 'joints', ['sh-1', 'sh-2'], 2)], at(12, 11));
    expect(dayRecord(d, w.notes, w.marks, cards).patch).toBe(true);
  });

  it('uses the latest dump per concept today for patch status (matching missedToday)', () => {
    const d = dk(12, 11);
    // First dump missed sh-2; second dump on the same concept covered both.
    const events = [
      studied('joints', at(11, 1)),
      dump(at(12, 11, 8), 'joints', ['sh-1'], 2),
      dump(at(12, 11, 9), 'joints', ['sh-1', 'sh-2'], 2),
    ];
    const w = world(events, at(12, 11));
    expect(missedToday(w.concepts, w.notes, w.now)).toEqual([]);
    expect(dayRecord(d, w.notes, w.marks, cards).patch).toBe(true);
    // And if a later dump misses a card again, patch is false.
    const w2 = world([...events, dump(at(12, 11, 10), 'joints', ['sh-1'], 2)], at(12, 11));
    expect(missedToday(w2.concepts, w2.notes, w2.now).map((m) => m.cardIds)).toEqual([['sh-2']]);
    expect(dayRecord(d, w2.notes, w2.marks, cards).patch).toBe(false);
  });

  it('shows some, none, frozen and future days', () => {
    const w = world([], at(12, 11));
    const rec = (d: string) => dayRecord(d, w.notes, w.marks, cards);
    expect(dayState(dk(12, 11), rec(dk(12, 11)), dk(12, 11), new Set())).toBe('some');
    expect(dayState(dk(12, 10), rec(dk(12, 10)), dk(12, 11), new Set())).toBe('none');
    expect(dayState(dk(12, 10), rec(dk(12, 10)), dk(12, 11), new Set([dk(12, 10)]))).toBe('frozen');
    expect(dayState(dk(12, 12), rec(dk(12, 12)), dk(12, 11), new Set())).toBe('future');
  });
});

describe('streak from counted days', () => {
  it('keeps old one-card days and counts new days only at the minimum', () => {
    const now = at(12, 12, 20);
    const events: LogEvent[] = [
      ev(day(2026, 12, 8), 3, { deckId: 'sh', cardId: 'sh-1' }),
      ev(day(2026, 12, 9), 3, { deckId: 'sh', cardId: 'sh-1' }),
      // Dec 10: cards only, no recall: doesn't count, but the weekly freeze covers one day.
      ev(day(2026, 12, 10), 3, { deckId: 'sh', cardId: 'sh-1' }),
      dump(at(12, 11, 8), 'joints', [], 2),
      step(at(12, 11, 9), dk(12, 11), 'reviews'),
      dump(at(12, 12, 8), 'joints', [], 2),
      step(at(12, 12, 9), dk(12, 12), 'reviews'),
    ];
    const { scored } = replay(events.filter((e) => !('kind' in e)) as never);
    const { marks, notes } = world(events, now);
    const cards = computeStats(scored, now).reviewsByDay;
    const counted = countedDays(notes, marks, cards, now).sort();
    expect(counted).toEqual([dk(12, 8), dk(12, 9), dk(12, 11), dk(12, 12)]);
    const stats = computeStats(scored, now, counted);
    expect(stats.streak.current).toBe(4); // the frozen day keeps the streak alive but adds nothing
    expect(stats.streak.frozenDays).toEqual([dk(12, 10)]);
  });
});

describe('reviews step', () => {
  it('is done when nothing is due, or after the cap on a backlog day', () => {
    expect(reviewsDone(0, 0)).toBe(true);
    expect(reviewsDone(30, REVIEW_CAP - 1)).toBe(false);
    expect(reviewsDone(30, REVIEW_CAP)).toBe(true);
  });
});

describe('recall pick', () => {
  const base = [studied('joints', at(11, 1)), studied('cuff', at(11, 1))];

  it('puts focus concepts first, with their why', () => {
    const events = [...base, focus('cuff', at(12, 1)), makeNote({ note: 'why', deckId: 'sh', target: 'cuff', text: 'class Friday' }, at(12, 1))];
    const w = world(events, at(12, 11));
    const picks = recallCandidates(w.concepts, w.marks, w.notes, w.now);
    expect(picks.map((p) => [p.info.id, p.reason, p.why])).toEqual([['cuff', 'focus', 'class Friday']]);
  });

  it('brings a concept back 1, 7 and 30 days after its 1st, 2nd and 3rd dump', () => {
    const one = [...base, dump(at(12, 10), 'joints', [], 2)];
    expect(recallCandidates(world(one, at(12, 10)).concepts, world(one, 0).marks, world(one, 0).notes, at(12, 10, 18))).toEqual([]);
    const w1 = world(one, at(12, 11));
    expect(recallCandidates(w1.concepts, w1.marks, w1.notes, at(12, 11)).map((p) => p.info.id)).toEqual(['joints']);

    const two = [...one, dump(at(12, 11), 'joints', [], 2)];
    const w2 = world(two, 0);
    expect(recallCandidates(w2.concepts, w2.marks, w2.notes, at(12, 17))).toEqual([]);
    expect(recallCandidates(w2.concepts, w2.marks, w2.notes, at(12, 18)).map((p) => p.sinceLast)).toEqual([7]);

    const three = [...two, dump(at(12, 18), 'joints', [], 2)];
    const w3 = world(three, 0);
    expect(recallCandidates(w3.concepts, w3.marks, w3.notes, day(2027, 1, 16).getTime())).toEqual([]);
    expect(recallCandidates(w3.concepts, w3.marks, w3.notes, day(2027, 1, 17).getTime()).map((p) => p.sinceLast)).toEqual([30]);
  });

  it('drops a concept you already dumped today, and skips new concepts that are not a focus', () => {
    const events = [studied('joints', at(11, 1)), focus('joints', at(12, 1)), dump(at(12, 11, 8), 'joints', [], 2)];
    const w = world(events, at(12, 11));
    expect(recallCandidates(w.concepts, w.marks, w.notes, w.now)).toEqual([]);
  });
});

describe('patch list', () => {
  it("lists the cards today's dump missed", () => {
    const w = world([studied('joints', at(11, 1)), dump(at(12, 11, 8), 'joints', ['sh-2'], 2)], at(12, 11));
    expect(missedToday(w.concepts, w.notes, w.now).map((m) => m.cardIds)).toEqual([['sh-1']]);
  });
});

describe('week score', () => {
  it('counts days met, dumps, connected dumps and focus', () => {
    const events = [
      studied('joints', at(11, 1)),
      focus('joints', at(12, 7)),
      dump(at(12, 11, 8), 'joints', [], 2, 'integrated'),
      step(at(12, 11, 9), dk(12, 11), 'reviews'),
      dump(at(12, 12, 8), 'cuff', [], 1, 'isolated'),
    ];
    const w = world(events, at(12, 12));
    const s = weekScore(w.concepts, w.notes, w.marks, new Map([[dk(12, 8), 3]]), at(12, 12));
    expect(s).toMatchObject({ daysSoFar: 6, daysMet: 2, dumps: 2, integrated: 1 });
    expect(s.focus.map((f) => f.label)).toEqual(['Joints']);
  });
  it('excludes future dumps and weekly marks past today from weekScore', () => {
    const events = [
      studied('joints', at(11, 1)),
      dump(at(12, 10, 8), 'joints', [], 2, 'integrated'),
      dump(at(12, 13, 8), 'cuff', [], 1, 'integrated'), // future relative to now = Dec 11
      makeMark({ mark: 'weekly', on: true, deckId: 'sh', target: 'sh-1' }, at(12, 10, 9)),
      makeMark({ mark: 'weekly', on: true, deckId: 'sh', target: 'sh-2' }, at(12, 13, 9)), // future
    ];
    const w = world(events, at(12, 11));
    const s = weekScore(w.concepts, w.notes, w.marks, new Map(), at(12, 11));
    expect(s.dumps).toBe(1);
    expect(s.integrated).toBe(1);
    expect(s.handled).toBe(1);
  });

  it('pre-indexes dumpsByDay consistently with dayRecord', () => {
    const events = [dump(at(12, 11, 8), 'joints', ['sh-1'], 2), dump(at(12, 12, 9), 'cuff', ['sh-3'], 1)];
    const w = world(events, at(12, 12));
    const idx = dumpsByDay(w.notes);
    expect(dayRecord(dk(12, 11), w.notes, w.marks, new Map(), idx)).toEqual(dayRecord(dk(12, 11), w.notes, w.marks, new Map()));
    expect(dayRecord(dk(12, 10), w.notes, w.marks, new Map(), idx).dumps).toEqual([]);
  });
});

describe('new events', () => {
  it('replays focus on and off, steps, whys, closes and the commitment', () => {
    const events = [
      focus('cuff', 1),
      focus('cuff', 2, false),
      focus('joints', 3),
      step(4, dk(12, 11), 'patch'),
      makeNote({ note: 'why', deckId: 'sh', target: 'joints', text: 'first why' }, 5),
      makeNote({ note: 'why', deckId: 'sh', target: 'joints', text: 'second why' }, 6),
      makeNote({ note: 'close', deckId: PLAN, target: dk(12, 11), text: 'cue' }, 7),
      makeNote({ note: 'commit', deckId: PLAN, target: 'daily', text: ' 30 minutes after class ' }, 8),
    ];
    const marks = computeMarks(events);
    const notes = computeNotes(events);
    expect([...marks.focus]).toEqual(['sh/joints']);
    expect([...marks.steps]).toEqual([`${dk(12, 11)}:patch`]);
    expect(notes.whys.get('sh/joints')).toBe('second why');
    expect(notes.closes.get(dk(12, 11))).toBe('cue');
    expect(notes.commitment).toBe('30 minutes after class');
  });

  it('keeps the new event kinds through sanitize and drops a bad depth', () => {
    const good = [
      focus('cuff', 1),
      step(2, dk(12, 11), 'recall'),
      dump(3, 'joints', [], 2, 'integrated'),
      makeNote({ note: 'rank', deckId: 'sh', target: 'joints', text: '8' }, 4),
    ];
    const bad = { ...dump(5, 'joints', [], 2), depth: 'deep' };
    expect(sanitizeEvents([...good, bad])).toHaveLength(4);
  });

  it('stores a 1 to 10 importance rating, exposes it on ConceptInfo, and clears it', () => {
    const setEv = makeNote({ note: 'rank', deckId: 'sh', target: 'joints', text: '8' }, 1);
    const w1 = world([setEv], at(12, 11));
    expect(w1.notes.ranks.get('sh/joints')).toBe(8);
    expect(w1.concepts[0].info.find((c) => c.id === 'joints')?.importance).toBe(8);

    const clearEv = makeNote({ note: 'rank', deckId: 'sh', target: 'joints', text: '' }, 2);
    const w2 = world([setEv, clearEv], at(12, 11));
    expect(w2.notes.ranks.has('sh/joints')).toBe(false);
    expect(w2.concepts[0].info.find((c) => c.id === 'joints')?.importance).toBeUndefined();
  });
});
