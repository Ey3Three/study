// Flip card: commit to an answer, reveal it, then grade yourself honestly.
// Typing a few words or saying it out loud first turns "that looks familiar" into real recall.
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state';
import type { FlipCard as Flip, Grade } from '../core/types';
import { Hook, SourceLink, XpBadge, type CardProps } from './shared';
import { canListen, canSpeak, listen, speak } from '../ui/voice';

const GRADES: { grade: Grade; label: string; hint: string }[] = [
  { grade: 1, label: 'Again', hint: "didn't recall" },
  { grade: 2, label: 'Hard', hint: 'with effort' },
  { grade: 3, label: 'Good', hint: 'recalled' },
  { grade: 4, label: 'Easy', hint: 'instantly' },
];

export function FlipCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as Flip;
  const { settings } = useApp();
  const [shown, setShown] = useState(false);
  const [attempt, setAttempt] = useState('');
  const [saidIt, setSaidIt] = useState(false);
  const committed = !settings.commitBeforeReveal || attempt.trim().length > 0 || saidIt;
  const [graded, setGraded] = useState<Grade | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const voice = canSpeak && settings.voice;
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState('');
  const stopRef = useRef<() => void>(() => {});

  function toggleMic() {
    if (listening) return stopRef.current();
    setMicNote('');
    setListening(true);
    stopRef.current = listen(
      (text) => setAttempt(text),
      (error) => {
        setListening(false);
        if (error) setMicNote(error);
      },
    );
  }
  useEffect(() => () => stopRef.current(), []);

  // Voice mode reads the answer back when you reveal it.
  useEffect(() => {
    if (shown && voice) speak(card.back);
  }, [shown, voice, card.back]);

  async function grade(g: Grade) {
    if (graded) return;
    setGraded(g);
    setXp(await onGrade(g));
  }

  return (
    <div className="card">
      <div className="tag">{item.deck.title}{item.isNew ? ' · new' : ''}</div>
      <p className="prompt">{card.front}</p>

      {!shown && settings.commitBeforeReveal && (
        <div className="commit">
          <label className="field" style={{ marginTop: 0 }}>
            <span>Your answer first</span>
            <textarea
              rows={2}
              value={attempt}
              onChange={(e) => setAttempt(e.target.value)}
              placeholder="A few words is enough"
              autoFocus
            />
          </label>
          {voice && canListen && (
            <button className={`btn block ${listening ? 'listening' : ''}`} style={{ marginBottom: 8 }} onClick={toggleMic}>
              {listening ? 'Listening… tap to stop' : 'Answer out loud'}
            </button>
          )}
          {micNote && <p className="muted small" style={{ marginTop: 0 }}>{micNote}</p>}
          <label className="toggle small" style={{ minHeight: 40 }}>
            <span>I said it out loud instead</span>
            <input type="checkbox" checked={saidIt} onChange={(e) => setSaidIt(e.target.checked)} />
          </label>
        </div>
      )}

      {!shown && (
        <button className="btn primary block" onClick={() => setShown(true)} disabled={!committed} autoFocus={!settings.commitBeforeReveal}>
          Show answer
        </button>
      )}

      {shown && (
        <>
          {attempt.trim() && (
            <div className="attempt">
              <span className="muted small">You said</span>
              <div>{attempt}</div>
            </div>
          )}
          <div className="answer">{card.back}</div>
          {card.x && <p>{card.x}</p>}
          <SourceLink url={card.source_url ?? item.deck.source_url} drive={card.drive_url} cite={card.cite} />
          <Hook deckId={item.deck.id} cardId={item.card.id} />

          {!graded ? (
            <div className="grades" role="group" aria-label="How well did you recall it?">
              {GRADES.map((g) => (
                <button key={g.grade} className={`btn ${g.grade === 1 ? 'again' : ''}`} onClick={() => grade(g.grade)}>
                  {g.label}
                  <small>{g.hint}</small>
                </button>
              ))}
            </div>
          ) : (
            <div className={`feedback ${graded > 1 ? 'right animate' : 'wrong'}`} role="status">
              <div className="verdict">
                <span>{GRADES[graded - 1].label}</span>
                <span style={{ marginLeft: 'auto' }}><XpBadge xp={xp} mode={mode} /></span>
              </div>
            </div>
          )}
        </>
      )}

      {graded && (
        <button className="btn primary block" style={{ marginTop: 16 }} onClick={onNext} autoFocus>
          Continue
        </button>
      )}
    </div>
  );
}
