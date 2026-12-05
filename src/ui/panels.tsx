
import { useStore } from '../state/store';
import type { Lang } from '../state/store';
import { SAMPLES } from '../samples';
import { panFor } from '../core/audio/cues';
import { useRadar } from '../core/audio/radar';

export function SourcePanel() {
  const s = useStore();
  const load = (i: number) => {
    const x = SAMPLES[i];
    s.edit({ source: x.code, project: x.name, mode: x.lang === 'mermaid' ? 'mermaid' : 'code',
      ...(x.lang !== 'mermaid' && { lang: x.lang }) });
  };
  return (
    <section className="panel" aria-label="Source input">
      <h2><span aria-hidden="true">◉))</span> SonicGraph</h2>
      <label>Input mode
        <select value={s.mode} onChange={e => s.edit({ mode: e.target.value as 'code'|'mermaid', source: '', project: 'Untitled' })}>
          <option value="code">Source Code</option><option value="mermaid">Mermaid Diagram</option>
        </select>
      </label>
      {s.mode === 'code' && <label>Language
        <select value={s.lang} onChange={e => s.edit({ lang: e.target.value as Lang })}>
          <option value="javascript">JavaScript</option>
          <option value="typescript">TypeScript</option>
          <option value="python">Python</option>
        </select>
      </label>}
      <label>Load Sample
        <select value="" onChange={e => load(Number(e.target.value))}>
          <option value="" disabled>Choose a sample…</option>
          {SAMPLES.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}
        </select>
      </label>
      <label>Source
        <textarea value={s.source} spellCheck={false} onChange={e => s.edit({ source: e.target.value })} />
      </label>
      <div className="toolbar">
        <button className="primary" onClick={s.parse}>Parse Structure</button>
        <button onClick={() => s.edit({ source: '', project: 'Untitled' })}>Clear Input</button>
      </div>
      <p role="status" className={s.error ? 'error' : ''}>{s.error ? 'Error: ' : ''}{s.status}</p>
    </section>
  );
}

export const SHORTCUTS = [['↑ / ↓', 'Previous / next sibling'], ['←', 'Parent'], ['→', 'First child'],
  ['Space / R', 'Radar pulse'], ['O', 'Overview'], ['S', 'Speak node'],
  ['Shift+Enter', 'Choose branch'], ['Enter', 'Follow branch'],
  ['L', 'Follow loop or call'], ['Esc', 'Stop sound'],['T', 'Audio tour']];

export function Shortcuts() {
  return <><p>With the structure tree focused:</p>
    <dl>{SHORTCUTS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl></>;
}

export function Inspector() {
  const { graph, current, select, log, audio } = useStore();
  const radarPan = useRadar(s => s.pan);
  const n = graph && current ? graph.nodes[current] : null;
  const crumbs: string[] = [];
  for (let id = n?.id ?? null; id; id = graph!.nodes[id].parentId) crumbs.unshift(id);
  const pan = n ? panFor(n.siblingIndex, n.siblingCount) : 0;
  return (
    <aside className="panel" aria-label="Inspector">
      <h2>Inspector</h2>
      {!n ? <p>No node selected.</p> : <>
        <nav aria-label="Breadcrumb" className="toolbar">
          {crumbs.map(id => <button key={id} onClick={() => select(id)}>{graph!.nodes[id].label}</button>)}
        </nav>
        <dl>
          {[['Name', n.label], ['Type', n.kind], ['Depth', n.depth],
            ['Parent', n.parentId ? graph!.nodes[n.parentId].label : 'None'], ['Children', n.childIds.length]]
            .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <h3>Outgoing branches</h3>
        {graph!.edges.filter(e => e.from === n.id).map(e =>
          <button key={e.id} className="block" onClick={() => select(e.to)}>
            {e.label ?? e.kind} → {graph!.nodes[e.to].label}</button>)}
        {!graph!.edges.some(e => e.from === n.id) && <p>None</p>}
        <h3>Stereo position (planned)</h3>
        <label>Left · Center · Right
          <input type="range" min={-0.8} max={0.8} step={0.01} value={radarPan ?? pan} disabled />
        </label>
      </>}
      <h3>Keyboard</h3><Shortcuts />
      <h3>Audio legend</h3>
      <ul><li>Node: single ping</li><li>Decision: two split tones</li><li>Loop: three pulses</li>
        <li>Terminal: three falling tones</li><li>Parent: downward slide</li><li>Child: upward slide</li>
        <li>Pitch: depth (diagrams: layer)</li><li>Left to right: sibling or branch order</li></ul>
      <p>Engine: {audio}. Escape stops sound.</p>
      <h3>Event log</h3>
      <ol className="log">{log.map((l, i) => <li key={log.length - i}>{l}</li>)}</ol>
    </aside>
  );
}
