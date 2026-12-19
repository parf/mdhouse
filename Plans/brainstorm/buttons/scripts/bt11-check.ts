// BT.11 document page. Usage, inside safe-smoke with --rw: bun bt11-check.ts <shots-dir>
import { click, ev, finish, key, open, report, root, shot, tabTo, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const ready = `!!document.querySelector('.doc-actions')`;
const bar = () => ev(`[...document.querySelectorAll('.doc-actions > *')].map(e=>e.matches('.diff-switch')?'Changes'+(e.querySelector('.seg')?' [patch|marked]':''):(e.querySelector('.lbl')&&getComputedStyle(e.querySelector('.lbl')).display!=='none'?e.querySelector('.lbl').textContent:(e.getAttribute('aria-label')||e.querySelector('button')?.getAttribute('aria-label')||e.title))).join(' | ')`);
const FILE = `${root}/bt.md`;
await Bun.write(FILE, (await Bun.file(FILE).text()) + '\nChanged.\n'); // a change, so Changes shows
await open('/repo/bt.md', ready);
await until(`!!document.querySelector('.diff-switch')`, 6000);
let b = await bar();
report(/^Edit \| Open in editor \| (Ask AI \| )?Changes \| Copy link \| More document actions$/.test(b), 'toolbar: ✎ Edit · ↗ Open in editor · (Ask AI) · Changes · Copy link · ⋯', b);
report(!(await ev(`!!document.querySelector('.doc-actions .fav-btn')`)), 'no ★ in the toolbar (the title has it)');
await shot(out, 'bt11-toolbar-light-1280');
// Changes: on → patch | marked; switch; off
await click(`document.querySelector('.diff-switch > button')`);
report(await until(`!!document.querySelector('.diff-switch .seg')`), 'Changes on shows patch | marked');
const on = () => ev(`[...document.querySelectorAll('.diff-switch .seg button')].find(b=>b.getAttribute('aria-pressed')==='true')?.textContent`);
const first = await on();
await click(`[...document.querySelectorAll('.diff-switch .seg button')].find(b=>b.getAttribute('aria-pressed')!=='true')`);
await Bun.sleep(400);
report((await on()) !== first, 'the switch flips patch ↔ marked', [first, await on()]);
await shot(out, 'bt11-changes-light-1280');
await click(`document.querySelector('.diff-switch > button')`);
report(await until(`!document.querySelector('.diff-switch .seg')`), 'Changes again: back to the document');
// ⋯: Width, Mute
await click(`document.querySelector('.doc-set-more')`);
await until(`!!document.querySelector('.pop-menu:popover-open')`);
const items = await ev(`[...document.querySelectorAll('.pop-menu:popover-open button')].map(b=>b.textContent.trim()).join(' | ')`);
report(items === 'Full width | Mute', '⋯: Full width · Mute', items);
await key('Enter', 'Enter', 0, 13, '\r');
report(await until(`document.querySelector('.doc-wrap').classList.contains('full')`), 'Full width from ⋯ by keyboard');
report((await ev(`document.activeElement?.classList.contains('doc-set-more')`)) === true, 'focus back on ⋯');
// keyboard reaches the toolbar in order
await ev(`document.querySelector('.doc-actions > *').focus()`);
const order = [await ev(`document.activeElement.textContent.trim()`)];
for (let i = 0; i < 5; i++) order.push(await tabTo());
report(order[0] === 'Edit' && order.includes('⋯'), 'Tab walks the toolbar from Edit to ⋯', order);
await open('/repo/bt.md', ready, 1280, 900, 'dark');
await shot(out, 'bt11-toolbar-dark-1280');
await open('/repo/bt.md', ready, 760, 900, 'light');
report(await ev(`(()=>{const r=document.querySelector('.doc-actions').getBoundingClientRect();return r.right<=innerWidth+1})()`), '760: the toolbar fits');
await shot(out, 'bt11-toolbar-light-760');
finish();
