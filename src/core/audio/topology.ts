import type { Graph } from '../graph/model';
import { CUES, SCALE, panFor, pitchFor } from './cues';
import type { Tone } from './cues';

const MAX_LEVELS = 2, MAX_BRANCHES = 6, MAX_SECONDS = 1.9;

export function analyze(g: Graph, start: string) {
  const next = (id: string) => [...new Set(g.outgoing[id].map(e => e.to))];

  // Cycle-safe DFS over everything reachable from this node
  const state: Record<string, number> = {};
  let loops = 0, linear = true;
  const dfs = (id: string) => {
    state[id] = 1;
    if (next(id).length > 1) linear = false;
    next(id).forEach(to => {
      if (state[to] === 1) loops++;
      else if (!state[to]) dfs(to);
    });
    state[id] = 2;
  };
  dfs(start);
  const reachable = Object.keys(state).length;

  // Nodes within the first two levels
  const near = new Set([start]);
  let ring = [start];
  for (let level = 0; level < MAX_LEVELS; level++) {
    ring = ring.flatMap(next).filter(id => !near.has(id) && !!near.add(id));
  }

  // Nesting exists only in code; diagrams have layout layers, not depth
  const height = (id: string): number =>
    Math.max(0, ...g.nodes[id].childIds.map(c => 1 + height(c)));
  const nesting = g.metadata.source === 'code' ? height(start) : 0;

  const branches = next(start).filter(id => id !== start);
  const terminal = next(start).length === 0;
  return {
    branches, loops, nesting, terminal,
    linear: linear && !loops && !terminal,
    steps: reachable,
    endings: branches.filter(id => !next(id).length).length,
    more: !linear && reachable > near.size,
  };
}
export type Topology = ReturnType<typeof analyze>;

const count = (n: number, word: string, plural = `${word}s`) => `${n} ${n === 1 ? word : plural}`;

export function summarize(g: Graph, id: string, t: Topology): string {
  if (t.terminal) return 'Terminal node, no outgoing paths.';
  const parts: string[] = [];
  const decision = ['decision', 'conditional', 'switch'].includes(g.nodes[id].kind);
  if (t.linear) parts.push(`linear flow, ${count(t.steps, 'step')}`);
  else if (t.branches.length) parts.push(g.metadata.source === 'mermaid' || decision
    ? count(t.branches.length, 'branch', 'branches') : count(t.branches.length, 'connection'));
  if (t.nesting >= 3) parts.push(`deep nesting, ${t.nesting} levels`);
  if (t.loops) parts.push(count(t.loops, 'loop'));
  if (!t.linear && t.endings) parts.push(count(t.endings, 'terminal path'));
  if (t.more) parts.push('more beyond two levels');
  const text = parts.join(', ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export interface Mark { id: string; at: number; pan: number }

// One segment after another: shape, depth, loop, ending
export function compose(g: Graph, start: string, t: Topology) {
  const tones: Tone[] = [], marks: Mark[] = [];
  let time = 0;
  const add = (at: number, dur: number, freq: number, pan = 0, wave: OscillatorType = 'triangle') =>
    tones.push({ at, dur, ratio: freq, vol: wave === 'square' ? 0.1 : 0.22, wave, pan });
  const base = pitchFor(g.nodes[start].metadata.layer);

  if (t.linear) {
    let id: string | undefined = start;
    for (let i = 0; id && i < 5; i++) {
      marks.push({ id, at: time, pan: 0 });
      add(time, 0.1, SCALE[i]);
      time += 0.18;
      id = g.outgoing[id][0]?.to;
    }
  } else {
    const shown = t.branches.slice(0, MAX_BRANCHES);
    shown.forEach((id, i) => {
      const pan = panFor(i, shown.length);
      marks.push({ id, at: time, pan });
      add(time, 0.1, pitchFor(g.nodes[id].metadata.layer), pan);
      time += 0.16;
    });
  }
  if (t.nesting >= 3) {
    time += 0.1;
    for (let i = 0; i < Math.min(t.nesting, 5); i++, time += 0.09) add(time, 0.07, SCALE[i], 0, 'sine');
  }
  if (t.loops) { // warble
    time += 0.1;
    for (let i = 0; i < 6; i++, time += 0.06) add(time, 0.05, i % 2 ? 370 : 330, 0, 'square');
  }
  if (t.terminal || t.endings) {
    time += 0.1;
    CUES.terminal.forEach(c => add(time + c.at, c.dur, c.ratio * base, 0, 'sine'));
    time += 0.38;
  }

  const end = Math.max(...tones.map(x => x.at + x.dur));
  const k = Math.min(1, MAX_SECONDS / end);
  return {
    tones: tones.map(x => ({ ...x, at: x.at * k, dur: x.dur * k })),
    marks: marks.map(m => ({ ...m, at: m.at * k })),
    duration: end * k,
  };
}