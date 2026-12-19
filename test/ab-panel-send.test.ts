import { describe, expect, test } from 'bun:test';
import { sendBlock } from '../src/ui/AgentBusPanel';

const ok = { targets: 1, enabled: true, connected: true, unavailable: [] as string[], note: '' };

describe('Ask AI panel: a send button is off when send would refuse', () => {
  test('the bus not checked yet, off, unreachable', () => {
    expect(sendBlock('updated', { ...ok, enabled: null })).toMatch(/^Checking/);
    expect(sendBlock('updated', { ...ok, enabled: false })).toMatch(/off/);
    expect(sendBlock('updated', { ...ok, connected: false })).toMatch(/not reachable/);
  });
  test('nobody chosen, or a chosen agent not running', () => {
    expect(sendBlock('updated', { ...ok, targets: 0 })).toMatch(/pick an agent/);
    expect(sendBlock('target', { ...ok, unavailable: ['#a'] })).toBe('Not running: #a — untick it or start it');
  });
  test('Send note without a note; every other action needs none', () => {
    expect(sendBlock('note', ok)).toMatch(/Write a note/);
    expect(sendBlock('note', { ...ok, note: 'hi' })).toBeNull();
    for (const a of ['updated', 'target', 'resolve', 'review'] as const) expect(sendBlock(a, ok)).toBeNull();
  });
});
