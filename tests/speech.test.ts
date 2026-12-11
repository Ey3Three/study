import { describe, expect, it } from 'vitest';
import speech from '../speech/speech.json';
import { cleanCues, quotedItalics } from '../src/core/speech';

describe('Speech prompts', () => {
  it('keeps whole cues and drops templates, notes and repeats', () => {
    expect(cleanCues([
      '"Press your foot down, lift your hip point, engage the back of your hip."',
      'Waking up a little more [insert region].',
      'Our brain has a habit of… (insert pain point here).',
      'Feel the tone.',
      'feel the tone',
      'Short',
    ])).toEqual(['Press your foot down, lift your hip point, engage the back of your hip.', 'Feel the tone.']);
  });

  it('reads only the quoted italic stretches of a Notion block', () => {
    const rich = [
      { plain_text: 'Cue: ', annotations: { italic: false } },
      { plain_text: '"Squeeze in."', annotations: { italic: true } },
      { plain_text: ' then "not this"', annotations: { italic: false } },
    ];
    expect(quotedItalics(rich)).toEqual(['Squeeze in.']);
  });

  it('ships a snapshot the Speech tab can run on', () => {
    expect(speech.cues.length).toBeGreaterThan(20);
    expect(speech.poses.length).toBeGreaterThan(5);
    expect(speech.sprint.focus).toMatch(/three/i);
  });
});
