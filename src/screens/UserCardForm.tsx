// Write or edit a card of your own. Supports Basic, Reversed (bidirectional), Cloze ({{c1::answer::hint}}),
// and Frozen Context for fast atomic batch creation. Saved to "Your cards" (and synced to Flashcards [EB]).
import { useState } from 'react';
import { useApp } from '../state';

interface ClozePair {
  front: string;
  back: string;
}

/** Parses {{c1::answer}} or {{c1::answer::hint}} syntax into atomic flip cards. */
export function parseClozeCards(template: string): ClozePair[] {
  const regex = /\{\{c(\d+)::([^:}]+?)(?:::([^}]+?))?\}\}/g;
  const groups = new Map<string, { answer: string; hint?: string }[]>();
  let m: RegExpExecArray | null;
  while ((m = regex.exec(template)) !== null) {
    const num = m[1];
    const list = groups.get(num) ?? [];
    list.push({ answer: m[2].trim(), hint: m[3]?.trim() });
    groups.set(num, list);
  }
  if (!groups.size) return [];

  const fullText = template.replace(regex, (_, _n, ans) => ans.trim()).trim();
  const out: ClozePair[] = [];
  for (const [num, items] of groups.entries()) {
    const front = template
      .replace(regex, (_, n, ans, hint) => (n === num ? `[${hint?.trim() || '___'}]` : ans.trim()))
      .trim();
    const answers = items.map((i) => i.answer).join(' · ');
    out.push({ front, back: `${answers}\n\n${fullText}` });
  }
  return out;
}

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
  const isEditing = Boolean(cardId);
  const [mode, setMode] = useState<'basic' | 'cloze'>('basic');
  const [contextTag, setContextTag] = useState('');
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [clozeText, setClozeText] = useState('');
  const [reversed, setReversed] = useState(false);
  const [keepAdding, setKeepAdding] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [saving, setSaving] = useState(false);

  const clozePreview = mode === 'cloze' ? parseClozeCards(clozeText) : [];
  const canSave = mode === 'basic'
    ? Boolean(front.trim() && back.trim())
    : clozePreview.length > 0;

  async function save() {
    if (saving || !canSave) return;
    setSaving(true);
    try {
      const prefix = contextTag.trim() ? `[${contextTag.trim()}] ` : '';
      let count = 0;

      if (mode === 'cloze') {
        for (const pair of clozePreview) {
          await saveUserCard({
            cardId: `own-${crypto.randomUUID().slice(0, 8)}`,
            front: `${prefix}${pair.front}`,
            back: pair.back,
            from,
          });
          count++;
        }
      } else {
        const f = `${prefix}${front.trim()}`;
        const b = back.trim();
        await saveUserCard({
          cardId: cardId ?? `own-${crypto.randomUUID().slice(0, 8)}`,
          front: f,
          back: b,
          from,
        });
        count++;
        if (!isEditing && reversed) {
          await saveUserCard({
            cardId: `own-${crypto.randomUUID().slice(0, 8)}`,
            front: `${prefix}${b}`,
            back: front.trim(),
            from,
          });
          count++;
        }
      }

      if (!isEditing && keepAdding) {
        setAddedCount((c) => c + count);
        setFront('');
        setBack('');
        setClozeText('');
      } else {
        onDone(true);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="user-card-form">
      {hint && <p className="muted small" style={{ margin: '0 0 8px' }}>{hint}</p>}

      {!isEditing && (
        <div className="row" style={{ marginBottom: 8 }}>
          <button type="button" className={`btn small ${mode === 'basic' ? 'primary' : 'quiet'}`} onClick={() => setMode('basic')}>Basic</button>
          <button type="button" className={`btn small ${mode === 'cloze' ? 'primary' : 'quiet'}`} onClick={() => setMode('cloze')}>Cloze</button>
          {addedCount > 0 && <span className="pill small" style={{ marginLeft: 'auto' }}>{addedCount} saved</span>}
        </div>
      )}

      {!isEditing && (
        <label className="field" style={{ marginTop: 0 }}>
          <span>Frozen context / topic (optional — stays locked while adding)</span>
          <input
            type="text"
            value={contextTag}
            onChange={(e) => setContextTag(e.target.value)}
            placeholder="e.g. Hip Abductors, Sutra 1, Shoulder"
          />
        </label>
      )}

      {mode === 'basic' ? (
        <>
          <label className="field" style={{ marginTop: isEditing ? 0 : undefined }}>
            <span>Front: the question (1 atomic fact)</span>
            <textarea rows={2} value={front} onChange={(e) => setFront(e.target.value)} autoFocus />
          </label>
          <label className="field">
            <span>Back: your answer</span>
            <textarea rows={3} value={back} onChange={(e) => setBack(e.target.value)} />
          </label>
          {!isEditing && (
            <label className="toggle small" style={{ minHeight: 36 }}>
              <span>Also create reversed card (Back → Front)</span>
              <input type="checkbox" checked={reversed} onChange={(e) => setReversed(e.target.checked)} />
            </label>
          )}
        </>
      ) : (
        <>
          <label className="field">
            <span>Cloze text (use {'{{c1::answer}}'} or {'{{c1::answer::hint}}'})</span>
            <textarea
              rows={3}
              value={clozeText}
              onChange={(e) => setClozeText(e.target.value)}
              placeholder="The {{c1::gluteus medius::hip abductor}} stabilizes the pelvis in Tree Pose."
              autoFocus
            />
          </label>
          {clozePreview.length > 0 && (
            <p className="muted small" style={{ margin: '4px 0 8px' }}>
              Will create {clozePreview.length} atomic {clozePreview.length === 1 ? 'card' : 'cards'}: <b>{clozePreview[0].front}</b>
            </p>
          )}
        </>
      )}

      {!isEditing && (
        <label className="toggle small" style={{ minHeight: 36 }}>
          <span>Keep adding (stay open with frozen context)</span>
          <input type="checkbox" checked={keepAdding} onChange={(e) => setKeepAdding(e.target.checked)} />
        </label>
      )}

      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn primary" disabled={saving || !canSave} onClick={save}>
          {mode === 'cloze' && clozePreview.length > 1
            ? `Save ${clozePreview.length} cards`
            : !isEditing && mode === 'basic' && reversed
              ? 'Save 2 cards (both ways)'
              : 'Save card'}
        </button>
        <button className="btn quiet" disabled={saving} onClick={() => onDone(addedCount > 0)}>
          {addedCount > 0 ? 'Done' : 'Cancel'}
        </button>
      </div>
    </div>
  );
}
