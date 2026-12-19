// BT.11 document page. Usage, inside safe-smoke with --rw: bun bt11-check.ts <shots-dir>
// Desktop: inside safe-smoke with CHROME=Plans/brainstorm/buttons/scripts/chrome-mouse.sh. Touch: TOUCH=1 AUDIT=scripts/touch-audit.js CHROME=…/chrome-touch.sh.
import { click, ev, finish, key, open, report, root, send, shot, tabTo, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const ready = `!!document.querySelector('.doc-actions')`;
const bar = () => ev(`[...document.querySelectorAll('.doc-actions > *')].map(e=>e.matches('.diff-switch')?'Changes'+(e.querySelector('.seg')?' [patch|marked]':''):(e.querySelector('.lbl')&&getComputedStyle(e.querySelector('.lbl')).display!=='none'?e.querySelector('.lbl').textContent:(e.getAttribute('aria-label')||e.querySelector('button')?.getAttribute('aria-label')||e.title))).join(' | ')`);
const FILE = `${root}/bt.md`;
if (process.env.TOUCH) {
// touch, without the mouse wrapper (TOUCH=1): the ⋯ menu lists Edit section · Add after heading · Add at end, each ≥44
await open('/repo/bt.md', ready, 1024, 900, 'light', true);
await click(`document.querySelector('.md h2 .heading-more')`);
const tm = await ev(`[...document.querySelector('.md h2').querySelectorAll('.heading-menu .heading-act')].filter(b=>b.getBoundingClientRect().width).map(b=>b.querySelector('.tl')?.textContent+':'+Math.round(b.getBoundingClientRect().height)).join(' | ')`);
report(/^Edit section:4\d \| Add after heading:4\d \| Add at end:4\d$/.test(tm), 'touch ⋯: Edit section · Add after heading · Add at end, ≥44', tm);
await shot(out, 'bt11-heading-touch-1024');
await key('Escape', 'Escape', 0, 27);
await ev(`document.querySelector('.md h2 .heading-more').click()`);
const audit = JSON.parse(await ev(await Bun.file(process.env.AUDIT!).text()));
const ours = (x: string[]) => x.filter((e) => /view-chip|views-btn|new-file|header-anchor|heading-|diff-switch|doc-set-more|pop-menu/.test(e));
report(!ours(audit.small).length && !ours(audit.cut).length && !ours(audit.overlap).length, 'touch audit: the title ★ ▾, # and heading controls — none small, cut or overlapping', [ours(audit.small), ours(audit.cut), ours(audit.overlap)]);
  finish();
}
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
// the title: ★ ▾ — ★ toggles, ▾ holds the views (the page's and, in a folder, the folder's); one About logo
await open('/repo/sub/deep.md', ready);
const head = await ev(`[...document.querySelectorAll('.doc-title .view-chips > button, .doc-title .view-chips > .pop > button')].map(b=>b.getAttribute('aria-label')).join(' | ')`);
report(head === 'Favorite | Views', 'title: ★ Favorite · ▾ Views', head);
report((await ev(`document.querySelectorAll('.crumbs .view-chip:not(.new-file-btn)').length`)) === 0, 'no view chips on the crumbs', await ev(`[...document.querySelectorAll('.crumbs .view-chip')].map(e=>e.outerHTML.slice(0,120))`));
report((await ev(`[...document.querySelectorAll('button.mark')].filter(b=>b.getBoundingClientRect().width>0).length`)) === 1, 'one About logo on screen');
await click(`document.querySelector('.view-chip.fav')`);
report(await until(`document.querySelector('.view-chip.fav').getAttribute('aria-pressed')==='true'`), 'a plain ★ click favorites the page');
await click(`document.querySelector('.views-btn')`);
await until(`!!document.querySelector('.pop-menu:popover-open')`);
const vm = await ev(`[...document.querySelectorAll('.pop-menu:popover-open button')].map(b=>b.textContent.trim()).join(' | ')`);
report(vm === 'This page in view 1 | This page in view 2 | sub/ in view 1 | sub/ in view 2', '▾: this page and its folder, views 1 and 2', vm);
await key('Enter', 'Enter', 0, 13, '\r');
report(await until(`document.querySelector('.views-btn').classList.contains('on')`), 'Enter ticks view 1: ▾ shows it');
report((await ev(`document.activeElement?.classList.contains('views-btn')`)) === true, 'focus back on ▾');
await shot(out, 'bt11-views-light-1280');
await open('/repo/', `!!document.querySelector('.home-head')`);
report((await ev(`[...document.querySelectorAll('button.mark')].filter(b=>b.getBoundingClientRect().width>0).length`)) === 1, 'folder page: one About logo');
// a heading: ✎ · ＋ ▾ (after heading · at end); `#` copies and says "Copied"
await open('/repo/bt.md', ready);
const row = await ev(`[...document.querySelector('.md h2').querySelectorAll('.heading-act')].filter(b=>getComputedStyle(b).display!=='none').map(b=>b.textContent.trim()).join(' | ')`);
report(row === '✎Edit section | ＋ Add ▾', 'heading: ✎ · ＋ Add ▾ (no ↓ ⇊)', row);
await click(`document.querySelector('.md h2 .heading-add-more')`);
const places = await ev(`[...document.querySelector('.md h2').querySelectorAll('.heading-add')].filter(b=>b.getBoundingClientRect().width).map(b=>b.querySelector('.tl').textContent).join(' | ')`);
report(places === 'Add after heading | Add at end', '＋ ▾ shows: after heading · at end', places);
report((await ev(`document.activeElement?.dataset.where`)) === 'below', 'focus on the first place');
await shot(out, 'bt11-add-menu-light-1280');
await click(`document.querySelector('.md h2 .heading-add[data-where=end]')`);
await until(`!!document.querySelector('.add-editor textarea')`);
await ev(`document.querySelector('.add-editor textarea').focus()`);
await send('Input.insertText', { text: 'Fix the bt11 thing' });
await until(`!document.querySelector('.add-kind').disabled`);
const kinds = await ev(`[...document.querySelectorAll('.add-buttons > button')].map(b=>b.getAttribute('aria-label').replace('Add as ','')).join(' | ')`);
report(kinds === 'text | question | tip | quote | high issue | medium issue | low issue | More | Cancel', 'tabs: ¶ ? 💡 ❝ 🔴 🟠 ⚪ ⋯ More · Esc; no 👤 box', kinds);
report(await ev(`(()=>{const p=document.createElement('span');p.style.color='var(--qa-question)';document.querySelector('.md').append(p);const c=getComputedStyle(p).color;p.remove();return getComputedStyle(document.querySelector('.add-kind[data-kind=question] .qa-mark')).color===c})()`), 'Question shows an amber ? (--qa-question)');
report((await ev(`document.querySelector('.add-kind[data-kind=question]').textContent.trim()`)) === '? Question', 'the tab reads "? Question" — no ❓ emoji', await ev(`document.querySelector('.add-kind[data-kind=question]').textContent.trim()`));
await click(`document.querySelector('.add-editor .more-toggle')`);
await until(`!document.querySelector('.add-editor .more-row').hidden`);
const more = await ev(`[...document.querySelectorAll('.add-editor .more-row > *')].map(b=>b.textContent.trim()).join(' | ')`);
report(/^!\? Disagreement \| 💬 Answer( \| ↗ Open in editor E)?$/.test(more), '⋯ More: a second row — !? Disagreement · 💬 Answer (· ↗ Open in editor)', more);
report(await ev(`document.querySelector('.add-editor .more-row').getBoundingClientRect().top >= document.querySelector('.add-editor .add-buttons').getBoundingClientRect().bottom - 1`), 'the second row sits under the tabs');
await shot(out, 'bt11-add-kinds-light-1280');
await click(`document.querySelector('.add-kind[data-kind=issue-high]')`);
report(await until(`!document.querySelector('.add-editor')`, 6000), 'Add as 🔴 issue closes the form');
const file = await Bun.file(FILE).text();
report(/\n- 🔴 Fix the bt11 thing\n/.test(file), 'the file has "- 🔴 Fix the bt11 thing"');
await until(`!!document.querySelector('.md h2 .header-anchor')`);
await click(`document.querySelector('.md h2 .header-anchor')`);
report(await until(`document.querySelector('.md h2 .header-anchor').hasAttribute('data-copied')`), '`#`: "Copied" shows');
report((await ev(`location.hash`)) === (await ev(`'#'+document.querySelector('.md h2').id`)), '`#`: the address has the heading');
await shot(out, 'bt11-copied-light-1280');
report(await until(`!document.querySelector('.md h2 .header-anchor').hasAttribute('data-copied')`, 3000), '"Copied" goes after a moment');
await open('/repo/bt.md', ready, 1280, 900, 'dark');
await shot(out, 'bt11-toolbar-dark-1280');
await open('/repo/bt.md', ready, 760, 900, 'light');
report(await ev(`(()=>{const r=document.querySelector('.doc-actions').getBoundingClientRect();return r.right<=innerWidth+1})()`), '760: the toolbar fits');
await shot(out, 'bt11-toolbar-light-760');
finish();
