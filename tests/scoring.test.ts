import { describe, expect, it } from 'vitest';
import { levelFor, xpForLevel, xpForReview, XP_AGAIN, XP_NEW, type XpInput } from '../src/core/scoring';

const base: XpInput = { grade: 3, scheduled: true, earnedToday: false, firstReview: false, retrievability: 0.9, difficulty: 5 };

describe('xpForReview', () => {
  it('pays less the better you already knew the card', () => {
    const shaky = xpForReview({ ...base, retrievability: 0.5 });
    const solid = xpForReview({ ...base, retrievability: 0.9 });
    const certain = xpForReview({ ...base, retrievability: 0.98 });
    expect(shaky).toBeGreaterThan(solid);
    expect(solid).toBeGreaterThan(certain);
    expect(certain).toBe(1);
  });

  it('pays more for harder cards at the same recall chance', () => {
    expect(xpForReview({ ...base, difficulty: 9 })).toBeGreaterThan(xpForReview({ ...base, difficulty: 2 }));
  });

  it('pays well for a hard card remembered after a long gap', () => {
    expect(xpForReview({ ...base, retrievability: 0.4, difficulty: 9 })).toBeGreaterThanOrEqual(15);
  });

  it('gives 1 XP for a miss, so honest grading is never punished', () => {
    expect(xpForReview({ ...base, grade: 1, retrievability: 0.2 })).toBe(XP_AGAIN);
  });

  it('gives a flat amount for starting a new card', () => {
    expect(xpForReview({ ...base, firstReview: true, retrievability: 0, difficulty: 0 })).toBe(XP_NEW);
  });

  it('gives nothing for practice, early reviews or a second review the same day', () => {
    expect(xpForReview({ ...base, scheduled: false, retrievability: 0.3 })).toBe(0);
    expect(xpForReview({ ...base, earnedToday: true, retrievability: 0.3 })).toBe(0);
  });
});

describe('levels', () => {
  it('starts at level 1 and climbs on a gentle curve', () => {
    expect(levelFor(0)).toEqual({ level: 1, into: 0, span: 50 });
    expect(levelFor(49).level).toBe(1);
    expect(levelFor(50).level).toBe(2);
    expect(levelFor(xpForLevel(5)).level).toBe(5);
    expect(xpForLevel(6) - xpForLevel(5)).toBeGreaterThan(xpForLevel(3) - xpForLevel(2));
  });
});
