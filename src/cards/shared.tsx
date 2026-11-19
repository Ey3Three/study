// Pieces shared by every card type.
import type { QueueItem } from '../core/queue';
import type { Grade } from '../core/types';

export interface CardProps {
  item: QueueItem;
  mode: 'due' | 'practice';
  /** Saves the grade and resolves with the XP earned. */
  onGrade: (grade: Grade) => Promise<number>;
  onNext: () => void;
}

export function SourceLink({ url }: { url?: string }) {
  if (!url || url === 'GAP') return null;
  return (
    <a className="source" href={url} target="_blank" rel="noreferrer">
      From your notes in Notion ↗
    </a>
  );
}

export function XpBadge({ xp, mode }: { xp: number | null; mode: 'due' | 'practice' }) {
  if (xp === null) return null;
  if (mode === 'practice') return <span className="muted small">Practice, no XP</span>;
  return <span className="xp-pop">+{xp} XP</span>;
}
