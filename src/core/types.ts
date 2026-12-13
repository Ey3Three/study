// Shared types for decks, cards and the review log.

/** The literal a deck uses for anything your notes don't supply yet. */
export const GAP = 'GAP';

export type CardType = 'mc' | 'flip' | 'classify' | 'rewrite' | 'map';

/** Justin Sung's PACER types: procedural, analogous, conceptual, evidence, reference. */
export type InfoType = 'procedural' | 'analogous' | 'conceptual' | 'evidence' | 'reference';
export const INFO_TYPES: InfoType[] = ['procedural', 'analogous', 'conceptual', 'evidence', 'reference'];

interface BaseCard {
  /** Stable id, unique within the deck. Never reuse an id: progress is keyed on it. */
  id: string;
  type?: CardType;
  /** Concept this card tests (an id from the deck's `concepts`). */
  concept?: string;
  /** Link back to the Notion page the card came from. */
  source_url?: string;
  /** The Google Doc in your Drive library that backs this card. */
  drive_url?: string;
  /** How you cite it out loud, for example "Jason Module 3, rotator cuff". */
  cite?: string;
  /** Your own version of the answer. Shown first; the source wording sits under it. */
  mine?: string;
  /** The card's own row in the Study Cards database, to edit it. */
  notion_url?: string;
  /** What kind of information it is (PACER): decides how you practice it. */
  info?: InfoType;
  /** Fields you still need to fill from your notes. Cards with gaps stay out of reviews. */
  gaps?: string[];
  /** Fields Claude filled in (never study content) that you should confirm. */
  to_confirm?: string[];
}

/** Multiple choice: the original schema from your MI deck. */
export interface McCard extends BaseCard {
  type?: 'mc';
  q: string;
  o: string[];
  /** Index of the correct option in `o`. */
  c: number;
  /** Explanation shown after answering. */
  x?: string;
  /** Line shown when you answer right. */
  ok?: string;
  /** Line shown when you answer wrong. */
  no?: string;
}

/** Flip card: prompt on the front, answer on the back, you grade yourself. */
export interface FlipCard extends BaseCard {
  type: 'flip';
  front: string;
  back: string;
  x?: string;
}

/** Classify: put a quote from your notes into the right category. */
export interface ClassifyCard extends BaseCard {
  type: 'classify';
  quote: string;
  categories: string[];
  /** The right category, exactly as written in `categories`. */
  answer: string;
  /** Explanation shown after answering. */
  x?: string;
}

/** Rewrite: turn a cue from your notes into the form named in `task`, then compare with your notes' version. */
export interface RewriteCard extends BaseCard {
  type: 'rewrite';
  /** What to turn it into, in your notes' words (for example "Evocative cue"). */
  task: string;
  /** The cue to rewrite. */
  directive: string;
  /** Your version from your notes. */
  example: string;
  x?: string;
}

export interface MapKeyword {
  id: string;
  /** The keyword. */
  l: string;
  /** A short detail under it. */
  s?: string;
  /** Part of the map's backbone. */
  core?: boolean;
  /** Where it sits on the reference map (a 1000 × 840 canvas). */
  x: number;
  y: number;
}

export interface MapGroup {
  id: string;
  l: string;
  members: string[];
  x: number;
  y: number;
}

export interface MapEdge {
  /** From and to keyword ids. */
  f: string;
  t: string;
  /** How or why they connect. */
  l?: string;
  /** "core" for backbone links, "leader" for "example of" links. */
  k?: 'core' | 'leader';
}

/** Map rebuild: put the keywords into groups and draw the links from memory, then compare with your map. */
export interface MapCard extends BaseCard {
  type: 'map';
  title: string;
  keywords: MapKeyword[];
  groups: MapGroup[];
  edges: MapEdge[];
}

export type Card = McCard | FlipCard | ClassifyCard | RewriteCard | MapCard;

/** A card's answer, for lists. */
export function cardAnswer(card: Card): string {
  if ('q' in card) return card.o[card.c];
  if ('front' in card) return card.back;
  if ('quote' in card) return card.answer;
  if ('directive' in card) return card.example;
  if ('keywords' in card) return `${card.keywords.length} keywords, ${card.groups.length} groups, ${card.edges.length} links`;
  return '';
}

/** The text a card asks you about, for lists. */
export function cardPrompt(card: Card): string {
  if ('q' in card) return card.q;
  if ('front' in card) return card.front;
  if ('quote' in card) return card.quote;
  if ('directive' in card) return card.directive;
  if ('keywords' in card) return `Rebuild the map: ${card.title}`;
  return (card as BaseCard).id;
}

export interface Concept {
  id: string;
  label: string;
}

export interface Deck {
  id: string;
  title: string;
  version?: number;
  source_url?: string;
  concepts?: Concept[];
  cards: Card[];
}

/** FSRS grades: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export type Grade = 1 | 2 | 3 | 4;

/**
 * One answered card. The log of these events is the only progress that is stored;
 * schedules, XP, levels and the streak are all recomputed from it.
 */
export interface ReviewEvent {
  /** Random unique id, so logs from two devices merge without duplicates. */
  id: string;
  /** Milliseconds since epoch. */
  ts: number;
  deckId: string;
  cardId: string;
  cardType: CardType;
  grade: Grade;
  /** 'due' = a scheduled review. 'practice' = extra drilling: 0 XP, schedule untouched. */
  mode: 'due' | 'practice';
  /** What you typed, on cards that ask you to write (rewrite cards). */
  text?: string;
}

/**
 * A choice you made about a concept or card: marked a concept studied (its cards unlock),
 * marked it retired (it showed up in class unplanned), or suspended a card.
 * The latest mark for the same thing wins, so you can undo any of them.
 */
export interface MarkEvent {
  id: string;
  ts: number;
  kind: 'mark';
  mark: 'studied' | 'retired' | 'suspended' | 'weekly' | 'focus' | 'step';
  /** true sets the mark, false clears it. */
  on: boolean;
  deckId: string;
  /**
   * A concept id for studied, retired and focus; a card id for suspended and weekly (handled in the weekly review);
   * for step, `YYYY-MM-DD:step`, a daily plan step you finished (deckId 'plan').
   */
  target: string;
}

/**
 * Your own words: a brain dump on a concept, or a hook (memory aid) on a card.
 * Dumps are kept as a history. For hooks the latest wins, and empty text clears it.
 */
export interface NoteEvent {
  id: string;
  ts: number;
  kind: 'note';
  /**
   * dump: a brain dump on a concept. hook: a memory aid on a card. why: why a focus concept matters now.
   * close: the day's close (cue, question, one change), target is the day key. commit: your daily commitment.
   * rank: 1 to 10 importance rating on a concept (empty text clears it).
   */
  note: 'dump' | 'hook' | 'why' | 'close' | 'commit' | 'rank';
  deckId: string;
  /** A concept id for a dump, a why or a rank, a card id for a hook, a day key for a close, 'commitment' for a commit. */
  target: string;
  text: string;
  /** For a dump: did you explain how ideas connect (integrated), or list facts (isolated)? */
  depth?: 'integrated' | 'isolated';
  /** For a dump: the cards you ticked as covered when you checked it. */
  covered?: string[];
  /** For a dump: how many cards there were to cover. */
  of?: number;
}

/** A card you wrote yourself, in the "Your cards" deck. The latest version wins. */
export interface UserCardEvent {
  id: string;
  ts: number;
  kind: 'usercard';
  cardId: string;
  front: string;
  back: string;
  /** The deck cards it grew out of, as `deckId/cardId`. */
  from?: string[];
  removed?: boolean;
}

/** Everything the app stores: answers, marks, your notes and your own cards. */
export type LogEvent = ReviewEvent | MarkEvent | NoteEvent | UserCardEvent;

export const isMark = (e: LogEvent): e is MarkEvent => (e as MarkEvent).kind === 'mark';
export const isNote = (e: LogEvent): e is NoteEvent => (e as NoteEvent).kind === 'note';
export const isUserCard = (e: LogEvent): e is UserCardEvent => (e as UserCardEvent).kind === 'usercard';
export const isReview = (e: LogEvent): e is ReviewEvent => !('kind' in e);

/** The deck that holds the cards you write yourself. */
export const MINE = 'mine';

export const cardKey = (deckId: string, cardId: string) => `${deckId}/${cardId}`;

export const cardTypeOf = (card: Card): CardType => card.type ?? 'mc';

/** Card types this version of the app can show. */
export const BUILT_TYPES: ReadonlySet<CardType> = new Set<CardType>(['mc', 'flip', 'classify', 'rewrite', 'map']);
export const isBuilt = (card: Card) => BUILT_TYPES.has(cardTypeOf(card));

/** Where a card comes from. A GAP here is a missing citation, which the deck check reports; it never holds a card out of reviews. */
const SOURCE_FIELDS: ReadonlySet<string> = new Set(['source_url', 'drive_url', 'cite', 'to_confirm', 'mine', 'notion_url', 'info']);

/** True when a card's study content still has holes your notes need to fill. */
export function hasGap(card: Card): boolean {
  if (card.gaps && card.gaps.length > 0) return true;
  if (
    Object.entries(card).some(
      ([k, v]) => !SOURCE_FIELDS.has(k) && (v === GAP || (Array.isArray(v) && v.some((item) => item === GAP))),
    )
  ) {
    return true;
  }
  if (card.type === 'map') {
    if ((card.keywords ?? []).some((k) => k.id === GAP || k.l === GAP || k.s === GAP)) return true;
    if ((card.groups ?? []).some((g) => g.id === GAP || g.l === GAP || (g.members ?? []).some((m) => m === GAP))) return true;
    if ((card.edges ?? []).some((e) => e.f === GAP || e.t === GAP || e.l === GAP)) return true;
  }
  return false;
}

/** Returns a safe http(s) URL, or undefined for empty values, 'GAP', or unsafe schemes like javascript:. */
export function safeUrl(u?: string): string | undefined {
  if (typeof u !== 'string') return undefined;
  const trimmed = u.trim();
  if (!trimmed || trimmed === GAP) return undefined;
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}
