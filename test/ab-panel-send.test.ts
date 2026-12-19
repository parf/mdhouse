import { describe, expect, test } from 'bun:test';
import { sendBlock } from '../src/ui/AgentBusPanel';

const ok = { targets: 1, enabled: true, connected: true, unavailable: [] as string[] };

describe('Ask AI panel: Send is off when send would refuse', () => {
  test('the bus not checked yet, off, unreachable', () => {
    expect(sendBlock({ ...ok, enabled: null })).toMatch(/^Checking/);
    expect(sendBlock({ ...ok, enabled: false })).toMatch(/off/);
    expect(sendBlock({ ...ok, connected: false })).toMatch(/not reachable/);
  });
  test('nobody chosen, or a chosen agent not running', () => {
    expect(sendBlock({ ...ok, targets: 0 })).toMatch(/pick an agent/);
    expect(sendBlock({ ...ok, unavailable: ['#a'] })).toBe('Not running: #a — untick it or start it');
  });
  test('Send needs no note', () => expect(sendBlock(ok)).toBeNull());
});
