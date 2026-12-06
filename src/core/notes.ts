// Your own words, replayed from the log: brain dumps, hooks, and the cards you wrote.
import { sortEvents } from './log';
import { isNote, isUserCard, MINE, type Deck, type FlipCard, type LogEvent, type NoteEvent } from './types';

export interface Dump {
  id: string;
  ts: number;
  text: string;
  covered: string[];
  /** Cards there were to cover when you checked it. */
  of: number;
}

export interface UserCard extends FlipCard {
  from: string[];
  updatedAt: number;
}

export interface Notes {
  /** `deckId/cardId` → your hook. */
  hooks: Map<string, string>;
  /** `deckId/conceptId` → your dumps, oldest first. */
  dumps: Map<string, Dump[]>;
  /** Your own cards, oldest first. */
  userCards: UserCard[];
  /** `deckId/conceptId` → how important you rated it, 1 to 10. */
  ranks: Map<string, number>;
}

export const NO_NOTES: Notes = { hooks: new Map(), dumps: new Map(), userCards: [], ranks: new Map() };

export function computeNotes(events: LogEvent[]): Notes {
  const notes: Notes = { hooks: new Map(), dumps: new Map(), userCards: [], ranks: new Map() };
  const cards = new Map<string, UserCard & { created: number }>();
  for (const e of sortEvents(events)) {
    if (isNote(e)) addNote(notes, e);
    else if (isUserCard(e)) {
      if (e.removed) cards.delete(e.cardId);
      else
        cards.set(e.cardId, {
          id: e.cardId,
          type: 'flip',
          front: e.front,
          back: e.back,
          from: e.from ?? [],
          updatedAt: e.ts,
          created: cards.get(e.cardId)?.created ?? e.ts,
        });
    }
  }
  notes.userCards = [...cards.values()].sort((a, b) => a.created - b.created).map(({ created: _, ...c }) => c);
  return notes;
}

function addNote(notes: Notes, e: NoteEvent) {
  const key = `${e.deckId}/${e.target}`;
  if (e.note === 'rank') {
    const n = Number(e.text);
    if (n >= 1 && n <= 10) notes.ranks.set(key, Math.round(n));
    else notes.ranks.delete(key);
  } else if (e.note === 'hook') {
    if (e.text.trim()) notes.hooks.set(key, e.text);
    else notes.hooks.delete(key);
  } else {
    const list = notes.dumps.get(key) ?? [];
    list.push({ id: e.id, ts: e.ts, text: e.text, covered: e.covered ?? [], of: e.of ?? 0 });
    notes.dumps.set(key, list);
  }
}

/** The "Your cards" deck, built from the cards you wrote. */
export function mineDeck(cards: UserCard[]): Deck {
  return { id: MINE, title: 'Your cards', cards };
}
