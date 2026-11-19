// Validates every deck in /decks. Run with: npm run check-decks
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateDeck } from '../src/core/validate.ts';

const dir = join(import.meta.dirname, '..', 'decks');
let failed = false;
const ids = new Set<string>();

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  let deck: any;
  try {
    deck = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  } catch (e) {
    console.error(`✗ ${file}: not valid JSON (${(e as Error).message})`);
    failed = true;
    continue;
  }
  const { errors, warnings } = validateDeck(deck, file);
  if (deck?.id && ids.has(deck.id)) errors.push(`${file}: deck id "${deck.id}" is used by another deck`);
  ids.add(deck?.id);
  for (const w of warnings) console.warn(`  ! ${w}`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  console.log(`${errors.length ? '✗' : '✓'} ${file}: ${deck?.cards?.length ?? 0} cards`);
  if (errors.length) failed = true;
}

process.exit(failed ? 1 : 0);
