// Settings: sound, daily new cards, backups and sync between devices.
import { useEffect, useRef, useState } from 'react';
import { downloadBackup, parseBackup } from '../store/backup';
import { useApp } from '../state';

export function Settings() {
  const { settings, updateSettings, events, importEvents, sync } = useApp();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [newPerDayDraft, setNewPerDayDraft] = useState(String(settings.newPerDay));
  const [weeklyCapDraft, setWeeklyCapDraft] = useState(String(settings.weeklyCap));
  const [conceptCapDraft, setConceptCapDraft] = useState(String(settings.conceptCap));
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { setNewPerDayDraft(String(settings.newPerDay)); }, [settings.newPerDay]);
  useEffect(() => { setWeeklyCapDraft(String(settings.weeklyCap)); }, [settings.weeklyCap]);
  useEffect(() => { setConceptCapDraft(String(settings.conceptCap)); }, [settings.conceptCap]);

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
