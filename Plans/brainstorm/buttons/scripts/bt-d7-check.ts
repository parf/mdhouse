// BT-D5 / BT-D7: every form's send button is its icon and key hint; the words are its name. Usage, inside safe-smoke with --rw: bun bt-d7-check.ts <shots-dir>
import { click, ev, finish, key, open, report, root, shot, tabTo, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
// Q4 with a reply of its own, for the edit form; a 📌 decision, whose form is Comment
await Bun.write(FILE, ORIGINAL.replace('the build takes forty.\n', 'the build takes forty.\n  > 💬 👤me forty is right\n- 📌 D1 Keep port 7790\n'));
const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const send = `document.querySelector('.qa-edit .bar .save')`;
const formOn = `!!document.querySelector('.qa-edit textarea')`;
const close = async () => {
  await ev(`document.querySelector('.qa-edit textarea, .add-editor textarea')?.focus()`);
  await key('Escape', 'Escape', 0, 27);
  await until(`!document.querySelector('.qa-edit, .add-editor')`, 3000);
};
/** Opens a form by `how`, then checks the send button's look, name and keyboard reach. */
const form = async (what: string, how: string, name: string) => {
  await ev(how);
  await until(formOn);
  await Bun.sleep(200);
  const text = await ev(`${send}?.textContent.trim()`);
  report(text === '💬 Ctrl ↵', `${what}: the send button shows 💬 Ctrl ↵`, text);
  report((await ev(`${send}?.getAttribute('aria-label')`)) === name, `${what}: its name is "${name}"`, await ev(`${send}?.getAttribute('aria-label')`));
  report(String(await ev(`${send}?.dataset.tip`)).startsWith(name), `${what}: its tooltip starts with "${name}"`, await ev(`${send}?.dataset.tip`));
  await ev(`document.querySelector('.qa-edit textarea').focus()`);
  await tabTo(); // the microphone
  const t = await tabTo();
  report((await ev(`document.activeElement === ${send}`)) || (await ev(`${send}.disabled`)), `${what}: Tab from the field reaches it (or it is off while empty)`, t);
};

await open('/repo/bt.md', ready);
await until(`!!${item('Q4')}?.querySelector('div.reply')`, 5000);
await form('question', `${item('Q2')}.querySelector('span.g-btn').click()`, 'Reply');
await shot(out, 'd7-reply-light-1280');
await close();
await form('comment on a decision', `${item('D1')}.querySelector('span.g-btn').click()`, 'Comment');
await close();
await form('option comment', `${item('Q2')}.querySelector('.opts button.c-btn, li button.c-btn:not(:first-child)')?.click() ?? [...${item('Q2')}.querySelectorAll('button.c-btn')].at(-1).click()`, 'Reply');
await close();
await ev(`(()=>{const d=${item('Q4')}.querySelector('details'); if (d) d.open = true})()`);
await form('edit a reply', `${item('Q4')}.querySelector('div.reply').click()`, 'Save changes');
await close();
// the add editor: the kind Ctrl+Enter adds as is its glyph and Ctrl ↵
if (!(await ev(`document.querySelector('.md h2 .heading-add[data-where=below]')?.getBoundingClientRect().width`))) await click(`[...document.querySelectorAll('.md h2 :is(.heading-add-more, .heading-more)')].find((b) => b.getBoundingClientRect().width)`);
await click(`document.querySelector('.md h2 .heading-add[data-where=below]')`);
await until(`!!document.querySelector('.add-editor textarea')`);
const last = `document.querySelector('.add-editor .add-kind.add-last')`;
report((await ev(`${last}.textContent.trim()`)) === '❝ Ctrl ↵', 'add editor: the Ctrl+Enter kind shows ❝ Ctrl ↵ (a quote, signed by 👤)', await ev(`${last}.textContent.trim()`));
report((await ev(`${last}.getAttribute('aria-label')`)) === 'Add as quote', 'add editor: its name is "Add as quote"');
report((await ev(`[...document.querySelectorAll('.add-editor .add-kind:not(.add-last, .add-more)')].every(b=>b.dataset.kind.startsWith('issue-') || /^\\S+ [a-z ]+$/.test(b.textContent.trim()))`)), 'add editor: the other kinds keep their word (issues: their glyph)');
await shot(out, 'd7-add-light-1280');
await close();
// touch: 💬 alone, ≥44
await open('/repo/bt.md', ready, 390, 844, 'light', true);
await ev(`${item('Q2')}.querySelector('span.g-btn').click()`);
await until(formOn);
await ev(`document.querySelector('.qa-edit').scrollIntoView({block:'center'})`);
const b = (await ev(`(()=>{const r=${send}.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})()`)) as number[];
report(b[0]! >= 44 && b[1]! >= 44, 'touch: the send button ≥44×44', b);
report((await ev(`${send}.innerText.trim()`)) === '💬', 'touch: 💬 only, no key hint', await ev(`${send}.innerText.trim()`));
await shot(out, 'd7-reply-touch-390');
await Bun.write(FILE, ORIGINAL);
finish();
