import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseBackup, toBackup } from '../src/store/backup';
import { syncWithGist } from '../src/store/gistSync';
import { day, ev } from './helpers';

const a = ev(day(2026, 11, 1), 3, { id: 'a' });
const b = ev(day(2026, 11, 2), 3, { id: 'b' });
const c = ev(day(2026, 11, 3), 1, { id: 'c' });

describe('backup files', () => {
  it('round-trips through export and import', () => {
    expect(parseBackup(JSON.stringify(toBackup([b, a])))).toEqual([a, b]);
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow(/valid JSON/);
    expect(() => parseBackup('{"events":[]}')).toThrow(/backup/);
  });
});

describe('syncWithGist', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A fake GitHub holding one gist. Records what the app writes. */
  function fakeGitHub(remote: typeof a[] | null) {
    const writes: any[] = [];
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      if (method !== 'GET') {
        writes.push({ url, method, body: JSON.parse(init.body as string) });
        return json({ id: 'g1' });
      }
      if (url.includes('/gists?')) return json(remote ? [{ id: 'g1', files: { 'study-progress.json': {} } }] : []);
      if (url.endsWith('/gists/g1') && remote)
        return json({ files: { 'study-progress.json': { content: JSON.stringify(toBackup(remote)) } } });
      return json({}, 404);
    }));
    return writes;
  }

  it('merges this device with the gist and pushes the union', async () => {
    const writes = fakeGitHub([a, c]);
    const r = await syncWithGist('t', undefined, [a, b]);
    expect(r.events.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(r).toMatchObject({ gistId: 'g1', pulled: 1, pushed: 1 });
    expect(writes[0].method).toBe('PATCH');
    expect(JSON.parse(writes[0].body.files['study-progress.json'].content).events).toHaveLength(3);
  });

  it('creates a private gist on first sync', async () => {
    const writes = fakeGitHub(null);
    const r = await syncWithGist('t', undefined, [a]);
    expect(r.gistId).toBe('g1');
    expect(writes[0]).toMatchObject({ method: 'POST', body: { public: false } });
  });

  it('explains a rejected token', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    await expect(syncWithGist('bad', 'g1', [a])).rejects.toThrow(/token/);
  });
});
