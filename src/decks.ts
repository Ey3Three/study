// Lazy-loads every deck in /decks as its own code-split chunk.
import type { Deck } from './core/types';

const loaders = import.meta.glob<{ default: Deck }>('../decks/*.json');

let cached: Promise<Deck[]> | null = null;

export function loadDecks(): Promise<Deck[]> {
  if (!cached) {
    cached = Promise.all(Object.values(loaders).map((load) => load()))
      .then((modules) =>
        modules
          .map((m) => m.default)
          .sort((a, b) => a.title.localeCompare(b.title)),
      )
      .catch((err) => {
        cached = null;
        throw err;
      });
  }
  return cached;
}
