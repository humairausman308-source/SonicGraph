import { addEdge, finalize, makeNode } from '../graph/model';
import type { Graph, RawGraph } from '../graph/model';

const CLOSE: Record<string, string> = { '([': '])', '((': '))', '[': ']', '{': '}', '(': ')' };
const ARROW = /^\s*(?:--\s+(.+?)\s+-->|(-->|---|-\.->|==>)(?:\s*\|([^|]*)\|)?)/;

export function parseMermaid(src: string): Graph {
  if (!src.trim()) throw new Error('Source is empty.');
  const lines = src.split('\n').map((text, i) => ({ text: text.trim().replace(/;$/, ''), line: i + 1 }))
    .filter(l => l.text && !l.text.startsWith('%%'));
  const header = lines[0]?.text.match(/^(?:graph|flowchart)(?:\s+(TD|TB|LR|RL|BT))?$/);
  if (!header) throw new Error('Line 1 must be "flowchart" or "graph" with TD, TB, LR, RL or BT.');
  const g: RawGraph = { nodes: {}, edges: [], diagnostics: [] };
  const defined = new Set<string>();

  for (const { text, line } of lines.slice(1)) {
    const warn = (m: string) => g.diagnostics.push(`Line ${line}: ${m}`);
    if (/^(subgraph\b|end$|style\b|classDef\b|class\b|click\b|linkStyle\b|direction\b)/.test(text)) { warn('unsupported statement ignored.'); continue; }
    let rest = text, prev: string|null = null, label: string|undefined;

    while (rest) {
      const m = rest.match(/^\s*([A-Za-z0-9_]+)(\(\[|\(\(|\[(?![[(])|\{(?!\{)|\()?/);
      if (!m) { warn(`expected a node at "${rest}".`); break; }
      const [head, name, open] = m;
      let used = head.length, body: string|undefined;
      if (open) {
        const close = CLOSE[open];
        const quoted = rest[used] === '"';
        const end = rest.indexOf(quoted ? '"' + close : close, used + (quoted ? 1 : 0));
        if (end < 0) { warn(`missing "${close}".`); break; }
        body = rest.slice(used + (quoted ? 1 : 0), end);
        used = end + close.length + (quoted ? 1 : 0);
      }
      const id = `m_${name}`;
      g.nodes[id] ??= makeNode(id, 'process', name, null, { line, column: 0 });
      if (body !== undefined) {
        const kind = open === '{' ? 'decision' : open === '([' || open === '((' ? 'start' : 'process';
        if (!defined.has(id)) { Object.assign(g.nodes[id], { label: body, kind }); defined.add(id); }
        else if (g.nodes[id].label !== body) warn(`duplicate ID "${name}"; kept the first label.`);
      }
      if (prev) addEdge(g, prev, id, label ? 'branch' : 'link', label);
      rest = rest.slice(used).trim();
      if (!rest) break;
      const a = rest.match(ARROW);
      if (!a) { warn(`unsupported syntax "${rest}".`); break; }
      if (a[2] === '---') warn('undirected link treated as directed.');
      label = (a[1] ?? a[3])?.trim();
      prev = id;
      rest = rest.slice(a[0].length).trim();
      if (!rest) warn('edge has no target.');
    }
  }

  const ids = Object.keys(g.nodes);
  const into = new Set(g.edges.map(e => e.to)), outOf = new Set(g.edges.map(e => e.from));
  ids.forEach(id => {
    const n = g.nodes[id];
    if (n.kind === 'decision') return;
    if (!outOf.has(id) && into.has(id)) n.kind = 'end';
    else if (!into.has(id)) n.kind = 'start';
  });

  // Navigation tree only. All original edges stay in g.edges.
  const seen = new Set<string>();
  [...ids.filter(id => !into.has(id)), ...ids].forEach(root => {
    if (seen.has(root)) return;
    seen.add(root);
    const queue = [root];
    for (let i = 0; i < queue.length; i++) {
      g.edges.filter(e => e.from === queue[i] && !seen.has(e.to)).forEach(e => {
        seen.add(e.to); g.nodes[e.to].parentId = queue[i]; queue.push(e.to);
      });
    }
  });
  return finalize(g, 'mermaid', header[1] ?? 'TD');
}