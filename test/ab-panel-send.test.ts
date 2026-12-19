import { describe, expect, test } from 'bun:test';
import { sendBlock } from '../src/ui/AgentBusPanel';

const ok = { targets: 1, enabled: true, connected: true, unavailable: [] as string[] };

describe('Ask AI panel: Send is off when send would refuse', () => {
  test('the bus not checked yet, off, unreachable', () => {
    expect(sendBlock({ ...ok, enabled: null })).toEqual({ kind: 'checking', text: 'Checking the Agent Bus…' });
    expect(sendBlock({ ...ok, enabled: false })).toEqual({ kind: 'off', text: 'Agent Bus is off.' });
    expect(sendBlock({ ...ok, connected: false })).toEqual({ kind: 'unreachable', text: 'Agent Bus is unreachable.' });
  });
  test('nobody chosen, or a chosen agent not running', () => {
    expect(sendBlock({ ...ok, targets: 0 })).toEqual({ kind: 'none', text: 'Select an agent to send this note.' });
    expect(sendBlock({ ...ok, unavailable: ['#a'] })).toEqual({ kind: 'offline', text: 'This agent is offline.' });
    expect(sendBlock({ ...ok, targets: 3, unavailable: ['#a'] })?.text).toBe('#a is offline.');
    expect(sendBlock({ ...ok, targets: 3, unavailable: ['#a', '#b'] })?.text).toBe('#a, #b are offline.');
  });
  test('Send needs no note', () => expect(sendBlock(ok)).toBeNull());
});
