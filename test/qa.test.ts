import { describe, expect, test } from 'bun:test';
import { ITEM_ID, applyQa, badgeName, commentTask, lineHash, parseQa, stateOf, type QaChange, type QaRequest } from '../src/lib/qa';

const itemAt = (src: string, line: number, offset = 0) => {
  const it = parseQa(src, offset).items.find((i) => i.start === line - 1);
  if (!it) throw new Error(`no item on line ${line}`);
  return it;
};
/** Apply a change to the item on `line`, as a page that rendered `src` would. */
const act = (src: string, line: number, op: QaChange, offset = 0) => {
  const r = applyQa(src, offset, { line, hash: itemAt(src, line, offset).hash, ...op } as QaRequest, 'parf');
  if ('error' in r) throw new Error(r.error);
  return r.src;
};

describe('items: where an item and its thread end', () => {
  test('a lazy line belongs to the question, not its answer (B2)', () => {
    const src = '> ❓ Do we keep\nthe old URLs?\n> 💬 yes\n';
    const it = itemAt(src, 1);
    expect(it.head).toBe('Do we keep\nthe old URLs?');
    expect(it.replies.map((r) => r.body)).toEqual(['yes']);
    expect(act('- ❓ Do we keep\nthe old URLs?\n', 1, { op: 'say', text: 'yes' })).toBe('- ❓ Do we keep\nthe old URLs?\n  > 💬 yes\n');
  });

  test('a thread after a blank line is the item’s own (B5)', () => {
    const src = '- ❓ Which host?\n\n  > 💬 prod-a1\n';
    expect(itemAt(src, 1).replies.map((r) => r.body)).toEqual(['prod-a1']);
    expect(act(src, 1, { op: 'say', text: 'b2' })).toBe('- ❓ Which host?\n\n  > 💬 prod-a1\n  >\n  > 💬 b2\n');
  });

  test('a sub-item’s reply is its own: answering the parent leaves it (B1)', () => {
    const src = '- ❓ Ship?\n  - ❓ Changelog?\n    > 💬 Yes, Ann.\n';
    expect(itemAt(src, 1).replies).toEqual([]);
    expect(itemAt(src, 2).replies.map((r) => r.body)).toEqual(['Yes, Ann.']);
    expect(act(src, 1, { op: 'say', text: 'Friday' })).toBe('- ❓ Ship?\n  - ❓ Changelog?\n    > 💬 Yes, Ann.\n  > 💬 Friday\n');
  });

  test('a glyph item in a fence, or a plain list item, is no item', () => {
    expect(parseQa('```\n- ❓ no\n```\n- plain\n- [ ] task\n- 🎉 party\n', 0).items).toEqual([]);
  });

  test('an issue: claim, Evidence / Impact, cases, a 💡; an id', () => {
    const it = itemAt('- 🔴 D1 `a.ts:1` lost\n  Evidence: ran it\n  Impact: everyone\n  - case\n  > 💡👾 fix\n', 1);
    expect(it.glyphs).toEqual(['🔴']);
    expect(it.head).toBe('D1 `a.ts:1` lost\nEvidence: ran it\nImpact: everyone');
    expect(it.children.map((c) => c.kind)).toEqual(['case']);
    expect(it.replies[0]!.suggest).toBe(true);
  });
});

describe('items: state', () => {
  test('📌 a decision: settled, applies — not closed, not open, not waiting', () => {
    const st = state('- 📌 Q-R1 keep the 301\n  - 🚫 410\n');
    expect(st).toMatchObject({ decision: true, closed: false, waitMe: false, finding: false });
    expect(st.key).toBe('📌');
  });
  test('an item id: D1, Q-R1, Q-R0b, RW.2, A.4 — never a word', () => {
    for (const id of ['D1', 'Q-R1', 'Q-R0b', 'RW.2', 'A.4']) expect(ITEM_ID.exec(`${id} x`)?.[1]).toBe(id);
    for (const w of ['API x', 'A x', 'Q- x']) expect(ITEM_ID.exec(w)).toBeNull();
  });
  test('a glyph needs no space after it', () => {
    for (const src of ['- 🔴+ RW.2 x\n', '- ✅🟠x\n', '> ❓q\n']) expect(itemAt(src, 1)?.glyphs.length).toBeGreaterThan(0);
    expect(itemAt('- 🔴+ RW.2 x\n', 1)?.head).toBe('+ RW.2 x');
  });
  const state = (src: string) => stateOf(itemAt(src, 1));
  test('a ❓ waits on me; a person’s whole reply answers it; an agent’s asks again', () => {
    expect(state('- ❓ q\n').waitMe).toBe(true);
    expect(state('- ❓ q\n  > 💬 👤parf yes\n').answered).toBe(true);
    expect(state('- ❓ q\n  > 💬 👤parf yes\n  >\n  > 💬👾 sure?\n').answered).toBe(false);
  });
  test('⚠️, elaborate, a bare no, an undecided 💡: not answered', () => {
    for (const r of ['💬 ⚠️ 👤parf partly', '💬 👤parf elaborate — more', '💬 👤parf no', '💡👾 maybe'])
      expect(state(`- ❓ q\n  > ${r}\n`).answered).toBe(false);
    expect(state('- ❓ q\n  > ✅ 💡👾 maybe\n  >\n  > 💬 👤parf yes\n').answered).toBe(true);
  });
  test('the agent’s record is not a turn', () => {
    expect(state('- ❓ q\n  > 💬 👤parf yes\n  >\n  > 💬👾 → DECISIONS.md\n').answered).toBe(true);
  });
  test('a pick answers a one-of; checkboxes need done', () => {
    expect(state('- ❓ q\n  - (x) a\n  - ( ) b\n').answered).toBe(true);
    expect(state('- ❓ q\n  - [x] a\n').answered).toBe(false);
    expect(state('- ❓ q\n  - [x] a\n  > 💬 👤parf done\n').answered).toBe(true);
  });
  test('severity: open finding, triaged, closed, 🔵 a note treated as done', () => {
    expect(state('- 🔴 x\n').finding).toBe(true);
    expect(state('- 🔴 x\n  > 💬 👤parf do it\n').triaged).toBe(true);
    expect(state('- ✅ 🔴 x\n').closed).toBe(true);
    expect(state('- 🔵 not reviewed\n')).toMatchObject({ closed: true, finding: false, key: '🔵' });
    expect(state('- 🎯 ❓ 🟠 x\n').key).toBe('❓ 🟠 open 🎯');
  });
});

describe('items: writing', () => {
  test('say: signed, partial, multi-line; a line that would start a turn is escaped, a fence is not', () => {
    expect(act('- ❓ q\n', 1, { op: 'say', text: 'a\n💬 b\n\n```\n💬 c\n```', sign: true })).toBe(
      '- ❓ q\n  > 💬 👤parf a\n  > &#128172; b\n  >\n  > ```\n  > 💬 c\n  > ```\n',
    );
    expect(act('- ❓ q\n', 1, { op: 'say', text: 'half', action: 'partial' })).toBe('- ❓ q\n  > 💬 ⚠️ half\n');
  });

  test('a stage replaces the first glyph and keeps the severity (B4); ✅ is signed settled', () => {
    expect(act('- 🔴 x\n', 1, { op: 'say', text: '', action: '✅' })).toBe('- ✅ 🔴 x\n  > 💬 👤parf settled\n');
    expect(act('- ❓ 🟠 x\n', 1, { op: 'say', text: 'later', action: '⏸️' })).toBe('- ⏸️ 🟠 x\n  > 💬 later\n');
    expect(act('- ✅ x\n', 1, { op: 'say', text: '', action: 'elaborate' })).toBe('- ❓ x\n  > 💬 👤parf elaborate\n');
  });

  test('🎫 needs who takes it', () => {
    const src = '- 🟠 x\n';
    const r = applyQa(src, 0, { line: 1, hash: itemAt(src, 1).hash, op: 'say', text: 'soon', action: '🎫' }, 'parf');
    expect(r).toEqual({ error: 'needs-who' });
    expect(act(src, 1, { op: 'say', text: '👥backend', action: '🎫' })).toBe('- 🎫 🟠 x\n  > 💬 👥backend\n');
  });

  test('🎯 toggles first in the line', () => {
    expect(act('- ❓ 🟠 x\n', 1, { op: 'target' })).toBe('- 🎯 ❓ 🟠 x\n');
    expect(act('- 🎯 ❓ 🟠 x\n', 1, { op: 'target' })).toBe('- ❓ 🟠 x\n');
  });

  test('verdict on the newest 💡: ✅ 💡 / 🚫 💡 and a signed yes / no', () => {
    const src = '- ❓ q\n  > 💡👾 do it\n';
    expect(act(src, 1, { op: 'verdict', sug: 2, yes: true, text: 'now' })).toBe('- ❓ q\n  > ✅ 💡👾 do it\n  >\n  > 💬 👤parf agree — now\n');
    expect(act(src, 1, { op: 'verdict', sug: 2, yes: false })).toBe('- 🚫 q\n  > 🚫 💡👾 do it\n  >\n  > 💬 👤parf cancel\n');
  });

  test('Accept all in a section: verdicts sent bottom-up all apply with the lines and fingerprints the page rendered', () => {
    const src = '## Suggestions\n\n- ❓ S1 a\n  > 💡👾 one\n- ❓ S2 b\n  > 💡👾 two\n- ❓ S3 c\n  > 💡👾 three\n';
    const rendered = [3, 5, 7].map((line) => ({ line, hash: itemAt(src, line).hash }));
    let cur = src;
    for (const { line, hash } of [...rendered].reverse()) {
      const r = applyQa(cur, 0, { line, hash, op: 'verdict', sug: line + 1, yes: true }, 'parf');
      expect('src' in r).toBe(true);
      cur = (r as { src: string }).src;
    }
    expect(cur.match(/✅ 💡👾/g)?.length).toBe(3);
    // top-down, the second item has moved: refused as stale, never written to the wrong line
    const first = applyQa(src, 0, { ...rendered[0]!, op: 'verdict', sug: 4, yes: true }, 'parf') as { src: string };
    expect(applyQa(first.src, 0, { ...rendered[1]!, op: 'verdict', sug: 6, yes: true }, 'parf')).toEqual({ error: 'not-an-item' });
  });

  test('an issue\'s 💡: accept — the agent does it; ignore — the issue closes 🚫', () => {
    const src = '- 🟠 A1 x\n  > 💡👾 do it\n';
    expect(act(src, 1, { op: 'verdict', sug: 2, yes: true })).toBe('- 🟠 A1 x\n  > ✅ 💡👾 do it\n  >\n  > 💬 👤parf accept\n');
    expect(act(src, 1, { op: 'verdict', sug: 2, yes: false, text: 'not worth it' })).toBe('- 🚫 🟠 A1 x\n  > 🚫 💡👾 do it\n  >\n  > 💬 👤parf ignore — not worth it\n');
    // a question's 💡: agree answers it; cancel closes it 🚫
    expect(act('- ❓ 🟠 q\n  > 💡👾 do it\n', 1, { op: 'verdict', sug: 2, yes: false })).toBe('- 🚫 🟠 q\n  > 🚫 💡👾 do it\n  >\n  > 💬 👤parf cancel\n');
    expect(act('- ❓ q\n  > 💡👾 do it\n', 1, { op: 'verdict', sug: 2, yes: false, text: 'later' })).toBe('- 🚫 q\n  > 🚫 💡👾 do it\n  >\n  > 💬 👤parf cancel — later\n');
    // written before: a declined 💡 and a bare no read as closed
    expect(stateOf(itemAt('- ❓ q\n  > 🚫 💡👾 x\n  >\n  > 💬 👤parf no\n', 1))).toMatchObject({ closed: true, ignored: true, waitMe: false, key: '🚫' });
    expect(stateOf(itemAt('- ❓ q\n  > 🚫 💡👾 x\n  >\n  > 💬 👤parf no — do Y\n', 1))).toMatchObject({ closed: true, answered: true });
  });

  test('pick clears the other radios; tick toggles a checkbox; done; a comment under an option', () => {
    expect(act('- ❓ q\n  - (x) a\n  - ( ) b\n', 1, { op: 'pick', opt: 3, on: true })).toBe('- ❓ q\n  - ( ) a\n  - (x) b\n');
    expect(act('- ❓ q\n  - (x) a\n', 1, { op: 'pick', opt: 2, on: false })).toBe('- ❓ q\n  - ( ) a\n');
    expect(act('- ❓ q\n  - [ ] a\n', 1, { op: 'tick', opt: 2 })).toBe('- ❓ q\n  - [x] a\n');
    expect(act('- ❓ q\n  - [x] a\n', 1, { op: 'done' })).toBe('- ❓ q\n  - [x] a\n  > 💬 👤parf done\n');
    expect(act('- ❓ q\n  - ( ) a\n  - ( ) b\n', 1, { op: 'say', text: 'this', under: 2, action: 'pick' })).toBe(
      '- ❓ q\n  - (x) a\n    > 💬 this\n  - ( ) b\n',
    );
  });

  test('edit replaces a reply’s text and keeps who wrote it', () => {
    expect(act('- ❓ q\n  > 💬 👤parf old\n  > two\n', 1, { op: 'edit', reply: 2, text: 'new' })).toBe('- ❓ q\n  > 💬 👤parf new\n');
  });

  test('quote items, ordered lists, CRLF, no final newline, front matter', () => {
    expect(act('> ❓ q\n> 💬 a\n', 1, { op: 'say', text: 'b' })).toBe('> ❓ q\n> 💬 a\n>\n> 💬 b\n');
    expect(act('1. ❓ q\n', 1, { op: 'say', text: 'a' })).toBe('1. ❓ q\n   > 💬 a\n');
    expect(act('- ❓ q\r\nnext\r\n', 1, { op: 'say', text: 'a' })).toBe('- ❓ q\r\nnext\r\n  > 💬 a\r\n');
    expect(act('- ❓ q', 1, { op: 'say', text: 'a' })).toBe('- ❓ q\n  > 💬 a');
    // line endings from the neighbour: a CRLF file without a final newline, an LF line in a mixed file
    expect(act('# H\r\n- ❓ q', 2, { op: 'say', text: 'a' })).toBe('# H\r\n- ❓ q\r\n  > 💬 a');
    expect(act('- ❓ q\n\nx\r\n', 1, { op: 'say', text: 'a\nb' })).toBe('- ❓ q\n  > 💬 a\n  > b\n\nx\r\n');
    expect(act('---\nt: 1\n---\n- ❓ q\n', 1, { op: 'say', text: 'a' }, 3)).toBe('---\nt: 1\n---\n- ❓ q\n  > 💬 a\n');
  });

  test('a page older than the file, or a line that is no item, is refused', () => {
    expect(applyQa('- ❓ q\n', 0, { line: 1, hash: 'nope', op: 'target' }, 'me')).toEqual({ error: 'stale' });
    expect(applyQa('text\n', 0, { line: 1, hash: 'x', op: 'target' }, 'me')).toEqual({ error: 'not-an-item' });
    const src = '- ❓ q\n';
    expect(applyQa(src, 0, { line: 1, hash: itemAt(src, 1).hash, op: 'say', text: ' ' }, 'me')).toEqual({ error: 'empty' });
    expect(applyQa(src, 0, { line: 1, hash: itemAt(src, 1).hash, op: 'tick', opt: 1 }, 'me')).toEqual({ error: 'no-target' });
  });

  test('badgeName: prefs, then the email’s local part, then the git name, then the login', () => {
    expect(badgeName('Me Too', null, 'u')).toBe('MeToo');
    expect(badgeName('', { email: 'parf2@realmo.com', name: 'Serg Parf' }, 'u')).toBe('parf2');
    expect(badgeName('', { name: 'Serg Parf' }, 'u')).toBe('SergParf');
    expect(badgeName('', null, 'u')).toBe('u');
  });
});

describe('commentTask — a reply under a task', () => {
  const at = (src: string, line: number, text: string, me: string | null = 'ann', offset = 0) =>
    commentTask(src, offset, line, lineHash(src.split('\n')[offset + line - 1]!.replace(/\r$/, '')), text, me);

  test('quotes a signed 💬 under a checked or unchecked task; the box and every other line stay', () => {
    expect(at('# T\n\n- [ ] one\n- [x] two\n', 3, 'why not yet?')).toEqual({ src: '# T\n\n- [ ] one\n  > 💬 👤ann why not yet?\n- [x] two\n' });
    expect(at('- [ ] one\n- [x] two\n', 2, 'done\nsecond line', null)).toEqual({ src: '- [ ] one\n- [x] two\n  > 💬 done\n  > second line\n' });
  });

  test('joins a thread that ends the task; goes above sub-tasks; keeps CRLF and the body offset', () => {
    expect(at('- [ ] one\n  > 💬 👤bob hi\n- [ ] two\n', 1, 'again')).toEqual({ src: '- [ ] one\n  > 💬 👤bob hi\n  >\n  > 💬 👤ann again\n- [ ] two\n' });
    expect(at('- [ ] one\n  - [ ] sub\n', 1, 'top')).toEqual({ src: '- [ ] one\n  > 💬 👤ann top\n  - [ ] sub\n' });
    expect(at('- [ ] one\n  > 💬 👤bob hi\n  - [ ] sub\n', 1, 'top')).toEqual({ src: '- [ ] one\n  > 💬 👤bob hi\n  >\n  > 💬 👤ann top\n  - [ ] sub\n' });
    expect(at('1. [ ] num\r\n2. [ ] b\r\n', 1, 'crlf')).toEqual({ src: '1. [ ] num\r\n   > 💬 👤ann crlf\r\n2. [ ] b\r\n' });
    expect(at('---\nt: 1\n---\n- [ ] fm\n', 1, 'x', 'ann', 3)).toEqual({ src: '---\nt: 1\n---\n- [ ] fm\n  > 💬 👤ann x\n' });
  });

  test('refuses a stale fingerprint, a line that is not a task, and empty text', () => {
    expect(commentTask('- [ ] one\n', 0, 1, lineHash('- [x] one'), 'x', null)).toEqual({ error: 'stale' });
    expect(commentTask('- [ ] one\n', 0, 9, lineHash('- [ ] one'), 'x', null)).toEqual({ error: 'stale' });
    expect(at('- plain\n', 1, 'x')).toEqual({ error: 'not-a-task' });
    expect(at('- [ ] one\n', 1, '  \n ')).toEqual({ error: 'empty' });
  });

  test('in a quote the marker is only how it looks: `> [ ] x` takes the turn on the next quote line', () => {
    expect(at('> [ ] a\n', 1, 'r')).toEqual({ src: '> [ ] a\n> 💬 👤ann r\n' });
    // after the task's own turns, before the next task of the paragraph; a typed `[ ]` line is not a task
    const four = '> intro\n> [ ] a\n> 💬 x\n> [ ] b\n';
    expect(at(four, 2, 'r')).toEqual({ src: '> intro\n> [ ] a\n> 💬 x\n> 💬 👤ann r\n> [ ] b\n' });
    expect(at(four, 4, 'two\n[ ] no')).toEqual({ src: '> intro\n> [ ] a\n> 💬 x\n> [ ] b\n> 💬 👤ann two\n> \\[ ] no\n' });
    expect(at('> > [x] deep\n', 1, 'r', null)).toEqual({ src: '> > [x] deep\n> > 💬 r\n' });
    // a link reference definition is not a task
    expect(at('> [x]: http://x\n> [x] a\n', 1, 'r')).toEqual({ error: 'not-a-task' });
    expect(at('> [x]: http://x\n> [x] a\n', 2, 'r')).toEqual({ src: '> [x]: http://x\n> [x] a\n> 💬 👤ann r\n' });
  });

  test('a one-line `> - [ ] x` becomes `> [ ] x`; blank `>` lines keep it apart from its neighbours', () => {
    expect(at('> - [ ] a\n', 1, 'r')).toEqual({ src: '> [ ] a\n> 💬 👤ann r\n' });
    expect(at('> - [ ] z\n> - [ ] a\n> 2. [ ] b\n', 2, 'r')).toEqual({ src: '> - [ ] z\n>\n> [ ] a\n> 💬 👤ann r\n>\n> 2. [ ] b\n' });
    expect(at('- item\n  > - [ ] a\n', 2, 'r')).toEqual({ src: '- item\n  > [ ] a\n  > 💬 👤ann r\n' });
  });

  test('a longer `> - [ ] x` keeps its marker: the turn is quoted inside the item, above its sub-tasks', () => {
    expect(at('> - [ ] a\n>   more\n', 1, 'r')).toEqual({ src: '> - [ ] a\n>   more\n>   > 💬 👤ann r\n' });
    expect(at('> - [ ] a\n>   - [ ] sub\n', 1, 'r')).toEqual({ src: '> - [ ] a\n>   > 💬 👤ann r\n>   - [ ] sub\n' });
  });

  test('a typed line that would open a turn or a question is escaped like any reply', () => {
    const r = at('- [ ] one\n', 1, 'first\n💬 not a turn', null);
    expect('src' in r && parseQa(r.src, 0).items.length).toBe(0);
    expect('src' in r && r.src.split('\n').filter((l) => /^\s*> 💬/u.test(l)).length).toBe(1);
  });
});
