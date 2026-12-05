import { create } from 'zustand';
import { useStore } from '../../state/store';
import { useAudio } from '../../state/audio';
import { emit } from './controller';
import { panFor, pitchFor } from './cues';
import type { Tone } from './cues';
import { play, setVolume, stopSound } from './engine';
import { speak, stopSpeech } from './speech';
import { scan, schedule } from './scan';
import { analyze, compose, summarize } from './topology';
import type { Mark } from './topology';

const idle = { ping: null as string|null, active: null as string|null, pan: null as number|null };
export const useRadar = create(() => ({ ...idle, summary: '' }));
let timers: number[] = [];
let choice = 0;
let seq = 0;

function clearPing() {
  timers.forEach(window.clearTimeout);
  timers = [];
  useRadar.setState(idle);
}

export function pulse(kind: 'near'|'overview') {
  const { graph, current, addLog } = useStore.getState();
  const a = useAudio.getState();
  if (!graph || !current) return;
  clearPing(); stopSound(); stopSpeech();

  let tones: Tone[], marks: Mark[], summary: string;
  if (kind === 'near') {
    const t = analyze(graph, current);
    ({ tones, marks } = compose(graph, current, t));
    summary = summarize(graph, current, t);
  } else {
    const r = scan(graph, graph.entryNodes, Infinity, 24);
    const s = schedule(graph, r.rings, r.loops);
    tones = s.tones;
    marks = s.marks.map(m => ({ ...m, pan: 0 }));
    summary = `${r.count} of ${Object.keys(graph.nodes).length} nodes, ${r.rings.length} steps, ${r.loops} loops.`;
  }
  useRadar.setState({ summary });
  if (a.muted) { addLog(`Radar ${kind} (muted): ${summary}`); return; }

  setVolume(a.master, a.muted);
  const played = a.mode !== 'speech' && play(tones, 1, 0, a.earcon, a.speed);
  const spoken = a.mode !== 'earcons' && speak(summary, a.voice * a.master, a.speed);
  if (!played && !spoken) { addLog('No sound. Enable audio first.'); return; }

  const seconds = played ? Math.max(...tones.map(t => t.at + t.dur)) / a.speed : 1.5;
  useRadar.setState({ active: current });
  if (played) marks.forEach(m => timers.push(window.setTimeout(
    () => useRadar.setState({ ping: m.id, pan: m.pan }), (m.at / a.speed) * 1000)));
  timers.push(window.setTimeout(clearPing, seconds * 1000));

  const event = { seq: --seq, type: `radar ${kind}`, node: graph.nodes[current].label,
    sound: played ? 'radar' : 'none', pan: 0, pitch: pitchFor(graph.nodes[current].metadata.layer),
    time: new Date().toISOString(), speech: spoken ? summary : undefined };
  a.update({ events: [event, ...a.events].slice(0, 50) });
  addLog(`Radar ${kind}: ${summary}`);
}

export function radarKey(e: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean; repeat?: boolean; preventDefault: () => void }) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const { graph, current, select, addLog } = useStore.getState();
  if (!graph || !current) return;
  const key = e.key.toLowerCase();
  if (![' ', 'r', 's', 'o', 'enter', 'l'].includes(key)) return;
  e.preventDefault();
  if (e.repeat) return;

  const out = graph.outgoing[current];
  const isJump = (x: typeof out[number]) => x.isBackEdge || x.kind === 'call' || x.kind === 'recursion';
  const branches = out.filter(x => !isJump(x));

  if (key === ' ' || key === 'r') pulse('near');
  else if (key === 'o') pulse('overview');
  else if (key === 's') {
    const a = useAudio.getState();
    clearPing(); stopSound();
    if (!a.muted) speak(graph.nodes[current].label, a.voice * a.master, a.speed);
  } else if (key === 'enter') {
    if (!branches.length) { addLog('No branches here'); return; }
    if (e.shiftKey) {
      choice = (choice + 1) % branches.length;
      const edge = branches[choice], node = graph.nodes[edge.to];
      clearPing();
      emit('preview', node.label, ['branch'], panFor(out.indexOf(edge), out.length),
        pitchFor(node.metadata.layer), `${edge.label ?? 'Next'}: ${node.label}`);
    } else select(branches[choice % branches.length].to);
  } else {
    const edge = out.find(isJump);
    if (!edge) addLog('No loop or call here');
    else if (edge.to === current) emit('loop', graph.nodes[current].label, ['loop'], 0,
      pitchFor(graph.nodes[current].metadata.layer), 'Loops to itself');
    else select(edge.to);
  }
}

useStore.subscribe((s, prev) => {
  if (s.current !== prev.current || s.graph !== prev.graph) {
    choice = 0; clearPing(); useRadar.setState({ summary: '' });
  }
});
useAudio.subscribe((a, prev) => {
  if (a.muted && !prev.muted) clearPing();
});
window.addEventListener('keydown', e => { if (e.key === 'Escape') clearPing(); });