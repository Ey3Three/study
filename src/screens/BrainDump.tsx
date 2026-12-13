// Brain dump: explain a concept from memory, then check it against the concept's cards.
// This is step 4 of your study loop: dump, then mirror. Every card you didn't cover is a study target.
import { useState } from 'react';
import type { ConceptInfo } from '../core/mastery';
import type { QueueItem } from '../core/queue';
import { cardAnswer, cardPrompt, isBuilt, type Deck } from '../core/types';
import { useApp } from '../state';
import { Importance } from '../ui/Importance';

/** Your mirror grading prompt, word for word from Study → Create → Teach → Audit (Tools and Prompts). */
const MIRROR_PROMPT =
  'Here is my explanation of [topic], dictated from memory. Grade it against the sources in this notebook. Mark what is accurate, what is wrong, and what is missing, and quote the source passage for each correction. Then name the one gap to study next.';

export function mirrorPrompt(topic: string, dump: string) {
  return `${MIRROR_PROMPT.replace('[topic]', topic)}\n\n${dump}`;
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      window.prompt('Copy this:', text);
    }
  }
  return <button className="btn block" onClick={copy}>{done ? 'Copied' : label}</button>;
}

type Step = 'write' | 'check' | 'done';

export function BrainDump({ deck, info, onStart, onSaved, onDone }: {
  deck: Deck;
  info: ConceptInfo;
  onStart: (items: QueueItem[], title: string, mode: 'practice') => void;
  /** Called once the dump is saved. */
  onSaved?: () => void;
  /** Called when you close the result. */
  onDone?: () => void;
}) {
  const { addNote } = useApp();
  const [step, setStep] = useState<Step | null>(null);
  const [text, setText] = useState('');
  const [covered, setCovered] = useState<Set<string>>(new Set());
  const [depth, setDepth] = useState<'integrated' | 'isolated' | null>(null);
  const [saving, setSaving] = useState(false);
  const cards = info.playable;
  const missed = cards.filter((c) => !covered.has(c.id));

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await addNote({
        note: 'dump', deckId: deck.id, target: info.id, text: text.trim(), covered: [...covered], of: cards.length,
        ...(depth ? { depth } : {}),
      });
      setStep('done');
      onSaved?.();
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    const wasDone = step === 'done';
    setStep(null);
    setText('');
    setCovered(new Set());
    setDepth(null);
    if (wasDone) onDone?.();
  }

  if (step === null) {
    return (
      <div className="panel">
        <h3>Brain dump</h3>
        <p className="small" style={{ margin: '6px 0 12px' }}>
          Close your notes. Explain everything you know about {info.label} in your own words: what causes what, and how
          you'd cue it. Then check it against the cards.
          {!info.clean && ' A dump that covers every card is part of reaching ranger.'}
        </p>
        <button className="btn primary block" disabled={cards.length === 0} onClick={() => setStep('write')}>Start a brain dump</button>
      </div>
    );
  }

  if (step === 'write') {
    return (
      <div className="panel">
        <h3>{info.label}, from memory</h3>
        <label className="field">
          <span>Type it, or dictate with your keyboard's microphone or Wispr Flow. Messy is fine.</span>
          <textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </label>
        <div className="row">
          <button className="btn primary" disabled={!text.trim()} onClick={() => setStep('check')}>Check it against the cards</button>
          <button className="btn quiet" onClick={reset}>Cancel</button>
        </div>
      </div>
    );
  }

  if (step === 'check') {
    return (
      <div className="panel">
        <h3>Mirror it</h3>
        <p className="small" style={{ margin: '6px 0 0' }}>Tick each card your dump covered. Be strict: if you'd only have recognized it, leave it.</p>
        <ul className="list">
          {cards.map((c) => (
            <li key={c.id}>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={covered.has(c.id)}
                  onChange={(e) => {
                    const next = new Set(covered);
                    if (e.target.checked) next.add(c.id);
                    else next.delete(c.id);
                    setCovered(next);
                  }}
                />
                <span>
                  <span className="small">{cardPrompt(c)}</span>
                  <span className="small-answer answer" style={{ display: 'block' }}>{cardAnswer(c)}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <details className="small" style={{ margin: '8px 0 12px' }}>
          <summary>Reread my dump</summary>
          <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>
        </details>
        <fieldset className="depth">
          <legend className="small">How did you explain it? <span className="muted">(watch for this every time)</span></legend>
          <label className="check-row small">
            <input type="radio" name="depth" checked={depth === 'integrated'} onChange={() => setDepth('integrated')} />
            <span>Connected: I said what causes what, and why it matters in a pose or a cue.</span>
          </label>
          <label className="check-row small">
            <input type="radio" name="depth" checked={depth === 'isolated'} onChange={() => setDepth('isolated')} />
            <span>A list: I named facts one by one.</span>
          </label>
        </fieldset>
        <button className="btn primary block" disabled={saving} onClick={save}>Save: {covered.size} of {cards.length} covered</button>
      </div>
    );
  }

  return (
    <div className="panel">
      <h3>{missed.length === 0 ? 'Nothing missed' : `${covered.size} of ${cards.length} covered`}</h3>
      <p className="small" style={{ margin: '6px 0 12px' }}>
        {missed.length === 0
          ? 'Your dump covered every card. Saved.'
          : `Saved. The ${missed.length} you missed are your study targets.`}
      </p>
      {missed.filter(isBuilt).length > 0 && (
        <button
          className="btn block"
          style={{ marginBottom: 8 }}
          onClick={() => onStart(missed.filter(isBuilt).map((card) => ({ deck, card, isNew: false })), `${info.label}: missed`, 'practice')}
        >
          Practice the {missed.length} you missed <span className="muted small">no XP</span>
        </button>
      )}
      <div style={{ margin: '4px 0 12px' }}>
        <Importance deckId={deck.id} conceptId={info.id} value={info.importance} label="Now judge it: how important is this to your teaching?" />
      </div>
      <CopyButton text={mirrorPrompt(info.label, text.trim())} label="Copy with my mirror grading prompt" />
      <p className="muted small" style={{ margin: '6px 0 12px' }}>Paste it into the matching Track notebook to check it against your sources.</p>
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={reset}>Done</button>
    </div>
  );
}

export function DumpHistory({ info }: { info: ConceptInfo }) {
  if (info.dumps.length === 0) return null;
  return (
    <>
      <h2>Your brain dumps</h2>
      <ul className="list">
        {[...info.dumps].reverse().map((d) => (
          <li key={d.id}>
            <details>
              <summary className="small">
                {new Date(d.ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · {d.covered.length} of {d.of} covered
              </summary>
              <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{d.text}</p>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
