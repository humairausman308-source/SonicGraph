export type Kind = 'module'|'class'|'function'|'conditional'|'else'|'loop'|'switch'|'try'|'return'|'start'|'end'|'process'|'decision';
export type EdgeType = 'contains'|'branch'|'call'|'recursion'|'link';
export interface Loc { line: number; column: number }
export interface GNode {
  id: string; kind: Kind; label: string; parentId: string|null; childIds: string[];
  depth: number; siblingIndex: number; siblingCount: number; sourceLocation?: Loc;
  metadata: { layer: number; branchCount: number; terminal: boolean; unreachable: boolean; calls: string[] };
}
export interface GEdge { id: string; from: string; to: string; kind: EdgeType; label?: string; isBackEdge: boolean }
export interface RawGraph { nodes: Record<string, GNode>; edges: GEdge[]; diagnostics: string[] }
export interface Graph extends RawGraph {
  rootIds: string[]; entryNodes: string[]; exitNodes: string[];
  outgoing: Record<string, GEdge[]>; incoming: Record<string, GEdge[]>;
  metadata: { source: 'code'|'mermaid'; direction: string; hasCycle: boolean };
}

export const makeNode = (id: string, kind: Kind, label: string, parentId: string|null = null, sourceLocation?: Loc): GNode => ({
  id, kind, label, parentId, sourceLocation, childIds: [], depth: 0, siblingIndex: 0, siblingCount: 1,
  metadata: { layer: 0, branchCount: 0, terminal: false, unreachable: false, calls: [] },
});

export function addEdge(g: RawGraph, from: string, to: string, kind: EdgeType, label?: string) {
  g.edges.push({ id: `e${g.edges.length}`, from, to, kind, label, isBackEdge: false });
}

export function finalize(raw: RawGraph, source: 'code'|'mermaid', direction = 'TD'): Graph {
  const ids = Object.keys(raw.nodes);
  if (!ids.length) throw new Error(raw.diagnostics[0] ?? 'No nodes found.');
  if (ids.length > 500) throw new Error('Graph exceeds 500 nodes.');
  const g: Graph = { ...raw, rootIds: [], entryNodes: [], exitNodes: [], outgoing: {}, incoming: {},
    metadata: { source, direction, hasCycle: false } };

  ids.forEach(id => { g.outgoing[id] = []; g.incoming[id] = []; g.nodes[id].childIds = []; });
  g.edges.forEach(e => { g.outgoing[e.from].push(e); g.incoming[e.to].push(e); });
  ids.forEach(id => {
    const p = g.nodes[id].parentId;
    if (p) g.nodes[p].childIds.push(id); else g.rootIds.push(id);
  });

  const queue = [...g.rootIds];
  for (let i = 0; i < queue.length; i++) {
    const n = g.nodes[queue[i]];
    const sibs = n.parentId ? g.nodes[n.parentId].childIds : g.rootIds;
    n.siblingIndex = sibs.indexOf(n.id);
    n.siblingCount = sibs.length;
    n.metadata.layer = n.parentId ? g.nodes[n.parentId].metadata.layer + 1 : 0;
    n.depth = source === 'code' ? n.metadata.layer : 0; // diagrams have no nesting
    queue.push(...n.childIds);
  }

  const state: Record<string, number> = {};
  const dfs = (id: string) => {
    state[id] = 1;
    g.outgoing[id].forEach(e => {
      if (state[e.to] === 1) { e.isBackEdge = true; g.metadata.hasCycle = true; }
      else if (!state[e.to]) dfs(e.to);
    });
    state[id] = 2;
  };

  g.entryNodes = source === 'code' ? g.rootIds : ids.filter(id => !g.incoming[id].length);
  if (!g.entryNodes.length) {
    g.entryNodes = [ids[0]];
    g.diagnostics.push('No clear entry node; using the first declared node.');
  }
  [...g.entryNodes, ...ids].forEach(id => { if (!state[id]) dfs(id); });

  const reached = new Set(g.entryNodes);
  reached.forEach(id => g.outgoing[id].forEach(e => reached.add(e.to))); // a Set is cycle-safe

  ids.forEach(id => {
    const n = g.nodes[id], out = g.outgoing[id];
    n.metadata.branchCount = source === 'mermaid' ? out.length : out.filter(e => e.kind === 'branch').length;
    n.metadata.terminal = source === 'mermaid' ? !out.length : n.kind === 'return';
    n.metadata.unreachable = !reached.has(id);
    if (n.metadata.terminal) g.exitNodes.push(id);
    if (n.metadata.unreachable) g.diagnostics.push(`Unreachable node: ${n.label}`);
  });
  return g;
}