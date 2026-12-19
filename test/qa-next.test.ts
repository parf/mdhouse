import { describe, expect, test } from 'bun:test';
import { nextIndex } from '../src/ui/qa-page';

describe('Next ❓: the next open item', () => {
  test('nothing open: none', () => {
    expect(nextIndex([], null)).toBe(-1);
    expect(nextIndex([], 5)).toBe(-1);
  });
  test('no item opened yet: the first', () => {
    expect(nextIndex([3, 9, 20], null)).toBe(0);
  });
  test('the first one below the current item', () => {
    expect(nextIndex([3, 9, 20], 3)).toBe(1);
    expect(nextIndex([3, 9, 20], 10)).toBe(2);
  });
  test('past the last it wraps to the top', () => {
    expect(nextIndex([3, 9, 20], 20)).toBe(0);
    expect(nextIndex([3, 9, 20], 99)).toBe(0);
  });
  test('the only open item, opened: itself again', () => {
    expect(nextIndex([7], 7)).toBe(0);
  });
});
