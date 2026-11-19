// XP and levels. Points follow real recall, so easy cards can't be farmed.
import type { Grade } from './types';

/** XP scale for a successful recall. */
export const XP_BASE = 25;
/** First time you learn a card. */
export const XP_NEW = 5;
/** A miss still earns a point, so honest grading is never punished. */
export const XP_AGAIN = 1;

export interface XpInput {
  grade: Grade;
  /** True when the review was scheduled (due) and moved the schedule. */
  scheduled: boolean;
  /** True when this card already earned XP today. */
  earnedToday: boolean;
  /** True when this is the card's first ever scheduled review. */
  firstReview: boolean;
  /** FSRS retrievability just before the review, 0 to 1. */
  retrievability: number;
  /** FSRS difficulty just before the review, 1 to 10. */
  difficulty: number;
}

/**
 * XP for one review.
 * - Practice, early or repeat reviews earn nothing.
 * - A miss earns 1.
 * - A recall earns XP_BASE × (1 − R) × (0.5 + D/10): a card you knew for sure (R near 1) earns about 1,
 *   a hard card remembered after a long gap (low R, high D) earns 15 to 25.
 */
export function xpForReview(i: XpInput): number {
  if (!i.scheduled || i.earnedToday) return 0;
  if (i.grade === 1) return XP_AGAIN;
  if (i.firstReview) return XP_NEW;
  const r = Math.min(1, Math.max(0, i.retrievability));
  const d = Math.min(10, Math.max(1, i.difficulty));
  return Math.max(1, Math.round(XP_BASE * (1 - r) * (0.5 + d / 10)));
}

/** Total XP needed to reach `level` (level 1 needs 0). */
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round(50 * Math.pow(level - 1, 1.5));
}

export interface LevelInfo {
  level: number;
  /** XP earned inside the current level. */
  into: number;
  /** XP the current level spans. */
  span: number;
}

export function levelFor(xp: number): LevelInfo {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const floor = xpForLevel(level);
  return { level, into: xp - floor, span: xpForLevel(level + 1) - floor };
}
