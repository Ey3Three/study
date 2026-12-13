// Mastery per concept, in the stages from your study loop: rookie, ranger, retired.
import { isNew } from './fsrs';
import type { Marks } from './marks';
import { NO_NOTES, type Dump, type Notes } from './notes';
import type { CardProgress } from './replay';
import { cardKey, GAP, hasGap, type Card, type Deck } from './types';

/**
 * - new: not studied yet. Its cards stay locked until you study it and mark it studied.
 * - rookie: studied. Its cards are in your reviews.
 * - ranger: you explained it from memory in a brain dump that covered every card,
 *   and every card has held up over spaced reviews (memory stability of at least a week).
 * - retired: you marked that it showed up in class without planning it (your Saturday audit).
 */
export type Stage = 'new' | 'rookie' | 'ranger' | 'retired';

export const STAGES: { id: Stage; label: string; hint: string }[] = [
  { id: 'new', label: 'New', hint: 'Study it first, then add its cards' },
  { id: 'rookie', label: 'Rookie', hint: 'Cards in your reviews' },
  { id: 'ranger', label: 'Ranger', hint: 'A clean brain dump, and every card holds for a week' },
  { id: 'retired', label: 'Retired', hint: 'Showed up in class unplanned' },
];

/** Days of memory stability every card in a concept needs for ranger. */
export const RANGER_STABILITY = 7;
/** Lapses (a learned card forgotten) before a card is tagged a leech. */
export const LEECH_LAPSES = 8;

export const conceptOf = (deck: Deck, card: Card): string | null => {
  const c = card.concept;
  if (!c || c === GAP || !deck.concepts?.some((k) => k.id === c)) return null;
  return c;
};

export interface ConceptInfo {
  id: string;
  label: string;
  stage: Stage;
  cards: Card[];
  /** Cards you can review: no gaps and not suspended. */
  playable: Card[];
  started: number;
  /** Cards at ranger stability. */
  steady: number;
  /** Your brain dumps on this concept, oldest first. */
  dumps: Dump[];
  /** A brain dump that covered every playable card. */
  clean: boolean;
  /** How important you rated it after a brain dump, 1 to 10. */
  importance?: number;
}

/** True when a dump covered every card in the list. */
export const isClean = (dump: Dump, cardIds: string[]) => cardIds.length > 0 && cardIds.every((id) => dump.covered.includes(id));

const started = (p?: CardProgress) => !!p && !isNew(p.fsrs);

/** A concept's new cards are unlocked once you mark it studied, or once any of its cards has been reviewed. */
export function isUnlocked(deck: Deck, conceptId: string | null, progress: Map<string, CardProgress>, marks: Marks): boolean {
  if (conceptId === null) return true;
  if (marks.studied.has(`${deck.id}/${conceptId}`)) return true;
  return deck.cards.some((c) => c.concept === conceptId && started(progress.get(cardKey(deck.id, c.id))));
}

export function conceptInfo(deck: Deck, progress: Map<string, CardProgress>, marks: Marks, notes: Notes = NO_NOTES): ConceptInfo[] {
  return (deck.concepts ?? []).map(({ id, label }) => {
    const cards = deck.cards.filter((c) => c.concept === id);
    const playable = cards.filter((c) => !hasGap(c) && !marks.suspended.has(cardKey(deck.id, c.id)));
    const ps = playable.map((c) => progress.get(cardKey(deck.id, c.id)));
    const steadyCount = ps.filter((p) => started(p) && p!.fsrs.stability >= RANGER_STABILITY).length;
    const dumps = notes.dumps.get(`${deck.id}/${id}`) ?? [];
    const ids = playable.map((c) => c.id);
    const clean = dumps.some((d) => isClean(d, ids));
    let stage: Stage = 'new';
    if (isUnlocked(deck, id, progress, marks)) stage = 'rookie';
    if (stage === 'rookie' && clean && playable.length > 0 && steadyCount === playable.length) stage = 'ranger';
    if (stage !== 'new' && marks.retired.has(`${deck.id}/${id}`)) stage = 'retired';
    const importance = notes.ranks?.get(`${deck.id}/${id}`);
    return { id, label, stage, cards, playable, started: ps.filter(started).length, steady: steadyCount, dumps, clean, importance };
  });
}

/** A studied concept whose cards haven't all settled yet (rookie, not every card steady). */
export const inProgress = (c: ConceptInfo) => c.stage === 'rookie' && c.playable.length > 0 && c.steady < c.playable.length;

export const isLeech = (p?: CardProgress) => !!p && p.fsrs.lapses >= LEECH_LAPSES;
