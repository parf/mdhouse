// BT-D9: an option's comment form is 💬 Reply only; Reply with text writes the comment and selects the option; Alt+8 is gone (BT-D17).
// Usage, inside safe-smoke with --rw: bun bt-d9-check.ts <shots-dir>
import { ev, finish, key, open, report, root, send, shot, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const ready = `!!document.querySelector('.md li.item')`;
const q2 = `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent==='Q2')`;
const optBtn = (o: string) => `[...${q2}.querySelectorAll('.opts .c-row')].find(r=>r.querySelector('label.opt')?.textContent.includes(${JSON.stringify(o)}))?.querySelector('button.c-btn')`;
const save = `document.querySelector('.qa-edit .bar .save')`;
const openForm = async (o: string) => {
  await ev(`${optBtn(o)}.click()`);
  await until(`!!document.querySelector('.qa-edit textarea')`);
  await ev(`document.querySelector('.qa-edit textarea').focus()`);
};

await open('/repo/bt.md', ready);
await openForm('7790');
const bar = await ev(`[...document.querySelectorAll('.qa-edit .bar > button')].filter(b=>b.getBoundingClientRect().width).map(b=>b.getAttribute('aria-label')||b.textContent.trim()).join(' | ')`);
report(!/Save comment and select/.test(bar) && bar.startsWith('Reply | '), 'the option form: 💬 Reply first, no "Save comment and select"', bar);
report(!/never changes the pick/.test(await ev(`document.querySelector('.qa-edit').textContent`)), 'no "a plain comment never changes the pick" note');
report((await ev(`${save}.disabled`)) === true, 'empty: Reply is off');
await key('8', 'Digit8', 1, 56);
await Bun.sleep(600);
report((await Bun.file(FILE).text()) === ORIGINAL, 'empty: Alt+8 writes nothing');
await send('Input.insertText', { text: 'closest to dev' });
await until(`!${save}.disabled`);
report(String(await ev(`${save}.dataset.tip`)).startsWith('Reply — comment and select · Ctrl+Enter · Reply and next · Ctrl+Shift+Enter'), 'tooltip: Reply — comment and select · Ctrl+Enter · Reply and next', await ev(`${save}.dataset.tip`));
await shot(out, 'd9-option-form-light-1280');
await ev(`${save}.click()`);
await until(`!document.querySelector('.qa-edit')`, 6000);
let file = await Bun.file(FILE).text();
report(/- \(x\) 7790 🌟\n\s+> 💬 .*closest to dev/.test(file), 'Reply with text: (x) 7790 and the comment under it', file.split('\n').slice(6, 11).join(' ⏎ '));
await until(`!!${optBtn('7791')}`, 6000);
await shot(out, 'd9-option-picked-light-1280');
// Ctrl+Enter with text: the same action, on the other option; Alt+8 with text writes nothing
await openForm('7791');
await send('Input.insertText', { text: 'or the spare' });
const kept = await Bun.file(FILE).text();
await key('8', 'Digit8', 1, 56);
await Bun.sleep(600);
report((await Bun.file(FILE).text()) === kept, 'Alt+8 with text writes nothing');
await key('Enter', 'Enter', 2, 13);
await until(`!document.querySelector('.qa-edit')`, 6000);
file = await Bun.file(FILE).text();
report(/- \(x\) 7791\n\s+> 💬 .*or the spare/.test(file) && /- \( \) 7790/.test(file), 'Ctrl+Enter with text: (x) 7791 with its comment, 7790 unpicked', file.split('\n').slice(6, 13).join(' ⏎ '));
await Bun.write(FILE, ORIGINAL);
finish();
