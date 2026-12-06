// Badges for real milestones only. Every one is earned by recall over time, none by tapping.
import type { ConceptInfo } from './mastery';
import type { Stats } from './stats';
import type { Deck } from './types';

export interface Badge {
  id: string;
  label: string;
  /** What earns it. */
  needs: string;
  earned: boolean;
}

export function computeBadges(stats: Stats, concepts: { deck: Deck; info: ConceptInfo[] }[], ownCards = 0): Badge[] {
  const all = concepts.flatMap((c) => c.info);
  const atLeastRanger = (i: ConceptInfo) => i.stage === 'ranger' || i.stage === 'retired';
  const deckDone = concepts.find((c) => c.info.length > 0 && c.info.every(atLeastRanger));
  return [
    { id: 'streak-7', label: 'One week', needs: 'A 7-day streak', earned: stats.streak.best >= 7 },
    { id: 'streak-30', label: 'One month', needs: 'A 30-day streak', earned: stats.streak.best >= 30 },
    { id: 'reviews-100', label: '100 reviews', needs: '100 scheduled reviews', earned: stats.scheduledReviews >= 100 },
    { id: 'reviews-1000', label: '1,000 reviews', needs: '1,000 scheduled reviews', earned: stats.scheduledReviews >= 1000 },
    { id: 'first-dump', label: 'From memory', needs: 'Your first brain dump', earned: all.some((i) => i.dumps.length > 0) },
    { id: 'clean-dump', label: 'Nothing missed', needs: 'A brain dump that covers every card in a concept', earned: all.some((i) => i.clean) },
    { id: 'first-ranger', label: 'First ranger', needs: 'A concept at ranger', earned: all.some(atLeastRanger) },
    { id: 'first-retired', label: 'In the room', needs: 'A concept showed up in class unplanned', earned: all.some((i) => i.stage === 'retired') },
    {
      id: 'deck-ranger',
      label: deckDone ? `${deckDone.deck.title} ranger` : 'Whole deck',
      needs: 'Every concept in a deck at ranger',
      earned: !!deckDone,
    },
    { id: 'first-own-card', label: 'Your own card', needs: 'Write your first higher-order card', earned: ownCards > 0 },
  ];
}
