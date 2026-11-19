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
});
