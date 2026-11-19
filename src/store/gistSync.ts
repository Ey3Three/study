// Sync between devices through one private GitHub Gist.
// Each device pulls the gist, merges it with its own log (union by event id) and pushes the result.
import { mergeEvents } from '../core/log';
import type { ReviewEvent } from '../core/types';
import { parseBackup, toBackup } from './backup';

const API = 'https://api.github.com';
const FILE = 'study-progress.json';
const DESCRIPTION = 'Study app progress (private, synced by the app)';

export class SyncError extends Error {}

async function gh(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (res.status === 401) throw new SyncError('GitHub rejected the token. Check it and that it has the "gist" scope.');
  if (res.status === 404) return null;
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

async function readGist(token: string, id: string): Promise<ReviewEvent[] | null> {
  const gist = await gh(token, `/gists/${id}`);
  const file = gist?.files?.[FILE];
  if (!file) return null;
  // Large files come back truncated; fetch the full text from raw_url then.
  const text = file.truncated ? await (await fetch(file.raw_url)).text() : file.content;
  return parseBackup(text);
}

export interface SyncResult {
  gistId: string;
  events: ReviewEvent[];
  pulled: number;
  pushed: number;
}

export async function syncWithGist(token: string, gistId: string | undefined, local: ReviewEvent[]): Promise<SyncResult> {
  // Use the saved gist; if there is none (or it was deleted), look for one on the account.
  let id = gistId;
  let remote = id ? await readGist(token, id) : null;
  if (remote === null) {
    id = await findGist(token);
    remote = id ? ((await readGist(token, id)) ?? []) : [];
  }

  const merged = mergeEvents(local, remote);
  const files = { [FILE]: { content: JSON.stringify(toBackup(merged)) } };

  if (id) {
    await gh(token, `/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ description: DESCRIPTION, files }) });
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
    pulled: merged.length - local.length,
    pushed: merged.length - remote.length,
  };
}
