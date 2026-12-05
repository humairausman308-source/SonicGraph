import { describe, expect, it } from 'vitest';
import { parseCode } from './typescript';
import { parseMermaid } from './mermaid';
import type { Graph } from '../graph/model';

const js = (s: string) => parseCode(s, 'javascript');
const kinds = (g: Graph) => Object.values(g.nodes).map(n => n.kind);

describe('code', () => {
  it('simple and arrow functions, classes', () => {
    const g = parseCode('function a(){return 1}; const b = () => 2; class C { m(){} }', 'typescript');
    expect(Object.values(g.nodes).map(n => n.label)).toEqual(expect.arrayContaining(['a', 'b', 'C', 'm']));
  });
  it('nested if/else', () => {
    const k = kinds(js('function f(x){ if(x){ if(x>1){return 1} else {return 2} } else { x++ } }'));
    expect(k.filter(v => v === 'conditional')).toHaveLength(2);
    expect(k.filter(v => v === 'else')).toHaveLength(2);
  });
  it('multiple branches and loops', () => {
    const k = kinds(js('function f(x){ switch(x){case 1: return 1; default: return 0} for(;;){} while(x){} try{}catch(e){} }'));
    expect(k).toEqual(expect.arrayContaining(['switch', 'loop', 'try', 'return']));
  });
  it('recursion', () => {
    const g = js('function f(n){ return n ? f(n-1) : 0 }');
    expect(g.edges.some(e => e.kind === 'recursion' && e.isBackEdge)).toBe(true);
  });
  it('rejects invalid syntax', () => expect(() => js('function (')).toThrow());
  it('rejects empty input', () => expect(() => js('  ')).toThrow('empty'));
});

describe('mermaid', () => {
  it('linear', () => {
    const g = parseMermaid('flowchart LR\nA[One] --> B[Two] --> C[Three]');
    expect(g.edges).toHaveLength(2);
    expect(g.exitNodes).toEqual(['m_C']);
  });
  it('branching', () => {
    const g = parseMermaid('flowchart TD\nA{Ok?} -->|Yes| B\nA -- No --> C');
    expect(g.edges.map(e => e.label)).toEqual(['Yes', 'No']);
    expect(g.nodes.m_A.metadata.branchCount).toBe(2);
  });
  it('cycles', () => {
    const g = parseMermaid('graph TD\nS --> A\nA --> B\nB --> A');
    expect(g.metadata.hasCycle).toBe(true);
    expect(g.edges).toHaveLength(3);
  });
  it('keeps partial results with warnings', () => {
    const g = parseMermaid('graph TD\nA[x] --> B\nA[y] --> C\nC -->');
    expect(g.diagnostics.join(' ')).toMatch(/duplicate.*no target/s);
  });
  it('rejects invalid input', () => expect(() => parseMermaid('hello')).toThrow());
});