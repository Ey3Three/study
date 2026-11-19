import { describe, expect, it } from 'vitest';
import mi from '../decks/mi.json';
import { validateDeck } from '../src/core/validate';

describe('validateDeck', () => {
  it('passes the MI deck', () => {
    expect(validateDeck(mi, 'mi.json').errors).toEqual([]);
  });

  it('catches a bad answer index and a reused id', () => {
    const { errors } = validateDeck({
      id: 'x',
      title: 'X',
      cards: [
        { id: 'a', q: 'q', o: ['1', '2'], c: 2 },
        { id: 'a', type: 'flip', front: 'f', back: 'b' },
      ],
    });
    expect(errors.join('\n')).toMatch(/not an index/);
    expect(errors.join('\n')).toMatch(/reuses id/);
  });
});
