
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import type { Graph, GNode } from '../core/graph/model';
import { pulse, radarKey, useRadar } from '../core/audio/radar';
import { startTour, stopTour } from '../core/audio/tour';

function layout(g: Graph) {
  const pos: Record<string, { x: number; y: number }> = {};
  const dir = g.metadata.direction;
  const across = dir === 'LR' || dir === 'RL';
  let leaf = 0;
  const place = (id: string): number => {
    const xs = g.nodes[id].childIds.map(place);
    return (pos[id] = { x: xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaf++, y: g.nodes[id].metadata.layer }).x;
  };
  g.rootIds.forEach(place);
  const max = Math.max(...Object.values(pos).map(p => p.y));
  Object.values(pos).forEach(p => {
    const level = dir === 'BT' || dir === 'RL' ? max - p.y : p.y;
    const spread = p.x;
    p.x = across ? level * 230 + 100 : spread * 190 + 100;
    p.y = across ? spread * 90 + 50 : level * 110 + 50;
  });
  return { pos, w: Math.max(...Object.values(pos).map(p => p.x)) + 180, h: Math.max(...Object.values(pos).map(p => p.y)) + 70 };
}

function Shape({ n }: { n: GNode }) {
  if (n.kind === 'decision' || n.kind === 'conditional') return <polygon points="0,-34 85,0 0,34 -85,0" />;
  if (n.kind === 'loop') return <polygon points="-65,-26 65,-26 85,0 65,26 -65,26 -85,0" />;
  const round = n.kind === 'return' || n.kind === 'start' || n.kind === 'end' ? 26 : 4;
  return <rect x={-80} y={-26} width={160} height={52} rx={round} />;
}

export function GraphView() {
  const { graph, current, select } = useStore();
  const [zoom, setZoom] = useState(1);
  const tree = useRef<HTMLUListElement>(null);
  const ping = useRadar(s => s.ping);
  const active = useRadar(s => s.active);
const summary = useRadar(s => s.summary);

  useEffect(() => {
    if (tree.current?.contains(document.activeElement))
      tree.current.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [current]);

  if (!graph || !current) return <p className="empty">No graph yet. Load a sample, then choose Parse Structure.</p>;
  const { pos, w, h } = layout(graph);

  const order: string[] = [];
  const visit = (id: string) => { order.push(id); graph.nodes[id].childIds.forEach(visit); };
  graph.rootIds.forEach(visit);

  const onKey = (e: React.KeyboardEvent) => {
    radarKey(e);
    const n = graph.nodes[current];
    const sibs = n.parentId ? graph.nodes[n.parentId].childIds : graph.rootIds;
    const i = sibs.indexOf(current);
    const next: Record<string, string|null|undefined> = {
      ArrowUp: sibs[i - 1], ArrowDown: sibs[i + 1], ArrowLeft: n.parentId, ArrowRight: n.childIds[0],
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    const id = next[e.key];
    if (id) select(id);
  };

  return (
    <>
      <div className="toolbar">
        <button onClick={() => setZoom(z => Math.min(z * 1.25, 4))}>Zoom in</button>
        <button onClick={() => setZoom(z => Math.max(z / 1.25, 0.5))}>Zoom out</button>
        <button onClick={() => setZoom(1)}>Fit</button>
        <button onClick={() => pulse('near')}>Radar Pulse</button>
        <button onClick={() => pulse('overview')}>Overview</button>
        <button onClick={startTour}>Audio Tour</button>
<button onClick={stopTour}>Stop Tour</button>
      </div>
      <p role="status">{summary}</p>
      <div className="canvas">
        <svg viewBox={`0 0 ${w} ${h}`} width={`${zoom * 100}%`} height={`${zoom * 100}%`} aria-hidden="true">
          <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L10 5L0 10z" fill="#9aa4b2" /></marker></defs>
          {graph.edges.map(e => {
            const a = pos[e.from], b = pos[e.to];
            const curved = e.isBackEdge || e.kind === 'call' || e.kind === 'recursion';
            const mx = (a.x + b.x) / 2 + (curved ? 110 : 0), my = (a.y + b.y) / 2;
            const across = graph.metadata.direction === 'LR' || graph.metadata.direction === 'RL';
            const sx = across ? Math.sign(b.x - a.x) : 0, sy = across ? 0 : Math.sign(b.y - a.y) || -1;
            const d = e.from === e.to
              ? `M${a.x + 80} ${a.y - 10} C${a.x + 150} ${a.y - 60},${a.x + 150} ${a.y + 60},${a.x + 80} ${a.y + 10}`
              : `M${a.x + sx * 85} ${a.y + sy * 34} Q${mx} ${my} ${b.x - sx * 85} ${b.y - sy * 34}`;
            return <g key={e.id}>
              <path className={`edge ${curved ? 'back' : ''} ${e.from === active ? 'hot' : ''}`} d={d} markerEnd="url(#arrow)" />
              {e.label && <text className="edge-label" x={e.from === e.to ? a.x + 140 : mx} y={my}>{e.label}</text>}
            </g>;
          })}
          {order.map(id => {
            const n = graph.nodes[id];
            return <g key={id} className={`node ${n.kind} ${id === current ? 'active' : ''} ${id === ping ? 'ping' : ''}`}
              transform={`translate(${pos[id].x} ${pos[id].y})`} onClick={() => select(id)}>
              {id === active && <circle className="radar-ring" r={50} />}
              <Shape n={n} />
              <text y={5}>{n.label.length > 18 ? n.label.slice(0, 17) + '…' : n.label}</text>
            </g>;
          })}
        </svg>
      </div>
      <h3 id="tree-title">Structure tree (use arrow keys)</h3>
      <ul role="tree" aria-labelledby="tree-title" className="tree" ref={tree} onKeyDown={onKey}>
        {order.map(id => {
          const n = graph.nodes[id];
          const sibs = n.parentId ? graph.nodes[n.parentId].childIds : graph.rootIds;
          return <li key={id} role="treeitem" aria-level={n.metadata.layer + 1} aria-posinset={sibs.indexOf(id) + 1}
            aria-setsize={sibs.length} aria-expanded={n.childIds.length ? true : undefined}
            aria-selected={id === current} tabIndex={id === current ? 0 : -1}
            style={{ paddingLeft: n.metadata.layer * 18 + 8 }} onClick={() => select(id)}>
            {n.label} <small>{n.kind}</small>
          </li>;
        })}
      </ul>
    </>
  );
}
