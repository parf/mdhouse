import { describe, expect, test } from 'bun:test';
import { barBlock } from '../src/ui/DialogBar';
import type { AbRootInfo } from '../src/ui/api';

const on = (connected: boolean): AbRootInfo => ({ enabled: true, me: '#mdhouse@h', socket: '/s', connected, default: ['#a'], filter: [], agents: [] });
const ready = { level: 'instance' as const, targets: ['#a'], unavailable: [] };

describe('the plan dialog bar: why it cannot send', () => {
  test('the bus unreachable: says so — not "no default agent"', () => {
    expect(barBlock(true, on(false), { level: 'none', targets: [], unavailable: [] })).toMatch(/^The Agent Bus is not reachable/);
    expect(barBlock(true, on(false), ready)).toMatch(/^The Agent Bus is not reachable/);
  });
  test('Ask AI off, or the bus integration off', () => {
    expect(barBlock(false, null, null)).toMatch(/^Ask AI is off/);
    expect(barBlock(true, { enabled: false }, null)).toMatch(/^Ask AI is off/);
  });
  test('connected: no agent → none; one not running → named; else free to send', () => {
    expect(barBlock(true, on(true), { level: 'none', targets: [], unavailable: [] })).toBe('none');
    expect(barBlock(true, on(true), { level: 'instance', targets: ['#a'], unavailable: ['#a'] })).toBe('Not running: #a');
    expect(barBlock(true, on(true), ready)).toBeNull();
    expect(barBlock(true, null, null)).toBeNull();
  });
});
