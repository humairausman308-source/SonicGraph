import { expect, it } from 'vitest';
import { parseMermaid } from '../parsers/mermaid';
import { parseCode } from '../parsers/typescript';
import { analyze, compose, summarize } from './topology';
import type { Graph } from '../graph/model';

const say = (g: Graph, id: string) => summarize(g, id, analyze(g, id));
const m = (body: string) => parseMermaid(`graph TD\n${body}`);

it('linear', () => expect(say(m('A-->B-->C-->D'), 'm_A')).toBe('Linear flow, 4 steps.'));
it('wide', () => expect(say(m('A-->B\nA-->C\nA-->D'), 'm_A')).toBe('3 branches, 3 terminal paths.'));
it('cyclic', () => expect(say(m('S-->A\nA-->B\nB-->A'), 'm_S')).toContain('1 loop'));
it('terminal', () => expect(say(m('A-->B'), 'm_B')).toContain('Terminal'));
it('nested code', () => {
  const g = parseCode('function f(a){ if(a){ while(a){ return 1 } } }', 'javascript');
  expect(say(g, g.rootIds[0])).toContain('deep nesting, 4 levels');
});
it('stays under two seconds', () => {
  const g = m('A-->B\nA-->C\nA-->D\nA-->E\nA-->F\nA-->G\nB-->A');
  expect(compose(g, 'm_A', analyze(g, 'm_A')).duration).toBeLessThanOrEqual(1.9);
});