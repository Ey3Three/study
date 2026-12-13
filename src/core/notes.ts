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
  depth?: 'integrated' | 'isolated';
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
  /** `deckId/conceptId` → why this focus matters now. */
  whys: Map<string, string>;
  /** Day key → that day's close. */
  closes: Map<string, string>;
  /** Your daily commitment, in your words. */
  commitment: string;
  /** `deckId/conceptId` → how important you rated it, 1 to 10. */
  ranks: Map<string, number>;
}

const empty = (): Notes => ({ hooks: new Map(), dumps: new Map(), userCards: [], whys: new Map(), closes: new Map(), commitment: '', ranks: new Map() });
export const NO_NOTES: Notes = empty();

export function computeNotes(events: LogEvent[]): Notes {
  const notes = empty();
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
  const latest = (map: Map<string, string>, k: string) => (e.text.trim() ? map.set(k, e.text) : map.delete(k));
  if (e.note === 'rank') {
    const n = Number(e.text);
    if (Number.isFinite(n) && n >= 1 && n <= 10) notes.ranks.set(key, Math.round(n));
    else notes.ranks.delete(key);
  } else if (e.note === 'hook') latest(notes.hooks, key);
  else if (e.note === 'why') latest(notes.whys, key);
  else if (e.note === 'close') latest(notes.closes, e.target);
  else if (e.note === 'commit') notes.commitment = e.text.trim();
  else {
    const list = notes.dumps.get(key) ?? [];
    list.push({ id: e.id, ts: e.ts, text: e.text, covered: e.covered ?? [], of: e.of ?? 0, ...(e.depth ? { depth: e.depth } : {}) });
    notes.dumps.set(key, list);
  }
}

/** The "Your cards" deck, built from the cards you wrote. */
export function mineDeck(cards: UserCard[]): Deck {
  return { id: MINE, title: 'Your cards', cards };
}
