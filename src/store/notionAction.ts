// Trigger and monitor the Ey3Three/study Notion deck pull GitHub Action on demand.
const API = 'https://api.github.com';
const REPO = 'Ey3Three/study';
const WORKFLOW = 'notion-pull.yml';
const WORKFLOW_URL = `${API}/repos/${REPO}/actions/workflows/${WORKFLOW}`;

const STUDY_TOKEN_KEY = 'study.actions.v1';
const SHARED_TOKEN_KEY = 'ey3three.actions.v1';
const FOCUS_TOKEN_KEY = 'focus.actions.v1';

const SCOPE_ERROR_MESSAGE = 'Token needs Actions: Read and write permission for Ey3Three/study.';
const DEFAULT_POLL_MS = 3000;
const MAX_WAIT_MS = 150_000;

export class NotionPullError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'NotionPullError';
    this.status = status;
  }
}

export interface TriggerNotionPullOptions {
  onStatus?: (msg: string) => void;
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  pollMs?: number;
}

interface WorkflowRun {
  id: number;
  status: string;
  conclusion: string | null;
}

interface WorkflowRunsResponse {
  workflow_runs?: WorkflowRun[];
}

export function loadActionsToken(): string {
  try {
    for (const key of [STUDY_TOKEN_KEY, SHARED_TOKEN_KEY, FOCUS_TOKEN_KEY]) {
      const value = localStorage.getItem(key)?.trim();
      if (value) return value;
    }
  } catch {
    // Ignore storage access failures in restricted environments.
  }
  return '';
}

export function saveActionsToken(token: string): void {
  const clean = token.trim();
  if (!clean) return;
  try {
    localStorage.setItem(STUDY_TOKEN_KEY, clean);
    localStorage.setItem(SHARED_TOKEN_KEY, clean);
  } catch {
    // Ignore storage access failures in restricted environments.
  }
}

export function clearActionsToken(): void {
  try {
    localStorage.removeItem(STUDY_TOKEN_KEY);
  } catch {
    // Ignore storage access failures in restricted environments.
  }
}

function createAbortError(): Error {
  const err = new Error('Notion pull cancelled.');
  err.name = 'AbortError';
  return err;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(createAbortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function ghHeaders(token: string, hasBody = false): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
  };
}

function throwIfScopeError(status: number): void {
  if (status === 401 || status === 403 || status === 404) {
    throw new NotionPullError(SCOPE_ERROR_MESSAGE, status);
  }
}

async function listDispatchRuns(
  token: string,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<WorkflowRun[]> {
  const res = await fetcher(`${WORKFLOW_URL}/runs?event=workflow_dispatch&per_page=5`, {
    method: 'GET',
    cache: 'no-store',
    headers: ghHeaders(token),
    signal,
  });
  throwIfScopeError(res.status);
  if (!res.ok) {
    throw new NotionPullError(`GitHub returned ${res.status} while checking workflow runs.`, res.status);
  }
  const data = (await res.json()) as WorkflowRunsResponse;
  return Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
}

/**
 * Dispatches Ey3Three/study's notion-pull.yml workflow on `main` and polls until
 * the newly spawned run completes. Returns true when conclusion === 'success'.
 */
export async function triggerNotionPull(
  token: string,
  opts?: TriggerNotionPullOptions,
): Promise<boolean> {
  const signal = opts?.signal;
  if (signal?.aborted) throw createAbortError();

  const cleanToken = token.trim();
  if (!cleanToken) throw new NotionPullError(SCOPE_ERROR_MESSAGE, 401);

  const fetcher = opts?.fetcher ?? fetch;
  const pollMs = opts?.pollMs ?? DEFAULT_POLL_MS;
  const onStatus = opts?.onStatus;

  // Record the highest existing workflow_dispatch run ID before dispatching (immune to clock skew).
  const beforeRuns = await listDispatchRuns(cleanToken, fetcher, signal);
  const prevId = beforeRuns.reduce((max, run) => Math.max(max, Number(run.id) || 0), 0);

  if (signal?.aborted) throw createAbortError();
  onStatus?.('Pulling from Notion…');

  const dispatchRes = await fetcher(`${WORKFLOW_URL}/dispatches`, {
    method: 'POST',
    cache: 'no-store',
    headers: ghHeaders(cleanToken, true),
    body: JSON.stringify({ ref: 'main' }),
    signal,
  });
  throwIfScopeError(dispatchRes.status);
  if (!dispatchRes.ok) {
    throw new NotionPullError(`GitHub returned ${dispatchRes.status} when starting the Notion pull.`, dispatchRes.status);
  }

  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    await sleep(pollMs, signal);

    let runs: WorkflowRun[];
    try {
      runs = await listDispatchRuns(cleanToken, fetcher, signal);
    } catch (e) {
      if (e instanceof NotionPullError && (e.status === 401 || e.status === 403 || e.status === 404)) {
        throw e;
      }
      if ((e as Error).name === 'AbortError' || signal?.aborted) throw e;
      // Tolerate transient poll errors until the deadline.
      continue;
    }

    const match = runs
      .filter((r) => Number(r.id) > prevId)
      .sort((a, b) => Number(b.id) - Number(a.id))[0];

    if (!match) continue;

    if (match.status === 'completed') {
      return match.conclusion === 'success';
    }

    onStatus?.(match.status === 'queued' ? 'Queued on GitHub…' : 'Pulling from Notion…');
  }

  throw new NotionPullError('Timed out waiting for the Notion pull workflow to finish. Check GitHub Actions.');
}
