// Write or edit a card of your own. You write every word; it goes into the "Your cards" deck.
import { useState } from 'react';
import { useApp } from '../state';

export function UserCardForm({
  cardId,
  initial,
  from,
  hint,
  onDone,
}: {
  cardId?: string;
  initial?: { front: string; back: string };
  from?: string[];
  hint?: string;
  onDone: (saved: boolean) => void;
}) {
  const { saveUserCard } = useApp();
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving || !front.trim() || !back.trim()) return;
    setSaving(true);
    try {
      await saveUserCard({ cardId: cardId ?? `own-${crypto.randomUUID().slice(0, 8)}`, front: front.trim(), back: back.trim(), from });
      onDone(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="user-card-form">
      {hint && <p className="muted small" style={{ margin: '0 0 8px' }}>{hint}</p>}
      <label className="field" style={{ marginTop: 0 }}>
        <span>Front: the question</span>
        <textarea rows={2} value={front} onChange={(e) => setFront(e.target.value)} autoFocus />
      </label>
      <label className="field">
        <span>Back: your answer</span>
        <textarea rows={3} value={back} onChange={(e) => setBack(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn primary" disabled={saving || !front.trim() || !back.trim()} onClick={save}>Save card</button>
        <button className="btn quiet" disabled={saving} onClick={() => onDone(false)}>Cancel</button>
      </div>
    </div>
  );
}
