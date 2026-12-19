import { describe, expect, test } from 'bun:test';
import { barBlock } from '../src/ui/DialogBar';
import type { AbRootInfo } from '../src/ui/api';

const on = (connected: boolean): AbRootInfo => ({ enabled: true, me: '#mdhouse@h', socket: '/s', connected, default: ['#a'], filter: [], agents: [] });
const ready = { level: 'instance' as const, targets: ['#a'], unavailable: [] };

describe('the plan dialog bar: why it cannot send', () => {
  test('the bus unreachable: says so — not "no default agent"', () => {
    expect(barBlock(true, on(false), { level: 'none', targets: [], unavailable: [] })).toEqual({ kind: 'unreachable', text: 'Agent Bus is unreachable.' });
    expect(barBlock(true, on(false), ready)?.kind).toBe('unreachable');
  });
  test('Ask AI off, or the bus integration off', () => {
    expect(barBlock(false, null, null)?.kind).toBe('off');
    expect(barBlock(true, { enabled: false }, null)?.text).toMatch(/^Ask AI is off/);
  });
  test('connected: no agent → none; ones not running → named offline; else free to send', () => {
    expect(barBlock(true, on(true), { level: 'none', targets: [], unavailable: [] })).toEqual({ kind: 'none', text: 'No default agent.' });
    expect(barBlock(true, on(true), { level: 'instance', targets: ['#a@h'], unavailable: ['#a@h'] })).toEqual({ kind: 'offline', text: '#a is offline.' });
    expect(barBlock(true, on(true), { level: 'instance', targets: ['#a', '#b'], unavailable: ['#a', '#b'] })?.text).toBe('#a, #b are offline.');
    expect(barBlock(true, on(true), ready)).toBeNull();
    expect(barBlock(true, null, null)).toBeNull();
  });
});
