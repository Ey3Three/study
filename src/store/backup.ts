// Backup files: export your progress to JSON and merge it back in.
import { mergeEvents, sanitizeEvents } from '../core/log';
import type { ReviewEvent } from '../core/types';

export interface BackupFile {
  app: 'study';
  version: 1;
  exportedAt: string;
  events: ReviewEvent[];
}

export function toBackup(events: ReviewEvent[], now = new Date()): BackupFile {
  return { app: 'study', version: 1, exportedAt: now.toISOString(), events: mergeEvents(events) };
}

/** Reads a backup file's text. Throws a readable message if it isn't one. */
export function parseBackup(text: string): ReviewEvent[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const file = data as Partial<BackupFile>;
  if (file?.app !== 'study' || !Array.isArray(file.events)) {
    throw new Error("That file isn't a study progress backup.");
  }
  return sanitizeEvents(file.events);
}

export function downloadBackup(events: ReviewEvent[]) {
  const blob = new Blob([JSON.stringify(toBackup(events), null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `study-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
