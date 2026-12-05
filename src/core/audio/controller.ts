import { useStore } from '../../state/store';
import { useAudio } from '../../state/audio';
import { chain, classify, cueFor, panFor, pitchFor } from './cues';
import type { CueName, Move } from './cues';
import { play, setVolume, stopSound } from './engine';
import { speak, stopSpeech } from './speech';
import type { Graph } from '../graph/model';

let seq = 0;

export function emit(type: string, node: string, cues: CueName[], pan: number, pitch: number, speech?: string) {
  const a = useAudio.getState();
  setVolume(a.master, a.muted);
  stopSound();
  stopSpeech();
  if (a.muted) return;
  const base = cues[0] === 'error' ? 1 : pitch;
  const played = a.mode !== 'speech' && play(chain(...cues), base, pan, a.earcon, a.speed);
  const spoken = a.mode !== 'earcons' && !!speech && speak(speech, a.voice * a.master, a.speed);
  if (!played && !spoken) return;
  const event = { seq: ++seq, type, node, sound: played ? cues.join('+') : 'none', pan, pitch,
    time: new Date().toISOString(), speech: spoken ? speech : undefined };
  a.update({ events: [event, ...a.events].slice(0, 50) });
  useStore.getState().addLog(`${type}: ${node} [${event.sound}, pan ${pan.toFixed(1)}, ${pitch} Hz]${spoken ? ` "${speech}"` : ''}`);
}

function announce(g: Graph, id: string, move: Move, from?: string) {
  const n = g.nodes[id];
  const out = from ? g.edges.filter(e => e.from === from) : [];
  const index = out.findIndex(e => e.to === id);
  const pan = (move === 'branch' || move === 'loop') && index >= 0
    ? panFor(index, out.length) : panFor(n.siblingIndex, n.siblingCount);
  const pitch = pitchFor(n.metadata.layer); // nesting depth for code, layout layer for diagrams

  const cues: CueName[] = [cueFor(g, id)];
  if (move === 'child' || move === 'parent' || move === 'branch') cues.unshift(move);
  if (move === 'loop') cues.unshift('loop');

  let text = n.label;
  if (n.kind === 'conditional' || n.kind === 'decision') text = `Decision: ${n.label.replace(/^if /, '')}`;
  if (move === 'parent') text = `Returning to ${n.label}`;
  if (move === 'loop') text = `Loop detected. ${text}`;
  if (n.metadata.branchCount > 1) text += `. ${n.metadata.branchCount} branches`;

  emit(move, n.label, cues, pan, pitch, text);
}

useStore.subscribe((s, prev) => {
  if (s.error && !prev.error) emit('error', 'parser', ['error'], 0, 220, 'Parse error');
  else if (!s.graph && prev.graph) { stopSound(); stopSpeech(); }
  else if (s.graph && s.current) {
    if (s.graph !== prev.graph) announce(s.graph, s.current, 'jump');
    else if (prev.current && s.current !== prev.current)
      announce(s.graph, s.current, classify(s.graph, prev.current, s.current), prev.current);
  }
});

useAudio.subscribe(a => {
  setVolume(a.master, a.muted);
  if (a.muted) { stopSound(); stopSpeech(); }
});

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') { stopSound(); stopSpeech(); }
});