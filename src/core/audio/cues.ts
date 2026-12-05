import type { Graph } from '../graph/model';

export const SCALE = [440, 523, 659, 784, 880, 1047]; // edit to change depth pitches
export const pitchFor = (depth: number) => SCALE[Math.max(0, Math.min(depth, SCALE.length - 1))];
export const panFor = (index: number, count: number) => count <= 1 ? 0 : -0.8 + (1.6 * index) / (count - 1);

// at/dur in seconds; ratio multiplies the base pitch; end = slide target; pan = offset
export interface Tone { at: number; dur: number; ratio: number; vol: number; wave: OscillatorType; end?: number; pan?: number }
const t = (at: number, dur: number, ratio: number, wave: OscillatorType = 'sine', vol = 0.25, extra: Partial<Tone> = {}): Tone =>
  ({ at, dur, ratio, wave, vol, ...extra });

export const CUES = {
  node: [t(0, 0.12, 1, 'triangle')],
  decision: [t(0, 0.1, 1, 'triangle', 0.22, { pan: -0.2 }), t(0.11, 0.1, 1.5, 'triangle', 0.22, { pan: 0.2 })],
  loop: [0, 0.09, 0.18].map(at => t(at, 0.05, 1, 'square', 0.1)),
  terminal: [t(0, 0.09, 1), t(0.1, 0.09, 0.84), t(0.2, 0.18, 0.67)],
  error: [t(0, 0.25, 220, 'sawtooth', 0.14), t(0, 0.25, 233, 'sawtooth', 0.14)], // ratios are Hz here
  parent: [t(0, 0.14, 1.5, 'sine', 0.2, { end: 1 })],
  child: [t(0, 0.14, 0.67, 'sine', 0.2, { end: 1 })],
  branch: [t(0, 0.06, 2, 'sine', 0.18)],
} satisfies Record<string, Tone[]>;
export type CueName = keyof typeof CUES;
export type Move = 'child'|'parent'|'sibling'|'branch'|'loop'|'jump';

export function cueFor(g: Graph, id: string): CueName {
  const n = g.nodes[id];
  if (n.kind === 'conditional' || n.kind === 'decision' || n.kind === 'switch') return 'decision';
  if (n.kind === 'loop') return 'loop';
  return n.metadata.terminal ? 'terminal' : 'node';
}

export function classify(g: Graph, from: string, to: string): Move {
  const a = g.nodes[from], b = g.nodes[to];
  const edge = g.edges.find(e => e.from === from && e.to === to);
  if (edge?.isBackEdge) return 'loop';
  if (b.parentId === from) return 'child';
  if (a.parentId === to) return 'parent';
  if (a.parentId === b.parentId) return 'sibling';
  return edge ? 'branch' : 'jump';
}

// Join cues one after another
export function chain(...names: CueName[]): Tone[] {
  let offset = 0;
  return names.flatMap(name => {
    const tones = CUES[name].map(x => ({ ...x, at: x.at + offset }));
    offset = Math.max(...tones.map(x => x.at + x.dur)) + 0.04;
    return tones;
  });
}