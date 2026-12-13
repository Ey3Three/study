// Pieces shared by every card type.
import type { QueueItem } from '../core/queue';
import { useState } from 'react';
import { cardKey, safeUrl, type Grade, type InfoType } from '../core/types';
import { useApp } from '../state';

export interface CardProps {
  item: QueueItem;
  mode: 'due' | 'practice';
  /** Saves the grade and resolves with the XP earned. */
  onGrade: (grade: Grade, text?: string) => Promise<number>;
  onNext: () => void;
}

/** Where a source URL lives, for link labels ("in Google Docs ↗", "in Drive ↗", "in Notion ↗"). */
export function sourceWhere(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === 'docs.google.com') return 'in Google Docs ↗';
    if (host === 'drive.google.com') return 'in Drive ↗';
  } catch {
    // fall through to default label
  }
  return 'in Notion ↗';
}

/** The answer side's sources: the Drive doc that backs the card (cited the way you'd say it), and your notes. */
export function SourceLink({ url, drive, cite }: { url?: string; drive?: string; cite?: string }) {
  const notion = safeUrl(url);
  const doc = safeUrl(drive);
  const label = cite && cite.trim() && cite.trim() !== 'GAP' ? cite.trim() : undefined;
  if (!notion && !doc && !label) return null;
  return (
    <div className="sources">
      {(doc || label) && (
        <div className="cite">
          <span className="muted small">Source</span>{' '}
          {doc ? <a href={doc} target="_blank" rel="noreferrer">{label ?? 'Drive doc'} ↗</a> : <span>{label}</span>}
        </div>
      )}
      {notion && (
        <a className="source" href={notion} target="_blank" rel="noreferrer">
          From your notes {sourceWhere(notion)}
        </a>
      )}
    </div>
  );
}

/** Your version of the answer, when you've written one, with a link to the card's row in Notion to write or rewrite it. */
export function YourWords({ mine, notionUrl, hideText }: { mine?: string; notionUrl?: string; hideText?: boolean }) {
  const text = mine && mine.trim() && mine.trim() !== 'GAP' ? mine.trim() : undefined;
  const href = safeUrl(notionUrl);
  return (
    <>
      {text && !hideText && (
        <div className="mine">
          <span className="muted small">In your words</span>
          <div>{text}</div>
        </div>
      )}
      {href && (
        <a className="source" href={href} target="_blank" rel="noreferrer">
          {text ? 'Rewrite it in Notion ↗' : 'Put it in your words in Notion ↗'}
        </a>
      )}
    </>
  );
}

/** Justin Sung's targeted process for each type of information, as the question to ask yourself on the answer side. */
export const INFO_PROMPTS: Record<InfoType, { label: string; ask: string }> = {
  procedural: { label: 'Procedural', ask: 'Try it in class this week, then note in your audit how it went.' },
  analogous: { label: 'Analogous', ask: 'Where does this analogy hold, and where does it break?' },
  conceptual: { label: 'Conceptual', ask: 'Where does it sit on your map, and what does it connect to?' },
  evidence: { label: 'Evidence', ask: 'Which concept is this evidence for?' },
  reference: { label: 'Reference', ask: 'Pure recall: a flashcard is the right tool for this one.' },
};

/** The card's PACER type and its question, on the answer side. */
export function InfoLine({ info }: { info?: InfoType }) {
  if (!info) return null;
  const p = INFO_PROMPTS[info];
  return (
    <p className={`info-line info-${info}`}>
      <span className="info-tag">{p.label}</span> {p.ask}
    </p>
  );
}

/** The game-style moment after you answer: a big stamp that pops in, then gets out of the way. */
export function Stamp({ right }: { right: boolean }) {
  return (
    <div className={`stamp ${right ? 'right' : 'miss'}`} aria-hidden="true">
      {right ? 'Nice!' : 'Miss'}
    </div>
  );
}

export function XpBadge({ xp, mode }: { xp: number | null; mode: 'due' | 'practice' }) {
  if (xp === null) return null;
  if (mode === 'practice') return <span className="muted small">Practice, no XP</span>;
  return <span className="xp-pop">+{xp} XP</span>;
}

/** Your own memory aid for a card: shown on the answer side, editable any time. */
export function Hook({ deckId, cardId }: { deckId: string; cardId: string }) {
  const { notes, addNote } = useApp();
  const saved = notes.hooks.get(cardKey(deckId, cardId)) ?? '';
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(saved);
  const [saving, setSaving] = useState(false);

  function startEdit() {
    setText(saved);
    setEditing(true);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      if (text.trim() !== saved.trim()) await addNote({ note: 'hook', deckId, target: cardId, text: text.trim() });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="hook">
        <label className="field" style={{ margin: '0 0 8px' }}>
          <span>Your hook: an image, a link to something you know, a cue you'd say in class</span>
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </label>
        <div className="row">
          <button className="btn" disabled={saving} onClick={save}>Save hook</button>
          <button className="btn quiet" disabled={saving} onClick={() => { setText(saved); setEditing(false); }}>Cancel</button>
        </div>
      </div>
    );
  }
  if (saved) {
    return (
      <div className="hook">
        <span className="muted small">Your hook</span>
        <div>{saved}</div>
        <button className="btn quiet small" style={{ paddingLeft: 0, minHeight: 32 }} onClick={startEdit}>Edit</button>
      </div>
    );
  }
  return (
    <button className="btn quiet small" style={{ paddingLeft: 0, minHeight: 36, display: 'flex' }} onClick={startEdit}>
      + Add your hook
    </button>
  );
}
