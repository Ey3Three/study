// Calendar helpers. Days run from local midnight to local midnight on the device.

/** "2026-11-19" for the local calendar day containing `ts`. */
export function dayKey(ts: number | Date): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local midnight at the start of a day key. */
export function dayStart(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = dayStart(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** The Monday that starts the ISO week containing this day, as a day key. */
export function weekKey(key: string): string {
  const d = dayStart(key);
  const offset = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(key, -offset);
}
