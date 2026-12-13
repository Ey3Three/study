// Rewrite: turn a cue into the form your notes teach, then compare with your notes' version and grade yourself.
// What you typed is saved with the answer, so you can reread how your versions change.
import { useState } from 'react';
import { safeUrl, type Grade, type RewriteCard as Rewrite } from '../core/types';
import { Hook, InfoLine, SourceLink, XpBadge, type CardProps, YourWords } from './shared';

const GRADES: { grade: Grade; label: string; hint: string }[] = [
  { grade: 1, label: 'Again', hint: 'missed it' },
  { grade: 2, label: 'Hard', hint: 'partly' },
  { grade: 3, label: 'Good', hint: 'same idea' },
  { grade: 4, label: 'Easy', hint: 'nailed it' },
];

export function RewriteCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as Rewrite;
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const [graded, setGraded] = useState<Grade | null>(null);
  const [xp, setXp] = useState<number | null>(null);

  async function grade(g: Grade) {
    if (graded) return;
    setGraded(g);
    setXp(await onGrade(g, text.trim()));
  }

  return (
    <div className="card">
      <div className="tag">{item.deck.title} · rewrite{card.info ? ` · ${card.info}` : ''}{item.isNew ? ' · new' : ''}</div>
      <p className="muted small" style={{ margin: '8px 0 0' }}>Rewrite it as: <b>{card.task}</b></p>
      <blockquote className="prompt quote">“{card.directive}”</blockquote>

      {!shown && (
        <>
          <label className="field" style={{ marginTop: 0 }}>
            <span>Your version</span>
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </label>
          <button className="btn primary block" disabled={!text.trim()} onClick={() => setShown(true)}>
            Compare with my notes
          </button>
        </>
      )}

      {shown && (
        <>
          <div className="attempt">
            <span className="muted small">You wrote</span>
            <div>{text}</div>
          </div>
          <span className="muted small">Your notes</span>
          <div className="answer">“{card.example}”</div>
          {card.x && <p>{card.x}</p>}
          <SourceLink url={safeUrl(card.source_url) ?? safeUrl(item.deck.source_url)} drive={card.drive_url} cite={card.cite} />
          <YourWords mine={card.mine} notionUrl={card.notion_url} />
          <InfoLine info={card.info} />
          <Hook deckId={item.deck.id} cardId={item.card.id} />

          {!graded ? (
            <div className="grades" role="group" aria-label="How close was your version?">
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
