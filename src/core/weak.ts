// Today's plan: what to study first, picked from your own answers.
// No AI: it reads the same log the app already keeps.
import { retrievability } from './fsrs';
import { inProgress, type ConceptInfo } from './mastery';
import type { Queue, QueueItem } from './queue';
import type { CardProgress, ScoredEvent } from './replay';
import { cardKey, isBuilt, type Deck } from './types';

/** How far back a miss still counts toward a weak card. */
export const MISS_WINDOW_DAYS = 14;
/** Below this chance of recall, a learned card counts as slipping. */
export const SLIPPING = 0.8;
/** At most this many weak cards go into one drill. */
export const DRILL_SIZE = 10;
/** Rough seconds per review, for the time estimate. */
const SECONDS_PER_CARD = 20;

export interface WeakCard extends QueueItem {
  /** Scheduled reviews you got wrong in the last two weeks. */
  misses: number;
  /** Chance you can still recall it right now, 0 to 1. */
  recall: number;
}

export interface WeakConcept {
  deck: Deck;
  concept: ConceptInfo;
  /** Average chance of recall across its started cards. */
  recall: number;
}

export type StepKind = 'due' | 'drill' | 'explain' | 'new' | 'preview' | 'study';

export interface PlanStep {
  kind: StepKind;
  title: string;
  detail: string;
  /** Cards for a session, when the step is one. */
  items?: QueueItem[];
  minutes?: number;
}

export interface DailyPlan {
  steps: PlanStep[];
  weakCards: WeakCard[];
  weakConcept: WeakConcept | null;
}

const minutes = (cards: number) => Math.max(1, Math.round((cards * SECONDS_PER_CARD) / 60));

/** Your weakest learned cards: missed lately, or slipping below 80% recall. Due cards are left out (the review covers them). */
export function weakCards(
  decks: Deck[],
  progress: Map<string, CardProgress>,
  scored: ScoredEvent[],
  queue: Queue,
  now: number,
): WeakCard[] {
  const since = now - MISS_WINDOW_DAYS * 86_400_000;
  const misses = new Map<string, number>();
  for (const s of scored) {
    if (s.scheduled && s.event.grade === 1 && s.event.ts >= since) {
      const k = cardKey(s.event.deckId, s.event.cardId);
      misses.set(k, (misses.get(k) ?? 0) + 1);
    }
  }
  const skip = new Set([...queue.due, ...queue.gaps, ...queue.suspended].map((i) => cardKey(i.deck.id, i.card.id)));
  const out: WeakCard[] = [];
  for (const deck of decks) {
    for (const card of deck.cards) {
      const k = cardKey(deck.id, card.id);
      const p = progress.get(k);
      if (!p || p.reviews === 0 || skip.has(k) || !isBuilt(card)) continue;
      const recall = retrievability(p.fsrs, now);
      const m = misses.get(k) ?? 0;
      if (m > 0 || recall < SLIPPING) out.push({ deck, card, isNew: false, misses: m, recall });
    }
  }
  return out.sort((a, b) => b.misses - a.misses || a.recall - b.recall).slice(0, DRILL_SIZE);
}

/** The studied concept your memory holds least well right now, weighted by importance. */
export function weakestConcept(
  concepts: { deck: Deck; info: ConceptInfo[] }[],
  progress: Map<string, CardProgress>,
  now: number,
): WeakConcept | null {
  let best: (WeakConcept & { need: number }) | null = null;
  for (const { deck, info } of concepts) {
    for (const c of info) {
      if (c.stage !== 'rookie' || c.started === 0) continue;
      const rs = c.playable
        .map((card) => progress.get(cardKey(deck.id, card.id)))
        .filter((p): p is CardProgress => !!p && p.reviews > 0)
        .map((p) => retrievability(p.fsrs, now));
      if (!rs.length) continue;
      const recall = rs.reduce((a, b) => a + b, 0) / rs.length;
      if (recall >= 0.9) continue;
      // Your importance rating (1 to 10, 5 when unrated) weights the gap: an important concept at 80% outranks a minor one at 75%.
      const need = (1 - recall) * (0.5 + (c.importance ?? 5) / 10);
      if (!best || need > best.need) best = { deck, concept: c, recall, need };
    }
  }
  if (!best) return null;
  const { need: _need, ...out } = best;
  return out;
}

/** Concepts you've started that aren't steady yet, across every deck. */
export function conceptsInProgress(concepts: { deck: Deck; info: ConceptInfo[] }[]) {
  return concepts.flatMap(({ deck, info }) => info.filter(inProgress).map((concept) => ({ deck, concept })));
}

/** The first concept still waiting to be studied, in deck order. */
function nextToStudy(concepts: { deck: Deck; info: ConceptInfo[] }[]) {
  for (const { deck, info } of concepts) {
    const c = info.find((k) => k.stage === 'new' && k.playable.length > 0);
    if (c) return { deck, concept: c };
  }
  return null;
}

export function dailyPlan(args: {
  decks: Deck[];
  progress: Map<string, CardProgress>;
  scored: ScoredEvent[];
  queue: Queue;
  concepts: { deck: Deck; info: ConceptInfo[] }[];
  /** New cards today, after the weekly limit. */
  newToday: QueueItem[];
  now: number;
  /** Concepts in progress at once; 0 turns the limit off. */
  conceptCap?: number;
}): DailyPlan {
  const { decks, progress, scored, queue, concepts, newToday, now, conceptCap = 0 } = args;
  const due = queue.due.filter((i) => isBuilt(i.card));
  const weak = weakCards(decks, progress, scored, queue, now);
  const concept = weakestConcept(concepts, progress, now);
  const steps: PlanStep[] = [];

  if (due.length)
    steps.push({ kind: 'due', title: `Review ${due.length} due ${due.length === 1 ? 'card' : 'cards'}`, detail: 'These are about to slip. They come first.', items: due, minutes: minutes(due.length) });
  if (weak.length)
    steps.push({
      kind: 'drill',
      title: `Drill your ${weak.length} weakest ${weak.length === 1 ? 'card' : 'cards'}`,
      detail: weak.some((w) => w.misses > 0) ? 'Cards you missed in the last two weeks, or are close to forgetting. Practice, so no XP.' : 'Cards close to forgetting. Practice, so no XP.',
      items: weak,
      minutes: minutes(weak.length),
    });
  if (concept)
    steps.push({
      kind: 'explain',
      title: `Explain ${concept.concept.label} from memory`,
      detail: `Your weakest concept right now (${Math.round(concept.recall * 100)}% recall across its cards, in ${concept.deck.title}). Do a brain dump on its page in Decks.`,
    });
  if (newToday.length)
    steps.push({ kind: 'new', title: `Learn ${newToday.length} new ${newToday.length === 1 ? 'card' : 'cards'}`, detail: 'From concepts you have already studied.', items: newToday, minutes: minutes(newToday.length) });
  const next = nextToStudy(concepts);
  if (next) {
    const busy = conceptsInProgress(concepts);
    const full = conceptCap > 0 && busy.length >= conceptCap;
    if (full)
      steps.push({
        kind: 'preview',
        title: `Preview ${next.concept.label}`,
        detail: `Skim its cards with answers and your notes, five to ten minutes, no recall. You have ${busy.length} concepts in progress (${busy.map((b) => b.concept.label).join(', ')}), so hold off adding its cards until one is steady.`,
      });
    else if (!newToday.length)
      steps.push({
        kind: 'study',
        title: `Study ${next.concept.label}`,
        detail: `Next concept in ${next.deck.title}. Preview it first: skim its cards with answers. Then read it in your notes and tap "I've studied it" on its page in Decks.`,
      });
    else
      steps.push({
        kind: 'preview',
        title: `Preview ${next.concept.label}`,
        detail: `Up next in ${next.deck.title}. Skim its cards with answers for five to ten minutes so tomorrow's study has a frame to land in.`,
      });
  }
  return { steps, weakCards: weak, weakConcept: concept };
}
