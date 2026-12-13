import { describe, expect, it } from 'vitest';
import { hasGap, safeUrl, type Card } from '../src/core/types';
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

describe('safeUrl', () => {
  it('allows http and https URLs and trims surrounding whitespace', () => {
    expect(safeUrl('https://notion.so/page')).toBe('https://notion.so/page');
    expect(safeUrl('  http://example.com/a  ')).toBe('http://example.com/a');
    expect(safeUrl('HTTPS://docs.google.com/d/1')).toBe('HTTPS://docs.google.com/d/1');
  });

  it('rejects javascript:, data:, GAP, and empty values', () => {
    expect(safeUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeUrl('JAVASCRIPT:alert(1)')).toBeUndefined();
    expect(safeUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
    expect(safeUrl('GAP')).toBeUndefined();
    expect(safeUrl('   ')).toBeUndefined();
    expect(safeUrl(undefined)).toBeUndefined();
  });
});
