import { describe, expect, it } from 'vitest';
import { hasGap, type Card } from '../src/core/types';
import { validateDeck } from '../src/core/validate';

const card = (extra: Record<string, unknown>) => ({ id: 'a', type: 'flip', front: 'f', back: 'b', ...extra }) as Card;

describe('gaps', () => {
  it('holds a card out only for gaps in its study content', () => {
    expect(hasGap(card({ back: 'GAP' }))).toBe(true);
    expect(hasGap(card({ gaps: ['x'] }))).toBe(true);
    expect(hasGap(card({ source_url: 'GAP', drive_url: 'GAP', cite: 'GAP' }))).toBe(false);
  });

  it('counts a card with a Drive source as linked back', () => {
    const { warnings } = validateDeck({ id: 'x', title: 'X', cards: [card({ drive_url: 'https://docs.google.com/d/1' })] });
    expect(warnings.join('\n')).not.toMatch(/no Notion link/);
    expect(warnings.join('\n')).not.toMatch(/no Drive source/);
  });
});
