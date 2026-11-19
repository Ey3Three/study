// Loads every deck in /decks at build time.
import type { Deck } from './core/types';

const files = import.meta.glob<{ default: Deck }>('../decks/*.json', { eager: true });

export const DECKS: Deck[] = Object.values(files)
  .map((m) => m.default)
  .sort((a, b) => a.title.localeCompare(b.title));

export const deckById = (id: string) => DECKS.find((d) => d.id === id);
