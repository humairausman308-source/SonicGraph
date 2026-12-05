import type { Graph } from '../graph/model';
import { CUES, cueFor, panFor, pitchFor } from './cues';
import type { Tone } from './cues';

export function scan(g: Graph, starts: string[], maxHops: number, limit: number) {
  const seen = new Set(starts);
  const rings: string[][] = [];
  let ring = [...starts];
  let total = 0;
  for (let hop = 0; ring.length && hop <= maxHops && total < limit; hop++) {
    ring = ring.slice(0, limit - total);
    rings.push(ring);
    total += ring.length;
    const next: string[] = [];
    ring.forEach(id => g.outgoing[id].forEach(e => {
      if (!seen.has(e.to)) { seen.add(e.to); next.push(e.to); }
    }));
    ring = next;
  }
  const ids = new Set(rings.flat());
  const loops = g.edges.filter(e => e.isBackEdge && ids.has(e.from)).length;
  return { rings, count: ids.size, loops };
}

// Turn rings into one timeline. Left to right = order within a step.
export function schedule(g: Graph, rings: string[][], loops: number) {
  const tones: Tone[] = [];
  const marks: { id: string; at: number }[] = [];
  let time = 0;
  const addCue = (cue: Tone[], pitch: number, pan: number) => {
    cue.forEach(c => tones.push({ ...c, at: time + c.at, ratio: c.ratio * pitch,
      end: c.end && c.end * pitch, pan }));
    time += Math.max(...cue.map(c => c.at + c.dur)) + 0.08;
  };
  rings.forEach(ring => {
    ring.forEach((id, i) => {
      marks.push({ id, at: time });
      addCue(CUES[cueFor(g, id)], pitchFor(g.nodes[id].metadata.layer), panFor(i, ring.length));
    });
    time += 0.18; // gap between steps
  });
  if (loops) addCue(CUES.loop, 330, 0); // one reminder that cycles exist
  return { tones, marks };
}