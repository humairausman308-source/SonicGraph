import { describe, expect, it, vi } from 'vitest';
import { CUES, chain, classify, panFor, pitchFor } from './cues';
import { speak } from './speech';
import { play } from './engine';
import { parseMermaid } from '../parsers/mermaid';

describe('audio logic', () => {
  it('pans left, center, right', () =>
    expect([0, 1, 2].map(i => panFor(i, 3))).toEqual([-0.8, 0, 0.8]));
  it('maps and clamps depth', () =>
    expect([0, 1, 99].map(pitchFor)).toEqual([440, 523, 1047]));
  it('every cue is short and quiet', () =>
    Object.values(CUES).flat().forEach(t => {
      expect(t.at + t.dur).toBeLessThan(0.5);
      expect(t.vol).toBeLessThanOrEqual(0.25);
    }));
  it('chains without overlap', () => {
    const [first, second] = chain('node', 'node');
    expect(second.at).toBeGreaterThan(first.at + first.dur);
  });
  it('detects loops', () =>
    expect(classify(parseMermaid('graph TD\nS-->A\nA-->B\nB-->A'), 'm_B', 'm_A')).toBe('loop'));
  it('is silent before audio is enabled', () =>
    expect(play(CUES.node, 440, 0, 1, 1)).toBe(false));
  it('cancels speech before speaking', () => {
    const synth = { cancel: vi.fn(), speak: vi.fn() };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    speak('a', 1, 1);
    expect(synth.cancel).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});