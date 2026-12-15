import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearActionsToken,
  loadActionsToken,
  NotionPullError,
  saveActionsToken,
  triggerNotionPull,
} from '../src/store/notionAction';

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
}

describe('actions token storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads study.actions.v1 -> ey3three.actions.v1 -> focus.actions.v1 in priority order', () => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('localStorage', storage);

    expect(loadActionsToken()).toBe('');

    storage.setItem('focus.actions.v1', '  tok_focus  ');
    expect(loadActionsToken()).toBe('tok_focus');

    storage.setItem('ey3three.actions.v1', 'tok_shared');
    expect(loadActionsToken()).toBe('tok_shared');

    storage.setItem('study.actions.v1', 'tok_study');
    expect(loadActionsToken()).toBe('tok_study');
  });

  it('saveActionsToken writes trimmed token to both study and shared keys, and clearActionsToken clears only study', () => {
    const storage = makeMemoryStorage();
    vi.stubGlobal('localStorage', storage);

    saveActionsToken('  github_pat_abc  ');
    expect(storage.getItem('study.actions.v1')).toBe('github_pat_abc');
    expect(storage.getItem('ey3three.actions.v1')).toBe('github_pat_abc');

    clearActionsToken();
    expect(storage.getItem('study.actions.v1')).toBeNull();
    expect(storage.getItem('ey3three.actions.v1')).toBe('github_pat_abc');
  });
});

describe('triggerNotionPull', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it('records prev run ID before dispatch and waits for a newer run to complete', async () => {
    const calls: Array<{ url: string; method: string; cache?: RequestCache; body?: string }> = [];
    const statuses: string[] = [];
    let getCount = 0;

    const fetcher = vi.fn<typeof fetch>(async (input, init = {}) => {
      const url = String(input);
      const method = (init.method ?? 'GET').toUpperCase();
      calls.push({ url, method, cache: init.cache, body: typeof init.body === 'string' ? init.body : undefined });

      if (method === 'POST') {
        expect(url).toBe('https://api.github.com/repos/Ey3Three/study/actions/workflows/notion-pull.yml/dispatches');
        expect(JSON.parse(init.body as string)).toEqual({ ref: 'main' });
        return new Response(null, { status: 204 });
      }

      getCount += 1;
      if (getCount === 1) {
        // Pre-dispatch snapshot: latest existing run is 100.
        return json({ workflow_runs: [{ id: 100, status: 'completed', conclusion: 'success' }] });
      }
      if (getCount === 2) {
        // First poll still only sees old run 100 (must ignore id <= prevId).
        return json({ workflow_runs: [{ id: 100, status: 'completed', conclusion: 'success' }] });
      }
      if (getCount === 3) {
        // Second poll sees new run 101 in progress.
        return json({
          workflow_runs: [
            { id: 101, status: 'in_progress', conclusion: null },
            { id: 100, status: 'completed', conclusion: 'success' },
          ],
        });
      }
      // Third poll sees new run 101 completed successfully.
      return json({
        workflow_runs: [
          { id: 101, status: 'completed', conclusion: 'success' },
          { id: 100, status: 'completed', conclusion: 'success' },
        ],
      });
    });

    const ok = await triggerNotionPull('github_pat_test', {
      fetcher,
      pollMs: 1,
      onStatus: (msg) => statuses.push(msg),
    });

    expect(ok).toBe(true);
    expect(calls.map((c) => c.method)).toEqual(['GET', 'POST', 'GET', 'GET', 'GET']);
    expect(calls.every((c) => c.cache === 'no-store')).toBe(true);
    expect(statuses.length).toBeGreaterThanOrEqual(1);
  });

  it('returns false when the new workflow run finishes with non-success conclusion', async () => {
    let getCount = 0;
    const fetcher = vi.fn<typeof fetch>(async (_input, init = {}) => {
      if ((init.method ?? 'GET').toUpperCase() === 'POST') return new Response(null, { status: 204 });
      getCount += 1;
      if (getCount === 1) return json({ workflow_runs: [{ id: 50, status: 'completed', conclusion: 'success' }] });
      return json({ workflow_runs: [{ id: 51, status: 'completed', conclusion: 'failure' }] });
    });

    const ok = await triggerNotionPull('github_pat_test', { fetcher, pollMs: 1 });
    expect(ok).toBe(false);
  });

  it.each([401, 403, 404])('throws NotionPullError with scope message when dispatch returns %i', async (status) => {
    const fetcher = vi.fn<typeof fetch>(async (_input, init = {}) => {
      if ((init.method ?? 'GET').toUpperCase() === 'POST') return json({ message: 'denied' }, status);
      return json({ workflow_runs: [{ id: 10, status: 'completed', conclusion: 'success' }] });
    });

    await expect(triggerNotionPull('bad_token', { fetcher, pollMs: 1 })).rejects.toThrow(NotionPullError);
    await expect(triggerNotionPull('bad_token', { fetcher, pollMs: 1 })).rejects.toThrow(
      'Token needs Actions: Read and write permission for Ey3Three/study.',
    );
  });

  it('rejects with AbortError when signal is already aborted', async () => {
    const ac = new AbortController();
    ac.abort();
    const fetcher = vi.fn<typeof fetch>();

    await expect(triggerNotionPull('github_pat_test', { fetcher, signal: ac.signal, pollMs: 1 })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('cancels polling promptly when AbortSignal aborts mid-poll', async () => {
    const ac = new AbortController();
    let getCount = 0;

    const fetcher = vi.fn<typeof fetch>(async (_input, init = {}) => {
      if ((init.method ?? 'GET').toUpperCase() === 'POST') {
        setTimeout(() => ac.abort(), 10);
        return new Response(null, { status: 204 });
      }
      getCount += 1;
      return json({ workflow_runs: [{ id: 10, status: 'completed', conclusion: 'success' }] });
    });

    await expect(
      triggerNotionPull('github_pat_test', { fetcher, signal: ac.signal, pollMs: 5000 }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(getCount).toBe(1);
  });
});
