import { useState } from 'react';
import { useApp } from '../state';

/** Rate a concept 1 to 10: how much it matters to your teaching. Tap the same number again to clear it. */
export function Importance({
  deckId,
  conceptId,
  value,
  label = 'How important is this to your teaching?',
}: {
  deckId: string;
  conceptId: string;
  value?: number;
  label?: string;
}) {
  const { addNote } = useApp();
  const [saving, setSaving] = useState(false);

  async function rate(n: number) {
    if (saving) return;
    setSaving(true);
    try {
      await addNote({ note: 'rank', deckId, target: conceptId, text: value === n ? '' : String(n) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <p className="small" style={{ margin: '0 0 2px' }}>{label}</p>
      <div className="rank-row" role="group" aria-label={label}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            className={`btn${value === n ? ' on' : ''}`}
            aria-pressed={value === n}
            disabled={saving}
            onClick={() => rate(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        1 is trivia, 10 is something you use in every class. Your plan reviews the important ones first.
      </p>
    </div>
  );
}
