// Speech: the Track 3 practice room. Word drills, the current sprint as a rehearsal, and a tally for class or tape.
// Prompts come from speech/speech.json (Cue Bank + Pose Bank + sprint, pulled from Notion) and the anatomy decks.
import { useEffect, useMemo, useRef, useState } from 'react';
import speech from '../../speech/speech.json';
import { dayKey } from '../core/dates';
import { FILLERS, type SpeechData } from '../core/speech';
import { useApp } from '../state';

const data = speech as SpeechData;
type Tool = 'words' | 'sprint' | 'tally';
type Source = 'all' | 'cues' | 'poses' | 'anatomy';

const POSES: string[] = Array.from(new Set([...data.poses.map((p) => p.name)]));

const pick = <T,>(list: T[], not?: T): T | undefined => {
  if (list.length === 0) return undefined;
  const choices = not !== undefined ? list.filter((x) => x !== not) : list;
  const pool = choices.length > 0 ? choices : list;
  return pool[Math.floor(Math.random() * pool.length)];
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const today = () => dayKey(Date.now());

// Light per-device memory; the app's real study history lives elsewhere.
function useStored<T>(key: string, initial: T, validate?: (v: unknown) => v is T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return initial;
      const parsed: unknown = JSON.parse(raw);
      if (parsed === null || parsed === undefined) return initial;
      if (validate && !validate(parsed)) return initial;
      return parsed as T;
    } catch {
      return initial;
    }
  });
  const set = (n: T) => { setV(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* storage off */ } };
  return [v, set];
}

export function Speech() {
  const initial = (new URLSearchParams(location.search).get('tool') as Tool) || 'words';
  const [tool, setTool] = useState<Tool>(['words', 'sprint', 'tally'].includes(initial) ? initial : 'words');
  return (
    <div className="screen">
      <h1>Speech</h1>
      <p className="muted small" style={{ margin: '4px 0 12px' }}>
        Track 3 practice. Prompts come from your Cue Bank, Pose Bank and anatomy decks (updated {data.updated}).
      </p>
      <div className="row" role="tablist" aria-label="Speech tools">
        {([['words', 'Word drills'], ['sprint', 'Sprint'], ['tally', 'Tally']] as [Tool, string][]).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tool === id} className={`chip${tool === id ? ' on' : ''}`} onClick={() => setTool(id)}>
            {label}
          </button>
        ))}
      </div>
      <div style={{ marginTop: 14 }}>
        {tool === 'words' && <WordDrills />}
        {tool === 'sprint' && <SprintRehearsal />}
        {tool === 'tally' && <Tally />}
      </div>
    </div>
  );
}

/* ---------- Word drills: Random Noun (3 min, zero fillers) and Open Channel (2 min, never stop) ---------- */

const DRILLS = {
  noun: { label: 'Random Noun · 3:00', secs: 180, rule: 'Speak on the prompt for three minutes. Every filler becomes a silent breath.' },
  channel: { label: 'Open Channel · 2:00', secs: 120, rule: "Don't stop. Don't restart. Don't judge word choice. Keep the channel open." },
} as const;

const isSource = (v: unknown): v is Source => v === 'all' || v === 'cues' || v === 'poses' || v === 'anatomy';
const isDrill = (v: unknown): v is keyof typeof DRILLS => typeof v === 'string' && v in DRILLS;
const isWordLog = (v: unknown): v is { day: string; drill: string; prompt: string; fillers: number }[] => Array.isArray(v);
const isSprintReps = (v: unknown): v is { day: string; clean: number; over: number } =>
  typeof v === 'object' && v !== null && typeof (v as any).day === 'string' && typeof (v as any).clean === 'number' && typeof (v as any).over === 'number';
const isTallyContext = (v: unknown): v is 'Class' | 'Tape' => v === 'Class' || v === 'Tape';
const isCounts = (v: unknown): v is Counts => typeof v === 'object' && v !== null && !Array.isArray(v);
const isTallyLog = (v: unknown): v is { day: string; context: string; line: string }[] => Array.isArray(v);

function WordDrills() {
  const { decks } = useApp();
  const [source, setSource] = useStored<Source>('speech.source', 'all', isSource);
  const [drill, setDrill] = useStored<keyof typeof DRILLS>('speech.drill', 'noun', isDrill);
  const pools = useMemo<Record<Exclude<Source, 'all'>, string[]>>(() => {
    const anatomy = Array.from(
      new Set(
        decks.filter((d) => d.id !== 'mi').flatMap((d) => (d.concepts ?? []).map((c) => c.label)),
      ),
    );
    return { cues: data.cues, poses: POSES, anatomy };
  }, [decks]);
  const pool = useMemo(
    () => (source === 'all' ? [...pools.cues, ...pools.poses, ...pools.anatomy] : pools[source]),
    [pools, source],
  );
  const [prompt, setPrompt] = useState<string | undefined>(() => pick(pool));
  const [left, setLeft] = useState<number>(DRILLS[drill].secs);
  const [running, setRunning] = useState(false);
  const endAtRef = useRef<number | null>(null);
  const [fillers, setFillers] = useState(0);
  const [log, setLog] = useStored<{ day: string; drill: string; prompt: string; fillers: number }[]>('speech.wordLog', [], isWordLog);
  const done = left === 0;

  useEffect(() => { setPrompt((cur) => (cur && pool.includes(cur) ? cur : pick(pool))); }, [pool]);
  useEffect(() => {
    endAtRef.current = null;
    setLeft(DRILLS[drill].secs);
    setRunning(false);
    setFillers(0);
  }, [drill]);
  useEffect(() => {
    if (!running || endAtRef.current === null) return;
    const tick = () => {
      if (endAtRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        endAtRef.current = null;
        setRunning(false);
      }
    };
    tick();
    const t = window.setInterval(tick, 250);
    return () => window.clearInterval(t);
  }, [running]);

  function toggleRunning() {
    if (running) {
      if (endAtRef.current !== null) {
        setLeft(Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000)));
      }
      endAtRef.current = null;
      setRunning(false);
    } else if (left > 0) {
      endAtRef.current = Date.now() + left * 1000;
      setRunning(true);
    }
  }

  function next() {
    endAtRef.current = null;
    setPrompt(pick(pool, prompt));
    setLeft(DRILLS[drill].secs);
    setRunning(false);
    setFillers(0);
  }
  function save() {
    if (!prompt) return;
    setLog([{ day: today(), drill: DRILLS[drill].label, prompt, fillers }, ...log].slice(0, 60));
    next();
  }
  const todayCount = log.filter((l) => l.day === today()).length;

  return (
    <>
      <div className="row">
        {(Object.keys(DRILLS) as (keyof typeof DRILLS)[]).map((d) => (
          <button key={d} className={`chip${drill === d ? ' on' : ''}`} onClick={() => setDrill(d)}>{DRILLS[d].label}</button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        {(['all', 'cues', 'poses', 'anatomy'] as Source[]).map((s) => (
          <button key={s} className={`chip${source === s ? ' on' : ''}`} onClick={() => setSource(s)}>
            {s === 'all' ? 'All' : s === 'cues' ? `Cues (${pools.cues.length})` : s === 'poses' ? `Poses (${pools.poses.length})` : `Anatomy (${pools.anatomy.length})`}
          </button>
        ))}
      </div>

      <div className="card" style={{ textAlign: 'center' }}>
        <span className="tag">{DRILLS[drill].rule}</span>
        <p className="prompt">{prompt ?? 'No prompts in this pool yet.'}</p>
        <div className="big num">{done ? 'Time' : mmss(left)}</div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          {!done && (
            <button className="btn primary" disabled={!prompt} onClick={toggleRunning}>
              {running ? 'Pause' : left === DRILLS[drill].secs ? 'Start' : 'Resume'}
            </button>
          )}
          <button className="btn" onClick={() => setFillers(fillers + 1)}>Filler +1 <span className="num">({fillers})</span></button>
          <button className="btn quiet" disabled={pool.length === 0} onClick={next}>New prompt</button>
        </div>
        {done && (
          <div className={`feedback ${fillers === 0 ? 'right' : 'wrong'}`} role="status">
            <p className="verdict">{fillers === 0 ? 'Zero fillers. The breath took every one.' : `${fillers} filler${fillers > 1 ? 's' : ''}. Each one marks a pause you can take next round.`}</p>
            <button className="btn primary" style={{ marginTop: 10 }} onClick={save}>Log it and go again</button>
          </div>
        )}
      </div>
      <p className="muted small num">{todayCount} drill{todayCount === 1 ? '' : 's'} logged today on this device.</p>
    </>
  );
}

/* ---------- Sprint rehearsal: the current sprint from Track 3, run on a random pose ---------- */

const BREATH_SECS = 5;

function SprintRehearsal() {
  const [pose, setPose] = useState(() => pick(data.poses));
  const [beats, setBeats] = useState(0);
  const [silence, setSilence] = useState(0);
  const [reps, setReps] = useStored<{ day: string; clean: number; over: number }>('speech.sprintReps', { day: today(), clean: 0, over: 0 }, isSprintReps);
  const timer = useRef<number | undefined>(undefined);
  const day = reps.day === today() ? reps : { day: today(), clean: 0, over: 0 };

  useEffect(() => () => window.clearInterval(timer.current), []);

  function beat() {
    window.clearInterval(timer.current);
    if (beats >= 3) {
      // A fourth cue before the silence finished.
      setReps({ ...day, over: day.over + 1 });
      setBeats(4);
      setSilence(0);
      return;
    }
    const n = beats + 1;
    setBeats(n);
    if (n === 3) {
      const endAt = Date.now() + BREATH_SECS * 1000;
      setSilence(BREATH_SECS);
      timer.current = window.setInterval(() => {
        const rem = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        setSilence(rem);
        if (rem === 0) window.clearInterval(timer.current);
      }, 250);
    }
  }
  const held = beats === 3 && silence === 0;
  useEffect(() => { if (held) setReps({ ...day, clean: day.clean + 1 }); }, [held]); // eslint-disable-line react-hooks/exhaustive-deps

  function nextPose() { window.clearInterval(timer.current); setPose(pick(data.poses, pose)); setBeats(0); setSilence(0); }

  return (
    <>
      <div className="panel accent">
        <span className="tag">Sprint</span>
        <h3 style={{ marginTop: 6 }}>{data.sprint.title}</h3>
        <p style={{ margin: '8px 0 0' }}>{data.sprint.focus}</p>
        <p className="muted small" style={{ margin: '6px 0 0' }}>Rehearsal: {data.sprint.rehearsal}</p>
      </div>

      {pose ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <span className="tag">{pose.family ?? 'Pose'}</span>
          <p className="prompt">{pose.name}</p>
          {pose.sanskrit && <p className="muted small" style={{ marginTop: -10 }}>{pose.sanskrit}</p>}
          <div className="row" style={{ justifyContent: 'center', gap: 10, margin: '6px 0 12px' }} aria-label="Beats">
            {[1, 2, 3].map((i) => <span key={i} className={`beat${beats >= i ? ' on' : ''}`}>{i}</span>)}
          </div>
          {beats < 3 && <button className="btn primary block" onClick={beat}>Cue {beats + 1} said</button>}
          {beats === 3 && silence > 0 && (
            <>
              <div className="big num">{silence}</div>
              <p className="muted small">Hold the silence. One full breath.</p>
              <button className="btn block" onClick={beat}>I said a fourth cue</button>
            </>
          )}
          {held && <div className="feedback right" role="status"><p className="verdict">Three beats, and you let that be enough.</p></div>}
          {beats === 4 && <div className="feedback wrong" role="status"><p className="verdict">Fourth cue. Run this pose again and stop on three.</p></div>}
          {(held || beats === 4) && <button className="btn primary block" style={{ marginTop: 10 }} onClick={nextPose}>Next pose</button>}
          {beats < 3 && <button className="btn quiet" style={{ marginTop: 6 }} onClick={nextPose}>Skip pose</button>}
        </div>
      ) : (
        <div className="panel"><p style={{ margin: 0 }}>No poses in the bank yet.</p></div>
      )}

      <div className="stats">
        <div className="stat"><b>{day.clean}</b><span>clean reps today</span></div>
        <div className="stat"><b>{day.over}</b><span>fourth cues today</span></div>
        <div className="stat"><b>{data.poses.length}</b><span>poses in the bank</span></div>
      </div>
      <p className="muted small">Audit question: {data.sprint.audit}</p>
    </>
  );
}

/* ---------- Tally: tap during class review or tape, then copy the line into Teaching Reviews ---------- */

const MARKS = ['Pose-name pauses', 'Three-beat poses', 'Fourth cues', 'Names used'] as const;
type Counts = Record<string, number>;
const zero = (): Counts => Object.fromEntries([...FILLERS, ...MARKS].map((k) => [k, 0]));

function Counter({ k, count, onBump }: { k: string; count: number; onBump: (k: string, d: number) => void }) {
  return (
    <div className="counter">
      <button className="btn" aria-label={`${k} minus one`} onClick={() => onBump(k, -1)}>−</button>
      <button className="counter-hit" onClick={() => onBump(k, 1)}>
        <b className="num">{count}</b><span>{k}</span>
      </button>
    </div>
  );
}

function Tally() {
  const [context, setContext] = useStored<'Class' | 'Tape'>('speech.tallyContext', 'Class', isTallyContext);
  const [counts, setCounts] = useStored<Counts>('speech.tally', zero(), isCounts);
  const [history, setHistory] = useStored<{ day: string; context: string; line: string }[]>('speech.tallyLog', [], isTallyLog);
  const [copied, setCopied] = useState(false);
  const fillerTotal = FILLERS.reduce((n, f) => n + (counts[f] ?? 0), 0);

  const bump = (k: string, d: number) => setCounts({ ...counts, [k]: Math.max(0, (counts[k] ?? 0) + d) });
  const line = () => {
    const fill = FILLERS.filter((f) => counts[f]).map((f) => `${f} ${counts[f]}`).join(', ') || 'none';
    const marks = MARKS.map((m) => `${m.toLowerCase()} ${counts[m] ?? 0}`).join(' · ');
    return `${context} ${today()} · fillers ${fillerTotal} (${fill}) · ${marks}`;
  };
  async function copy() {
    const text = line();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
      window.prompt('Copy this:', text);
    }
  }
  function saveAndReset() { setHistory([{ day: today(), context, line: line() }, ...history].slice(0, 40)); setCounts(zero()); }

  return (
    <>
      <div className="row">
        {(['Class', 'Tape'] as const).map((c) => (
          <button key={c} className={`chip${context === c ? ' on' : ''}`} onClick={() => setContext(c)}>{c}</button>
        ))}
      </div>
      <h3 style={{ marginTop: 16 }}>Fillers · {fillerTotal}</h3>
      <div className="counters">{FILLERS.map((f) => <Counter key={f} k={f} count={counts[f] ?? 0} onBump={bump} />)}</div>
      <h3 style={{ marginTop: 16 }}>Delivery</h3>
      <div className="counters">{MARKS.map((m) => <Counter key={m} k={m} count={counts[m] ?? 0} onBump={bump} />)}</div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn primary" onClick={copy}>{copied ? 'Copied' : 'Copy for Teaching Reviews'}</button>
        <button className="btn" onClick={saveAndReset}>Save and reset</button>
      </div>
      <p className="muted small">Paste the copied line into the class's row (Do differently or T3 · Mouth).</p>
      {history.length > 0 && (
        <div className="panel" style={{ marginTop: 12 }}>
          <h3>Saved on this device</h3>
          <ul className="small" style={{ paddingLeft: 18, margin: '8px 0 0' }}>
            {history.slice(0, 8).map((h, i) => <li key={i}>{h.line}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}
