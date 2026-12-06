// Scores a map rebuild against your reference map.
// Keywords are matched by their words, not their ids, so two keywords with the same words
// (like the two "Elicit"s in Elicit, Provide, Elicit) are interchangeable.
import type { MapCard, MapEdge } from './types';

/** Where you put each keyword: keyword id → group id, or null for "stands alone". */
export type Placement = Record<string, string | null>;

export interface AttemptEdge {
  f: string;
  t: string;
  l?: string;
}

export interface MapAttempt {
  placement: Placement;
  edges: AttemptEdge[];
}

export type EdgeResult =
  | { status: 'matched'; ref: MapEdge; yours: AttemptEdge; reversed: boolean }
  | { status: 'missed'; ref: MapEdge };

export interface MapScore {
  groupsRight: number;
  groupsTotal: number;
  /** Keyword ids you put in the wrong group. */
  misplaced: string[];
  edges: EdgeResult[];
  /** Links you drew that aren't on your reference map. */
  extra: AttemptEdge[];
  matched: number;
  /** Matched links you drew pointing the other way. */
  reversed: number;
}

export function groupOf(card: MapCard, keywordId: string): string | null {
  return card.groups.find((g) => g.members.includes(keywordId))?.id ?? null;
}

export function scoreMap(card: MapCard, attempt: MapAttempt): MapScore {
  const word = (id: string) => (card.keywords.find((k) => k.id === id)?.l ?? id).trim().toLowerCase();

  const misplaced: string[] = [];
  for (const k of card.keywords) {
    if ((attempt.placement[k.id] ?? null) !== groupOf(card, k.id)) misplaced.push(k.id);
  }

  const pair = (e: { f: string; t: string }) => [word(e.f), word(e.t)].sort().join('|');
  const unused = [...attempt.edges];
  const edges: EdgeResult[] = card.edges.map((ref) => {
    const i = unused.findIndex((e) => pair(e) === pair(ref));
    if (i < 0) return { status: 'missed', ref };
    const [yours] = unused.splice(i, 1);
    const reversed = word(yours.f) !== word(ref.f) && word(ref.f) !== word(ref.t);
    return { status: 'matched', ref, yours, reversed };
  });
  const matched = edges.filter((e) => e.status === 'matched');

  return {
    groupsRight: card.keywords.length - misplaced.length,
    groupsTotal: card.keywords.length,
    misplaced,
    edges,
    extra: unused,
    matched: matched.length,
    reversed: matched.filter((e) => e.status === 'matched' && e.reversed).length,
  };
}

/** GRINDE, word for word from your tutor rules (Study → Create → Teach → Audit). */
export const GRINDE: { id: string; label: string; check: string }[] = [
  { id: 'G', label: 'Grouping', check: 'Grouping' },
  { id: 'R', label: 'Relational', check: 'every link labeled with how or why' },
  { id: 'I', label: 'Interconnected', check: 'branches link across' },
  { id: 'N', label: 'Non-verbal', check: 'a symbol or sketch where it carries meaning' },
  { id: 'D', label: 'Directional', check: 'arrows show cause and effect' },
  { id: 'E', label: 'Emphasized', check: 'the most important nodes biggest' },
];
