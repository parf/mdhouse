import { describe, expect, test } from 'bun:test';
import { dayFile, flowOutput, issuesState, latestIssues } from '../src/lib/flow-steps';
import { brainstormFiles } from '../src/lib/plan-dialog';

describe('flow steps', () => {
  test('a step writes its day file; docs and resolve write none of their own', () => {
    const day = new Date(2026, 0, 5, 23, 59);
    expect(dayFile('Plans/issues', day)).toBe('Plans/issues/2026-01/2026-01-05.md');
    expect(flowOutput('detect', day)).toEqual(['Plans/issues/2026-01/2026-01-05.md']);
    // the code review: its report, and its errors in the day's issues file
    expect(flowOutput('report', day)).toEqual(['Plans/reports/work/2026-01/2026-01-05.md', 'Plans/issues/2026-01/2026-01-05.md']);
    expect(flowOutput('report-week', day)).toEqual(flowOutput('report', day));
    expect(flowOutput('delivery', day)).toEqual(['Plans/reports/delivery/2026-01/2026-01-05.md']);
    expect(flowOutput('resolve', day)).toEqual([]);
    expect(flowOutput('docs-new', day)).toEqual([]);
  });

  test('the newest issues file is the latest day; other files and a month folder that does not match are skipped', () => {
    expect(latestIssues([])).toBeNull();
    expect(
      latestIssues(['Plans/issues/2026-11/2026-11-30.md', 'Plans/issues/2026-12/2026-12-01.md', 'Plans/issues/2026-12/notes.md', 'Plans/issues/2026-11/2026-12-31.md']),
    ).toBe('Plans/issues/2026-12/2026-12-01.md');
  });

  test('issues state: decided → todo, untriaged → open, an unanswered issue question → waitMe; closed and plain items are skipped', () => {
    const src = [
      '# Issues',
      '',
      '- 🟠 A1 `a.ts:1` untriaged',
      '  > 💡👾 Fix.',
      '- 🟠 A2 `a.ts:2` accepted',
      '  > ✅ 💡👾 Fix.',
      '- ⚪ A3 `a.ts:3` declined',
      '  > 🚫 💡👾 Fix.',
      '- ❓ 🟠 A4 `a.ts:4` two ways',
      '  - ( ) one',
      '  - ( ) two',
      '- ❓ 🟠 A5 `a.ts:5` picked',
      '  - (x) one',
      '  - ( ) two',
      '- 🎯 🔴 A6 `a.ts:6` selected',
      '  > 💡👾 Fix.',
      '- ✅ 🟠 A7 `a.ts:7` done',
      '- 🔵 A8 note',
      '- a plain line',
    ].join('\n');
    expect(issuesState(src)).toEqual({ todo: 4, open: 1, waitMe: 1 });
  });

  test('Resume reads only Plans/<folder>/BRAINSTORM.md, newest first, a few', () => {
    const files = [
      { rel: 'Plans/a/BRAINSTORM.md', mtime: 1 },
      { rel: 'Plans/b/BRAINSTORM.md', mtime: 3 },
      { rel: 'Plans/b/c/BRAINSTORM.md', mtime: 9 },
      { rel: 'Plans/BRAINSTORM.md', mtime: 9 },
      { rel: 'Other/x/BRAINSTORM.md', mtime: 9 },
      { rel: 'Plans/d/BRAINSTORMxmd', mtime: 9 },
    ];
    expect(brainstormFiles(files)).toEqual(['Plans/b/BRAINSTORM.md', 'Plans/a/BRAINSTORM.md']);
    expect(brainstormFiles(files, 1)).toEqual(['Plans/b/BRAINSTORM.md']);
  });
});
