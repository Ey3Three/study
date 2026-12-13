import { describe, expect, it } from 'vitest';
import { mergeEvents, sanitizeEvents } from '../src/core/log';
import { day, ev } from './helpers';

describe('mergeEvents', () => {
  const a = ev(day(2026, 11, 1), 3, { id: 'a' });
  const b = ev(day(2026, 11, 2), 3, { id: 'b' });
  const c = ev(day(2026, 11, 3), 1, { id: 'c' });

  it('unions two logs by id, oldest first', () => {
    expect(mergeEvents([c, a], [b, a]).map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('is idempotent', () => {
    const once = mergeEvents([a, b], [c]);
    expect(mergeEvents(once, once, [a])).toEqual(once);
  });

  it('gives the same result whichever device merges first', () => {
    expect(mergeEvents([a, c], [b])).toEqual(mergeEvents([b], [c, a]));
  });
});

describe('sanitizeEvents', () => {
  it('drops malformed entries from an imported file', () => {
    const good = ev(day(2026, 11, 1), 3);
    expect(sanitizeEvents([good, { id: 'x' }, null, { ...good, id: 'y', grade: 7 }])).toEqual([good]);
    expect(sanitizeEvents('nope')).toEqual([]);
  });

  it('rejects non-finite or non-positive timestamps, empty ids, non-boolean removed, and non-finite of', () => {
    const good = ev(day(2026, 11, 1), 3);
    const bads = [
      { ...good, id: '' },
      { ...good, id: 'nan', ts: Number.NaN },
      { ...good, id: 'inf', ts: Number.POSITIVE_INFINITY },
      { ...good, id: 'ninf', ts: Number.NEGATIVE_INFINITY },
      { ...good, id: 'zero', ts: 0 },
      { ...good, id: 'neg', ts: -100 },
      { id: 'uc-bad', ts: 1000, kind: 'usercard', cardId: 'c1', front: 'f', back: 'b', removed: 'yes' },
      { id: 'note-bad-nan', ts: 1000, kind: 'note', note: 'dump', deckId: 'sh', target: 'j', text: 't', of: Number.NaN },
      { id: 'note-bad-inf', ts: 1000, kind: 'note', note: 'dump', deckId: 'sh', target: 'j', text: 't', of: Number.POSITIVE_INFINITY },
      { id: 'note-bad-neg', ts: 1000, kind: 'note', note: 'dump', deckId: 'sh', target: 'j', text: 't', of: -1 },
    ];
    const goodUc = { id: 'uc-ok', ts: 1000, kind: 'usercard', cardId: 'c1', front: 'f', back: 'b', removed: false };
    const goodNote = { id: 'note-ok', ts: 1000, kind: 'note', note: 'dump', deckId: 'sh', target: 'j', text: 't', of: 2 };
    expect(sanitizeEvents([good, ...bads, goodUc, goodNote])).toEqual([good, goodUc, goodNote]);
  });
});
