import { describe, expect, it } from 'vitest';
import { loadDecks } from '../src/decks';

describe('loadDecks', () => {
  it('loads all decks sorted deterministically by title', async () => {
    const decks = await loadDecks();
    expect(decks.length).toBeGreaterThanOrEqual(16);

    const titles = decks.map((d) => d.title);
    const sorted = [...titles].sort((a, b) => a.localeCompare(b));
    expect(titles).toEqual(sorted);

    const ids = new Set(decks.map((d) => d.id));
    expect(ids.size).toBe(decks.length);
    for (const deck of decks) {
      expect(deck.id.length).toBeGreaterThan(0);
      expect(deck.title.length).toBeGreaterThan(0);
      expect(deck.cards.length).toBeGreaterThan(0);
    }
  });

  it('memoizes the loaded promise and resolved deck array', async () => {
    const firstPromise = loadDecks();
    const secondPromise = loadDecks();
    expect(secondPromise).toBe(firstPromise);

    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(second).toBe(first);
  });
});
