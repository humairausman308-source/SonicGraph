import { expect, it } from 'vitest';
import { parseMermaid } from '../parsers/mermaid';
import { scan, schedule } from './scan';

const g = parseMermaid('graph TD\nS-->A\nA-->B\nA-->C\nB-->A');

it('visits each node once despite a cycle', () => {
  const r = scan(g, g.entryNodes, Infinity, 24);
  expect(r.count).toBe(4);
  expect(r.loops).toBe(1);
});
it('respects the hop limit', () => expect(scan(g, ['m_S'], 1, 12).count).toBe(2));
it('pans branches left and right', () => {
  const r = scan(g, ['m_A'], 1, 12);
  const pans = schedule(g, r.rings, 0).tones.map(t => t.pan);
  expect(pans).toContain(-0.8);
  expect(pans).toContain(0.8);
});