// Settings: sound, daily new cards, backups and sync between devices.
import { useEffect, useRef, useState } from 'react';
import { downloadBackup, parseBackup } from '../store/backup';
import {
  clearActionsToken,
  loadActionsToken,
  NotionPullError,
  saveActionsToken,
  triggerNotionPull,
} from '../store/notionAction';
import { useApp } from '../state';

export function Settings() {
  const { settings, updateSettings, events, importEvents, sync } = useApp();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [actionsToken, setActionsToken] = useState(() => loadActionsToken());
  const [editingActionsToken, setEditingActionsToken] = useState(false);
  const [actionsTokenDraft, setActionsTokenDraft] = useState('');
  const [pullingNotion, setPullingNotion] = useState(false);
  const [pullStatus, setPullStatus] = useState('');
  const pullAbortRef = useRef<AbortController | null>(null);
  const [newPerDayDraft, setNewPerDayDraft] = useState(String(settings.newPerDay));
  const [weeklyCapDraft, setWeeklyCapDraft] = useState(String(settings.weeklyCap));
  const [conceptCapDraft, setConceptCapDraft] = useState(String(settings.conceptCap));
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { setNewPerDayDraft(String(settings.newPerDay)); }, [settings.newPerDay]);
  useEffect(() => { setWeeklyCapDraft(String(settings.weeklyCap)); }, [settings.weeklyCap]);
  useEffect(() => { setConceptCapDraft(String(settings.conceptCap)); }, [settings.conceptCap]);
  useEffect(() => () => { pullAbortRef.current?.abort(); }, []);

  function commitInt(raw: string, min: number, max: number, current: number, setDraft: (s: string) => void, apply: (n: number) => void) {
    const parsed = Number(raw);
    const next = raw.trim() !== '' && Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.round(parsed))) : current;
    setDraft(String(next));
    if (next !== current) apply(next);
  }

  async function onImport(file: File) {
    try {
      const added = await importEvents(parseBackup(await file.text()));
      setMessage(added ? `Merged ${added} reviews from the backup.` : 'Nothing new in that backup; you already have all of it.');
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function onSync() {
    setBusy(true);
    setMessage('Syncing…');
    try {
      const r = await sync();
      setMessage(`Synced. ${r.pulled} reviews came in from other devices, ${r.pushed} went up.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onPullFromNotion() {
    if (!actionsToken) {
      setEditingActionsToken(true);
      return;
    }
    pullAbortRef.current?.abort();
    const ac = new AbortController();
    pullAbortRef.current = ac;
    setPullingNotion(true);
    setPullStatus('Pulling from Notion…');
    try {
      const ok = await triggerNotionPull(actionsToken, {
        signal: ac.signal,
        onStatus: (msg) => setPullStatus(msg),
      });
      setPullStatus(
        ok
          ? 'Notion pull finished — reload in ~1 min once Pages rebuilds'
          : 'Notion pull did not succeed — check GitHub Actions for details.',
      );
    } catch (e) {
      if ((e as Error).name === 'AbortError' || ac.signal.aborted) return;
      if (e instanceof NotionPullError && (e.status === 401 || e.status === 403 || e.status === 404)) {
        setPullStatus(e.message);
        setEditingActionsToken(true);
      } else {
        setPullStatus((e as Error).message);
      }
    } finally {
      if (pullAbortRef.current === ac) {
        pullAbortRef.current = null;
        setPullingNotion(false);
      }
    }
  }

  function onSaveActionsToken() {
    const clean = actionsTokenDraft.trim();
    if (!clean) return;
    saveActionsToken(clean);
    setActionsToken(clean);
    setActionsTokenDraft('');
    setEditingActionsToken(false);
    setPullStatus('Actions token saved.');
  }

  function onClearActionsToken() {
    clearActionsToken();
    setActionsToken('');
    setActionsTokenDraft('');
    setEditingActionsToken(false);
    setPullStatus('');
  }

  return (
    <div className="screen">
      <h1>Settings</h1>

      <h2>Study</h2>
      <div className="panel">
        <label className="toggle">
          <span>Sound for a right answer</span>
          <input type="checkbox" checked={settings.sound} onChange={(e) => updateSettings({ sound: e.target.checked })} />
        </label>
        <label className="field">
          <span>New cards per day</span>
          <input
            type="number"
            min={0}
            max={100}
            value={newPerDayDraft}
            onChange={(e) => setNewPerDayDraft(e.target.value)}
            onBlur={() => commitInt(newPerDayDraft, 0, 100, settings.newPerDay, setNewPerDayDraft, (n) => updateSettings({ newPerDay: n }))}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
        </label>
        <label className="field">
          <span>Weekly review limit (new cards are held back when the coming week would pass it; 0 turns it off)</span>
          <input
            type="number"
            min={0}
            max={2000}
            step={10}
            value={weeklyCapDraft}
            onChange={(e) => setWeeklyCapDraft(e.target.value)}
            onBlur={() => commitInt(weeklyCapDraft, 0, 2000, settings.weeklyCap, setWeeklyCapDraft, (n) => updateSettings({ weeklyCap: n }))}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
        </label>
        <label className="field">
          <span>Concepts in progress at once (new concepts wait until one is steady; 0 turns it off)</span>
          <input
            type="number"
            min={0}
            max={10}
            value={conceptCapDraft}
            onChange={(e) => setConceptCapDraft(e.target.value)}
            onBlur={() => commitInt(conceptCapDraft, 0, 10, settings.conceptCap, setConceptCapDraft, (n) => updateSettings({ conceptCap: n }))}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
        </label>
        <label className="toggle">
          <span>Answer before you reveal <span className="muted small" style={{ display: 'block' }}>On flip cards, type a few words or say it out loud first</span></span>
          <input
            type="checkbox"
            checked={settings.commitBeforeReveal}
            onChange={(e) => updateSettings({ commitBeforeReveal: e.target.checked })}
          />
        </label>
        <p className="muted small" style={{ margin: 0 }}>Animations follow your device's reduce motion setting.</p>
      </div>

      <h2>Sync between devices</h2>
      <div className="panel">
        <p className="small" style={{ marginTop: 0 }}>
          Sync keeps your laptop and phone in step through one private GitHub Gist. On each device, paste a GitHub
          token (classic) that has only the <b>gist</b> scope. The token stays on this device and is never put in a backup.
        </p>
        {settings.gistToken ? (
          <>
            <button className="btn primary block" disabled={busy} onClick={onSync}>Sync now</button>
            <p className="muted small">
              {settings.lastSync ? `Last synced ${new Date(settings.lastSync).toLocaleString()}.` : 'Not synced yet.'}
            </p>
            <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={() => updateSettings({ gistToken: undefined, gistId: undefined, lastSync: undefined })}>
              Remove token from this device
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>GitHub token</span>
              <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value.trim())} placeholder="ghp_…" />
            </label>
            <button className="btn primary block" disabled={!token} onClick={() => { updateSettings({ gistToken: token }); setToken(''); }}>
              Save token
            </button>
            <p className="muted small">
              Create one at github.com → Settings → Developer settings → Personal access tokens → Tokens (classic). Tick only “gist”.
            </p>
          </>
        )}
      </div>

      <h2>Pull decks from Notion now</h2>
      <div className="panel">
        <p className="small" style={{ marginTop: 0 }}>
          Trigger the GitHub Action that pulls fresh study cards and speech notes from Notion without waiting for the daily schedule.
        </p>
        {editingActionsToken ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveActionsToken();
            }}
          >
            <label className="field">
              <span>GitHub Actions token</span>
              <input
                type="password"
                autoComplete="off"
                value={actionsTokenDraft}
                onChange={(e) => setActionsTokenDraft(e.target.value)}
                placeholder="github_pat_…"
              />
            </label>
            <div className="row">
              <button type="submit" className="btn primary small" disabled={!actionsTokenDraft.trim()}>
                Save
              </button>
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  setActionsTokenDraft('');
                  setEditingActionsToken(false);
                }}
              >
                Cancel
              </button>
            </div>
            <p className="muted small" style={{ marginBottom: 0 }}>
              Create a{' '}
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noreferrer"
              >
                fine-grained GitHub token
              </a>{' '}
              with <b>Actions: Read and write</b> for <b>Ey3Three/study</b> (or select all 4 repos so one token works everywhere).
            </p>
          </form>
        ) : (
          <>
            <button
              className="btn primary block"
              disabled={pullingNotion}
              onClick={onPullFromNotion}
            >
              {pullingNotion ? 'Pulling from Notion…' : 'Pull decks from Notion now'}
            </button>
            {actionsToken ? (
              <div className="row" style={{ marginTop: 6 }}>
                <button
                  className="btn quiet small"
                  style={{ paddingLeft: 0 }}
                  disabled={pullingNotion}
                  onClick={() => {
                    setActionsTokenDraft('');
                    setEditingActionsToken(true);
                  }}
                >
                  Change token
                </button>
                <button
                  className="btn quiet small"
                  style={{ paddingLeft: 0 }}
                  disabled={pullingNotion}
                  onClick={onClearActionsToken}
                >
                  Clear token
                </button>
              </div>
            ) : (
              <p className="muted small" style={{ marginBottom: 0 }}>
                Requires a GitHub token with <b>Actions: Read and write</b> for <b>Ey3Three/study</b> (shared across Focus, Study, Macros, and Tracker).
              </p>
            )}
          </>
        )}
        {pullStatus && <p className="notice" role="status">{pullStatus}</p>}
      </div>

      <h2>Backup</h2>
      <div className="panel">
        <p className="small" style={{ marginTop: 0 }}>
          Your progress lives in this browser. Export a backup file now and then. Importing merges a backup into what
          is here; nothing is overwritten or lost.
        </p>
        <div className="row">
          <button className="btn" onClick={() => downloadBackup(events)}>Export backup</button>
          <button className="btn" onClick={() => fileInput.current?.click()}>Import backup</button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }}
        />
        <p className="muted small num">{events.length} log {events.length === 1 ? 'event' : 'events'} stored on this device.</p>
      </div>

      {message && <p className="notice" role="status">{message}</p>}
    </div>
  );
}
