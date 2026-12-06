import { describe, expect, it } from 'vitest';
import { computeBadges } from '../src/core/badges';
import { makeMark, makeNote, makeUserCard, sanitizeEvents } from '../src/core/log';
import { computeNotes } from '../src/core/notes';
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

const stageOf = (events: LogEvent[]) => conceptInfo(deck, replay(events).progress, computeMarks(events), computeNotes(events))[0];
const dump = (covered: string[], ts = 10) => makeNote({ note: 'dump', deckId: 'sh', target: 'joints', text: 'from memory', covered, of: 2 }, ts);

describe('mastery stages', () => {
  it('starts new, becomes rookie once studied', () => {
    expect(stageOf([]).stage).toBe('new');
    expect(stageOf([makeMark({ mark: 'studied', on: true, deckId: 'sh', target: 'joints' }, 1)]).stage).toBe('rookie');
  });

  it('reaches ranger only with a clean brain dump and every playable card holding for a week (GAP cards are ignored)', () => {
    const start = day(2026, 1, 1);
    const end = start.getTime() + 60 * DAY;
    const onlyA = [...goodUntil('a', start, end), dump(['a', 'b'])];
    expect(stageOf(onlyA).stage).toBe('rookie');
    const both = [...goodUntil('a', start, end), ...goodUntil('b', start, end)];
    expect(stageOf(both).stage).toBe('rookie'); // steady, but no brain dump yet
    expect(stageOf([...both, dump(['a'])]).stage).toBe('rookie'); // the dump missed b
    const info = stageOf([...both, dump(['a'])  , dump(['a', 'b'], 20)]);
    expect(info.playable).toHaveLength(2);
    expect(info.clean).toBe(true);
    expect(info.dumps).toHaveLength(2);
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
    const events = [...goodUntil('a', start, start.getTime() + 60 * DAY), ...goodUntil('b', start, start.getTime() + 60 * DAY), dump(['a', 'b'])];
    const { progress, scored } = replay(events);
    const badges = computeBadges(computeStats(scored, start.getTime() + 60 * DAY), [
      { deck, info: conceptInfo(deck, progress, computeMarks(events), computeNotes(events)) },
    ]);
    const earned = badges.filter((b) => b.earned).map((b) => b.id);
    expect(earned).toContain('first-ranger');
    expect(earned).toContain('deck-ranger');
    expect(earned).toContain('first-dump');
    expect(earned).toContain('clean-dump');
    expect(earned).not.toContain('first-retired');
    expect(earned).not.toContain('first-own-card');
  });
});

describe('your own words in the log', () => {
  it('keeps the latest hook, and clears it with empty text', () => {
    const h1 = makeNote({ note: 'hook', deckId: 'sh', target: 'a', text: 'first' }, 1);
    const h2 = makeNote({ note: 'hook', deckId: 'sh', target: 'a', text: 'second' }, 2);
    const clear = makeNote({ note: 'hook', deckId: 'sh', target: 'a', text: '' }, 3);
    expect(computeNotes([h2, h1]).hooks.get('sh/a')).toBe('second');
    expect(computeNotes([h1, h2, clear]).hooks.has('sh/a')).toBe(false);
  });

  it('builds your cards from the latest versions and drops removed ones', () => {
    const c1 = makeUserCard({ cardId: 'own-1', front: 'Q', back: 'A', from: ['sh/a'] }, 1);
    const c1b = makeUserCard({ cardId: 'own-1', front: 'Q2', back: 'A2', from: ['sh/a'] }, 3);
    const c2 = makeUserCard({ cardId: 'own-2', front: 'X', back: 'Y' }, 2);
    const gone = makeUserCard({ cardId: 'own-2', front: 'X', back: 'Y', removed: true }, 4);
    const cards = computeNotes([c1, c1b, c2, gone]).userCards;
    expect(cards.map((c) => [c.id, c.front, c.type])).toEqual([['own-1', 'Q2', 'flip']]);
    expect(cards[0].from).toEqual(['sh/a']);
  });

  it('survives sanitizing, and keeps typed text on answers', () => {
    const n = makeNote({ note: 'dump', deckId: 'sh', target: 'joints', text: 't', covered: ['a'], of: 2 }, 1);
    const u = makeUserCard({ cardId: 'own-1', front: 'Q', back: 'A' }, 2);
    const r = { ...ev(day(2026, 1, 1), 3), text: 'my rewrite' };
    const bad = [{ id: 'x', ts: 1, deckId: 'sh', kind: 'note', note: 'dump', target: 'j', text: 5 }, { id: 'y', ts: 1, kind: 'other' }];
    expect(sanitizeEvents([n, u, r, ...bad])).toEqual([n, u, r]);
    expect(replay([n, u, r]).scored).toHaveLength(1);
  });
});
