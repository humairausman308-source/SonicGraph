import { create } from 'zustand';
import { finalize } from '../core/graph/model';
import type { Graph } from '../core/graph/model';
import { parseMermaid } from '../core/parsers/mermaid';
import { parseCode } from '../core/parsers/typescript';

export type Lang = 'javascript'|'typescript'|'python';

interface State {
  mode: 'code'|'mermaid'; lang: Lang; source: string; project: string;
  graph: Graph|null; current: string|null; status: string; error: boolean;
  audio: string; log: string[];
  set: (p: Partial<State>) => void;
  addLog: (m: string) => void;
  edit: (p: Partial<State>) => void;
  parse: () => Promise<void>;
  select: (id: string) => void;
}

export const useStore = create<State>((set, get) => ({
  mode: 'code', lang: 'javascript', source: '', project: 'Untitled',
  graph: null, current: null, status: 'Load a sample or type source.', error: false,
  audio: 'off', log: [],
  set: p => set(p),
  addLog: m => set(s => ({ log: [`${new Date().toLocaleTimeString()} ${m}`, ...s.log].slice(0, 50) })),
  edit: p => set({ ...p, graph: null, current: null, error: false, status: 'Ready to parse.' }),

  parse: async () => {
    const { mode, source, lang } = get();
    const stale = () => get().source !== source || get().mode !== mode || get().lang !== lang;
    try {
      if (!source.trim()) throw new Error('Source is empty.');
      set({ status: 'Parsing…', error: false });
      let graph: Graph;
      if (mode === 'mermaid') graph = parseMermaid(source);
      else if (lang !== 'python') graph = parseCode(source, lang);
      else {
        const res = await fetch('/api/parse/python', { method: 'POST',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: source }) });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error(typeof data?.detail === 'string' ? data.detail : 'Python parser unavailable. Is the API running?');
        graph = finalize(data, 'code');
      }
      if (stale()) return;
      const count = Object.keys(graph.nodes).length;
      set({ graph, current: graph.rootIds[0], error: false,
        status: `Parsed ${count} nodes. ${graph.diagnostics.length ? 'Warnings: ' + graph.diagnostics.join(' ') : ''}` });
      get().addLog(`Parsed ${count} nodes`);
    } catch (e) {
      if (stale()) return;
      set({ graph: null, current: null, error: true, status: (e as Error).message });
      get().addLog('Parse failed');
    }
  },

  select: id => {
    set({ current: id });
    get().addLog(`Moved to ${get().graph?.nodes[id].label}`);
  },
}));