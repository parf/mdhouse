// BT-D21: an empty 💬 Reply is on only where the item has an open 💡 — it takes the 💡 as it is (a question and an
// issue). Elsewhere — a question without 💡, an issue without 💡, an option, a task — Reply is off until text is
// typed, its tooltip says what to write, and Ctrl+Enter with an empty field writes nothing.
// Inside safe-smoke --rw with CHROME=…/chrome-mouse.sh or chrome-touch.sh. Usage: bun bt-empty-check.ts <shots-dir> mouse|touch
import { ev, finish, key, open, report, root, send, shot, until } from './cdp-lib';
const [out = '.', mode = 'mouse'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const TASKS = `${root}/tasks.md`;
const ORIGINAL = await Bun.file(FILE).text();
await Bun.write(TASKS, '# Tasks\n\n- [ ] open task\n- [x] done task\n');
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const save = `document.querySelector('.qa-edit .bar .save')`;
const state = async () => ev(`[${save}?.disabled, ${save}?.dataset.tip]`);

type Case = { name: string; page: string; file: string; opens: string; on: boolean; tip: RegExp };
const cases: Case[] = [
  { name: 'question with 💡 (Q1)', page: '/repo/bt.md', file: FILE, opens: `${item('Q1')}.querySelector('span.g-btn')`, on: true, tip: /^Reply — takes the 💡 as it is · Ctrl\+Enter/ },
  { name: 'issue with 💡 (B1)', page: '/repo/bt.md', file: FILE, opens: `${item('B1')}.querySelector('span.g-btn')`, on: true, tip: /^Reply — takes the 💡 as it is · Ctrl\+Enter/ },
  { name: 'question without 💡 (Q2)', page: '/repo/bt.md', file: FILE, opens: `${item('Q2')}.querySelector('span.g-btn')`, on: false, tip: /^Reply — write your answer$/ },
  { name: 'disagreement without 💡 (Q4)', page: '/repo/bt.md', file: FILE, opens: `${item('Q4')}.querySelector('span.g-btn')`, on: false, tip: /^Reply — write your answer$/ },
  { name: 'issue without 💡 (B2)', page: '/repo/bt.md', file: FILE, opens: `${item('B2')}.querySelector('span.g-btn')`, on: false, tip: /^Reply — write what was done, or Dismiss$/ },
  { name: 'option (Q2 7790)', page: '/repo/bt.md', file: FILE, opens: `[...${item('Q2')}.querySelectorAll('.opts .c-row')][0].querySelector('button.c-btn')`, on: false, tip: /^Reply — write a comment$/ },
  { name: 'task (open task)', page: '/repo/tasks.md', file: TASKS, opens: `[...document.querySelectorAll('.md li.task-item')].find(l=>l.textContent.includes('open task')).querySelector('.t-reply')`, on: false, tip: /^Reply — write your reply$/ },
];
for (const c of cases) {
  await open(c.page, `!!document.querySelector('.md li')`);
  const before = await Bun.file(c.file).text();
  await ev(`${c.opens}.click()`);
  await until(`!!document.querySelector('.qa-edit textarea')`, 4000);
  const [off, tip] = await state();
  report(off === !c.on, `${mode} ${c.name}: empty Reply is ${c.on ? 'on' : 'off'}`, [off, tip]);
  report(c.tip.test(tip ?? ''), `${mode} ${c.name}: its tooltip`, tip);
  if (!c.on) {
    await ev(`document.querySelector('.qa-edit textarea').focus()`);
    await key('Enter', 'Enter', 2, 13);
    await Bun.sleep(700);
    report((await Bun.file(c.file).text()) === before && (await ev(`!!document.querySelector('.qa-edit')`)), `${mode} ${c.name}: Ctrl+Enter on an empty field writes nothing, the form stays`);
    await send('Input.insertText', { text: 'x' });
    report((await state())[0] === false, `${mode} ${c.name}: with text, Reply is on`);
    if (c.name.startsWith('question without')) await shot(out, `empty-${mode}-typed`);
    await key('Backspace', 'Backspace', 0, 8); // no draft left to hold the next page load
  } else if (c.name.startsWith('question')) await shot(out, `empty-${mode}-q1`);
}
// on an open 💡, the empty Reply still takes it
await Bun.write(FILE, ORIGINAL); await Bun.sleep(400);
await open('/repo/bt.md', `!!document.querySelector('.md li.item')`);
await ev(`${item('B1')}.querySelector('span.g-btn').click()`);
await until(`!!document.querySelector('.qa-edit textarea')`, 4000);
await ev(`document.querySelector('.qa-edit textarea').focus()`);
await key('Enter', 'Enter', 2, 13);
report(await until(`!document.querySelector('.qa-edit')`, 4000), `${mode} B1: Ctrl+Enter on the empty field saves`);
await Bun.sleep(400);
report(/> ✅ 💡👾 Switch the beans\./.test(await Bun.file(FILE).text()), `${mode} B1: the 💡 is taken as it is`, await Bun.file(FILE).text());
await Bun.write(FILE, ORIGINAL);
finish();
