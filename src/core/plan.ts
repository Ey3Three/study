// The daily plan: four steps a day, which ones you finished, and which days count.
// Method sources: your Study Playbook ("free recall first, notes second", "spaced 24 hours → 1 week → 1 month"),
// Study → Create → Teach → Audit (step 7 spacing, the three outputs), and the transcripts you shared
// (reconstructive retrieval before flashcards; monitor and adjust).
import { addDays, dayKey, dayStart, weekKey } from './dates';
import type { Marks } from './marks';
import type { ConceptInfo, Stage } from './mastery';
import type { Dump, Notes } from './notes';
import type { ScoredEvent } from './replay';
import type { Deck } from './types';
export { conceptsInProgress } from './weak';

/** The first day the daily minimum decides your streak. Earlier days count with the old rule (one card). */
export const PLAN_START = '2026-12-10';
/** With a big backlog, the reviews step is done after this many scheduled reviews in a day. */
export const REVIEW_CAP = 50;
/** Micro-learning burst floor: 5 cards (or a quick recall) keeps momentum on hectic days. */
export const MICRO_CARDS = 5;
/** Focus concepts you can have at once. */
export const MAX_FOCUS = 2;
/** Days after the 1st, 2nd and 3rd (and later) brain dump before the concept is due for recall again. */
export const RECALL_SPACING = [1, 7, 30];
/** The deck id plan marks and notes are filed under. */
export const PLAN = 'plan';

export type StepId = 'recall' | 'patch' | 'reviews' | 'close';
export const STEPS: { id: StepId; label: string; minutes: number; required: boolean }[] = [
  { id: 'recall', label: 'Recall', minutes: 10, required: true },
  { id: 'patch', label: 'Patch the holes', minutes: 10, required: false },
  { id: 'reviews', label: 'Reviews', minutes: 8, required: true },
  { id: 'close', label: 'Close', minutes: 2, required: false },
];

export const stepKey = (day: string, step: StepId) => `${day}:${step}`;

export interface DayRecord {
  recall: boolean;
  patch: boolean;
  reviews: boolean;
  close: boolean;
  /** Cards answered that day, practice included. */
  cards: number;
  /** Brain dumps saved that day. */
  dumps: (Dump & { key: string })[];
}

export type DayState = 'full' | 'minimum' | 'some' | 'none' | 'frozen' | 'future';

/** Every brain dump, with the concept it was on. */
export function allDumps(notes: Notes): (Dump & { key: string })[] {
  const out: (Dump & { key: string })[] = [];
  for (const [key, list] of notes.dumps) for (const d of list) out.push({ ...d, key });
  return out.sort((a, b) => a.ts - b.ts);
}

/** Pre-index dumps by day key (oldest first within each day), for fast per-day lookups. */
export function dumpsByDay(notes: Notes): Map<string, (Dump & { key: string })[]> {
  const byDay = new Map<string, (Dump & { key: string })[]>();
  for (const d of allDumps(notes)) {
    const dk = dayKey(d.ts);
    const list = byDay.get(dk);
    if (list) list.push(d);
    else byDay.set(dk, [d]);
  }
  return byDay;
}

const covers = (d: Dump) => d.covered.length >= d.of;

/** What you did on one day. */
export function dayRecord(
  day: string,
  notes: Notes,
  marks: Marks,
  cardsByDay: Map<string, number>,
  byDay?: Map<string, (Dump & { key: string })[]>,
): DayRecord {
  const dumps = byDay ? (byDay.get(day) ?? []) : allDumps(notes).filter((d) => dayKey(d.ts) === day);
  // Match missedToday: judge each concept by its latest dump that day.
  const latestByConcept = new Map<string, Dump & { key: string }>();
  for (const d of dumps) latestByConcept.set(d.key, d);
  const latestDumps = [...latestByConcept.values()];
  return {
    recall: dumps.length > 0,
    // Patching is done when you ticked it, or when the latest dump for each concept that day covered everything.
    patch: marks.steps.has(stepKey(day, 'patch')) || (latestDumps.length > 0 && latestDumps.every(covers)),
    reviews: marks.steps.has(stepKey(day, 'reviews')),
    close: notes.closes.has(day),
    cards: cardsByDay.get(day) ?? 0,
    dumps,
  };
}

/** The daily minimum: recall and reviews. Before PLAN_START, one answered card (or a dump) was enough. */
export function minimumMet(day: string, r: DayRecord): boolean {
  if (day < PLAN_START) return r.cards > 0 || r.recall;
  return r.recall && r.reviews;
}

/** Micro-learning floor: a 5-card burst or quick recall keeps daily momentum alive on hectic days. */
export function microDayMet(r: DayRecord): boolean {
  return r.cards >= MICRO_CARDS || r.recall;
}

export function dayState(day: string, r: DayRecord, today: string, frozen: Set<string>): DayState {
  if (day > today) return 'future';
  if (minimumMet(day, r)) return day >= PLAN_START && r.patch && r.close ? 'full' : 'minimum';
  if (frozen.has(day)) return 'frozen';
  return r.cards > 0 || r.recall || r.close ? 'some' : 'none';
}

/** Days that count toward the streak, from the first thing you ever did to today. */
export function countedDays(notes: Notes, marks: Marks, cardsByDay: Map<string, number>, now: number): string[] {
  const byDay = dumpsByDay(notes);
  const days = new Set<string>([...cardsByDay.keys(), ...byDay.keys()]);
  const today = dayKey(now);
  return [...days].filter((d) => d <= today && minimumMet(d, dayRecord(d, notes, marks, cardsByDay, byDay)));
}

/** Scheduled reviews of cards you'd already started, answered today. */
export function dueReviewsToday(scored: ScoredEvent[], now: number): number {
  const today = dayKey(now);
  return scored.filter((s) => s.scheduled && !s.firstReview && dayKey(s.event.ts) === today).length;
}

/** The reviews step is done when nothing is due, or after REVIEW_CAP reviews on a backlog day. */
export const reviewsDone = (dueLeft: number, doneToday: number) => dueLeft === 0 || doneToday >= REVIEW_CAP;

export interface RecallPick {
  deck: Deck;
  info: ConceptInfo;
  /** focus: one of your focus concepts. spaced: a concept whose last dump is due again (1, 7, 30 days). */
  reason: 'focus' | 'spaced';
  /** Days since the last dump, if any. */
  sinceLast: number | null;
  /** Days past its spacing, for spaced picks. */
  overdue: number;
  why?: string;
}

const daysBetween = (a: string, b: string) => Math.round((dayStart(b).getTime() - dayStart(a).getTime()) / 86_400_000);

/**
 * Concepts to recall today, best first: focus concepts, then concepts due again by your 1 → 7 → 30 day spacing.
 * A concept you already dumped today drops off. A focus concept you haven't studied yet is included
 * (Today asks you to study it first).
 */
export function recallCandidates(concepts: { deck: Deck; info: ConceptInfo[] }[], marks: Marks, notes: Notes, now: number): RecallPick[] {
  const today = dayKey(now);
  const out: RecallPick[] = [];
  for (const { deck, info } of concepts) {
    for (const c of info) {
      const key = `${deck.id}/${c.id}`;
      const last = c.dumps[c.dumps.length - 1];
      const lastDay = last ? dayKey(last.ts) : null;
      if (lastDay === today) continue;
      const since = lastDay ? daysBetween(lastDay, today) : null;
      if (marks.focus.has(key)) {
        out.push({ deck, info: c, reason: 'focus', sinceLast: since, overdue: 0, why: notes.whys.get(key) });
        continue;
      }
      if (c.stage === 'new' || since === null) continue;
      const gap = RECALL_SPACING[Math.min(c.dumps.length, RECALL_SPACING.length) - 1];
      if (since >= gap) out.push({ deck, info: c, reason: 'spaced', sinceLast: since, overdue: since - gap });
    }
  }
  return out.sort((a, b) => {
    if (a.reason !== b.reason) return a.reason === 'focus' ? -1 : 1;
    if (b.overdue !== a.overdue) return b.overdue - a.overdue;
    return (b.info.importance ?? 5) - (a.info.importance ?? 5);
  });
}

/** The cards today's dumps missed: what to patch. */
export function missedToday(concepts: { deck: Deck; info: ConceptInfo[] }[], notes: Notes, now: number) {
  const today = dayKey(now);
  const out: { deck: Deck; info: ConceptInfo; cardIds: string[] }[] = [];
  for (const { deck, info } of concepts) {
    for (const c of info) {
      const d = [...c.dumps].reverse().find((x) => dayKey(x.ts) === today);
      if (!d) continue;
      const missed = c.playable.filter((card) => !d.covered.includes(card.id)).map((card) => card.id);
      if (missed.length) out.push({ deck, info: c, cardIds: missed });
    }
  }
  return out;
}

export interface WeekScore {
  /** Days so far this week (Monday first), up to today. */
  daysSoFar: number;
  daysMet: number;
  dumps: number;
  integrated: number;
  /** Cards you handled in the weekly review lists this week. */
  handled: number;
  focus: { deck: Deck; label: string; stage: Stage; why?: string }[];
}

export function weekScore(
  concepts: { deck: Deck; info: ConceptInfo[] }[],
  notes: Notes,
  marks: Marks,
  cardsByDay: Map<string, number>,
  now: number,
): WeekScore {
  const today = dayKey(now);
  const start = weekKey(today);
  const byDay = dumpsByDay(notes);
  const days = Array.from({ length: daysBetween(start, today) + 1 }, (_, i) => addDays(start, i));
  const dumps = days.flatMap((d) => byDay.get(d) ?? []);
  return {
    daysSoFar: days.length,
    daysMet: days.filter((d) => minimumMet(d, dayRecord(d, notes, marks, cardsByDay, byDay))).length,
    dumps: dumps.length,
    integrated: dumps.filter((d) => d.depth === 'integrated').length,
    handled: [...marks.weeklyAt.values()].filter((ts) => {
      const dk = dayKey(ts);
      return dk >= start && dk <= today;
    }).length,
    focus: concepts.flatMap(({ deck, info }) =>
      info.filter((c) => marks.focus.has(`${deck.id}/${c.id}`)).map((c) => ({ deck, label: c.label, stage: c.stage, why: notes.whys.get(`${deck.id}/${c.id}`) })),
    ),
  };
}
