// Settings: sound, daily new cards, backups and sync between devices.
import { useRef, useState } from 'react';
import { downloadBackup, parseBackup } from '../store/backup';
import { useApp } from '../state';

export function Settings() {
  const { settings, updateSettings, events, importEvents, sync } = useApp();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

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
            value={settings.newPerDay}
            onChange={(e) => updateSettings({ newPerDay: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
          />
        </label>
        <label className="field">
          <span>Weekly review limit (new cards are held back when the coming week would pass it; 0 turns it off)</span>
          <input
            type="number"
            min={0}
            max={2000}
            step={10}
            value={settings.weeklyCap}
            onChange={(e) => updateSettings({ weeklyCap: Math.max(0, Math.min(2000, Number(e.target.value) || 0)) })}
          />
        </label>
        <label className="field">
          <span>Concepts in progress at once (new concepts wait until one is steady; 0 turns it off)</span>
          <input
            type="number"
            min={0}
            max={10}
            value={settings.conceptCap}
            onChange={(e) => updateSettings({ conceptCap: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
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
            <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={() => updateSettings({ gistToken: undefined, gistId: undefined })}>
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
        <p className="muted small num">{events.length} reviews stored on this device.</p>
      </div>

      {message && <p className="notice" role="status">{message}</p>}
    </div>
  );
}
