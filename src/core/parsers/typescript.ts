import { parse } from '@babel/parser';
import { addEdge, finalize, makeNode } from '../graph/model';
import type { Graph, Kind, RawGraph } from '../graph/model';

const FN = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ClassMethod|ClassPrivateMethod|ObjectMethod)$/;
const LOOP = /^(ForStatement|ForInStatement|ForOfStatement|WhileStatement|DoWhileStatement)$/;

export function parseCode(src: string, lang: 'javascript'|'typescript'): Graph {
  if (!src.trim()) throw new Error('Source is empty.');
  const ast: any = parse(src, { sourceType: 'module', errorRecovery: true,
    plugins: lang === 'typescript' ? ['typescript'] : ['jsx'] });
  const g: RawGraph = { nodes: {}, edges: [], diagnostics: (ast.errors ?? []).map((e: any) => `Syntax warning: ${e.message ?? e.reasonCode}`) };
  const functions: Record<string, string[]> = {};
  const calls: { from: string; name: string }[] = [];
  const text = (n: any) => src.slice(n.start, n.end).replace(/\s+/g, ' ').slice(0, 50);
  let count = 0, tooDeep = false;

  const add = (kind: Kind, label: string, parent: string|null, at: any, branch?: string) => {
    const id = `n${count++}`;
    g.nodes[id] = makeNode(id, kind, label, parent, at.loc && { line: at.loc.start.line, column: at.loc.start.column });
    if (parent) addEdge(g, parent, id, branch ? 'branch' : 'contains', branch);
    return id;
  };

  const root = add('module', 'module', null, ast.program);

  const walk = (n: any, parent: string, level: number, branch?: string, name?: string) => {
    if (!n || typeof n.type !== 'string') return;
    if (level > 1000) { tooDeep = true; return; }
    let id: string|undefined;
    if (FN.test(n.type)) {
      const fname = n.id?.name ?? n.key?.name ?? n.key?.id?.name ?? name ?? 'anonymous';
      id = add('function', fname, parent, n, branch);
      (Object.hasOwn(functions, fname) ? functions[fname] : (functions[fname] = [])).push(id);
    } else if (n.type === 'ClassDeclaration' || n.type === 'ClassExpression') id = add('class', n.id?.name ?? name ?? 'class', parent, n, branch);
    else if (n.type === 'IfStatement') id = add('conditional', `if ${text(n.test)}`, parent, n, branch);
    else if (LOOP.test(n.type)) id = add('loop', n.type === 'DoWhileStatement' ? `do while ${text(n.test)}` : src.slice(n.start, n.body.start).trim().slice(0, 50), parent, n, branch);
    else if (n.type === 'SwitchStatement') id = add('switch', `switch ${text(n.discriminant)}`, parent, n, branch);
    else if (n.type === 'TryStatement') id = add('try', 'try', parent, n, branch);
    else if (n.type === 'ReturnStatement') id = add('return', text(n), parent, n, branch);

    const here = id ?? parent;
    const pass = id ? undefined : branch;

    if (n.type === 'CallExpression') {
      const c = n.callee;
      const callee = c.type === 'Identifier' ? c.name : c.property?.name;
      if (callee) g.nodes[here].metadata.calls.push(callee);
      // Only resolve calls we can match with reasonable confidence
      if (callee && (c.type === 'Identifier' || c.object?.type === 'ThisExpression')) calls.push({ from: here, name: callee });
    }

    for (const key of Object.keys(n)) {
      if (/comments|loc|errors/i.test(key)) continue;
      let target = here, b = pass;
      if (n.type === 'IfStatement') {
        b = key === 'consequent' ? 'true' : key === 'alternate' ? 'false' : undefined;
        if (key === 'alternate' && n.alternate && n.alternate.type !== 'IfStatement') {
          target = add('else', 'else', here, n.alternate, 'false');
          b = undefined;
        }
      }
      if (n.type === 'SwitchCase') b = n.test ? `case ${text(n.test)}` : 'default';
      if (n.type === 'TryStatement') b = key === 'handler' ? 'catch' : key === 'finalizer' ? 'finally' : 'try';
      const childName = n.type === 'VariableDeclarator' ? n.id?.name : n.key?.name;
      for (const child of [n[key]].flat()) walk(child, target, level + 1, b, childName);
    }
  };

  walk(ast.program, root, 0);

  calls.forEach(({ from, name }) => {
    if (!Object.hasOwn(functions, name)) return;
    if (functions[name].length > 1) { g.diagnostics.push(`Ambiguous call not linked: ${name}`); return; }
    const to = functions[name][0];
    let cur: string|null = from, recursive = false;
    while (cur) { if (cur === to) recursive = true; cur = g.nodes[cur].parentId; }
    addEdge(g, from, to, recursive ? 'recursion' : 'call', recursive ? 'recursion' : 'calls');
  });

  if (tooDeep) g.diagnostics.push('Very deep nesting was truncated.');
  if (count === 1) g.diagnostics.push('No supported structures found.');
  return finalize(g, 'code');
}