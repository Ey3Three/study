// Sync between devices through one private GitHub Gist.
// Each device pulls the gist, merges it with its own log (union by event id) and pushes the result.
import { mergeEvents } from '../core/log';
import type { LogEvent } from '../core/types';
import { parseBackup, toBackup } from './backup';

const API = 'https://api.github.com';
const FILE = 'study-progress.json';
const DESCRIPTION = 'Study app progress (private, synced by the app)';

export class SyncError extends Error {}

async function gh(token: string, path: string, init: RequestInit = {}) {
  const method = (init.method ?? 'GET').toUpperCase();
  const res = await fetch(`${API}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (res.status === 401) throw new SyncError('GitHub rejected the token. Check it and that it has the "gist" scope.');
  if (res.status === 404 && method === 'GET') return null;
  if (!res.ok) throw new SyncError(`GitHub returned ${res.status}. Try again in a minute.`);
  return res.json();
}

/** Finds the progress gist on this account, if one exists. */
async function findGist(token: string): Promise<string | undefined> {
  for (let page = 1; page <= 10; page++) {
    const gists = (await gh(token, `/gists?per_page=100&page=${page}`)) as any[] | null;
    if (!gists?.length) return undefined;
    const hit = gists.find((g) => g.files?.[FILE]);
    if (hit) return hit.id;
  }
  return undefined;
}

async function readGist(token: string, id: string): Promise<LogEvent[] | null> {
  const gist = await gh(token, `/gists/${id}`);
  const file = gist?.files?.[FILE];
  if (!file) return null;
  // Large files come back truncated; fetch the full text from raw_url then.
  let text: string;
  if (file.truncated) {
    if (!file.raw_url) throw new SyncError('GitHub returned a truncated sync file without a raw URL.');
    const rawRes = await fetch(file.raw_url, { cache: 'no-store' });
    if (!rawRes.ok) throw new SyncError(`GitHub returned ${rawRes.status} while reading the sync file. Try again in a minute.`);
    text = await rawRes.text();
  } else {
    text = file.content;
  }
  try {
    return parseBackup(text);
  } catch (e) {
    throw new SyncError(`The sync file in GitHub Gist could not be read: ${(e as Error).message}`);
  }
}

export interface SyncResult {
  gistId: string;
  events: LogEvent[];
  pulled: number;
  pushed: number;
}

export async function syncWithGist(token: string, gistId: string | undefined, local: LogEvent[]): Promise<SyncResult> {
  // Use the saved gist; if there is none (or it was deleted), look for one on the account.
  let id = gistId;
  let remote = id ? await readGist(token, id) : null;
  if (remote === null) {
    id = await findGist(token);
    remote = id ? ((await readGist(token, id)) ?? []) : [];
  }

  const localDeduped = mergeEvents(local);
  const remoteDeduped = mergeEvents(remote);
  const merged = mergeEvents(localDeduped, remoteDeduped);
  const files = { [FILE]: { content: JSON.stringify(toBackup(merged)) } };

  if (id) {
    if (merged.length !== remoteDeduped.length) {
      await gh(token, `/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ description: DESCRIPTION, files }) });
    }
  } else {
    const created = await gh(token, '/gists', {
      method: 'POST',
      body: JSON.stringify({ description: DESCRIPTION, public: false, files }),
    });
    id = created.id as string;
  }

  return {
    gistId: id!,
    events: merged,
    pulled: Math.max(0, merged.length - localDeduped.length),
    pushed: Math.max(0, merged.length - remoteDeduped.length),
  };
}
