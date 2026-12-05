import { useStore } from '../../state/store';
import { useAudio } from '../../state/audio';
import { CUES, cueFor, panFor, pitchFor } from './cues';
import { enableAudio, play, setVolume, stopSound } from './engine';
import { stopSpeech } from './speech';
import type { Graph } from '../graph/model';

let run = 0;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

const say = (text: string) => new Promise<void>(done => {
  if (!('speechSynthesis' in window)) return done();
  const a = useAudio.getState();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.9 * a.speed;
  u.volume = a.voice * a.master;
  u.onend = u.onerror = () => done();
  speechSynthesis.speak(u);
});

// Parent first, then each of its children in turn
function order(g: Graph) {
  const ids: string[] = [];
  const visit = (id: string) => { ids.push(id); g.nodes[id].childIds.forEach(visit); };
  g.rootIds.forEach(visit);
  return ids;
}

function describe(g: Graph, id: string, previous?: string) {
  const n = g.nodes[id];
  const label = n.label.replace(/!(?!=)/g, 'not ');
  const branch = g.edges.find(e => e.from === n.parentId && e.to === id)?.label;
  const when = branch ? `${branch} branch, ` : '';

  let text: string;
  if (!n.parentId) text = `Start, ${label}`;
  else if (n.parentId === previous) text = `Child, ${when}${label}`;
  else if (n.siblingIndex > 0) text = `Sibling, under ${g.nodes[n.parentId].label}, ${when}${label}`;
  else text = `Child of ${g.nodes[n.parentId].label}, ${when}${label}`;

  // Connections that the parent-child walk would otherwise miss
  g.outgoing[id].filter(e => g.nodes[e.to].parentId !== id).forEach(e => {
    const verb = e.kind === 'recursion' ? 'Calls itself through'
      : e.kind === 'call' ? 'Calls'
      : e.isBackEdge ? 'Loops back to' : 'Also goes to';
    text += `. ${verb} ${g.nodes[e.to].label}`;
  });
  return text;
}

export function stopTour() {
  run++;
  stopSound();
  stopSpeech();
}

export async function startTour() {
  stopTour();
  const me = run;
  await enableAudio();
  const { graph, select, addLog } = useStore.getState();
  if (!graph || me !== run) return;
  const ids = order(graph).slice(0, 40);
  addLog('Audio tour started');

  for (const [i, id] of ids.entries()) {
    const a = useAudio.getState();
    if (me !== run || a.muted || useStore.getState().graph !== graph) return;
    const n = graph.nodes[id];
    select(id);
    stopSpeech();
    setVolume(a.master, a.muted);
    play(CUES[cueFor(graph, id)], pitchFor(n.metadata.layer),
      panFor(n.siblingIndex, n.siblingCount), a.earcon, 0.7 * a.speed);
    await wait(800 / a.speed);
    if (me !== run) return;
    await say(describe(graph, id, ids[i - 1]));
    await wait(500 / a.speed);
  }
  if (me === run) await say('Tour complete.');
}

window.addEventListener('keydown', e => {
  if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
  stopTour();
  const typing = (e.target as HTMLElement).matches?.('textarea, input, select');
  if (e.key.toLowerCase() === 't' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) startTour();
});