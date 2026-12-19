// BT.9 head tabs. Usage, inside safe-smoke with --rw: bun bt9-check.ts <shots-dir>
import { click, ev, finish, key, open, report, root, shot, tabTo, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const tabs = (sel: string) => ev(`[...document.querySelectorAll('${sel}')].filter(e=>e.getBoundingClientRect().width>0).map(e=>e.textContent.trim()).join(' | ')`);
const docReady = `!!document.querySelector('.doc-title-row .doc-head-tabs')`;

await open('/repo/bt.md', docReady);
let row = await tabs('.doc-title-row .doc-head-tabs > a, .doc-title-row .doc-head-tabs > .head-more > button');
report(row === 'Changes | Flows | ⋯', 'document head: Changes · Flows · ⋯ (clean tree: no n)', row);
report(!(await ev(`document.body.innerText.includes('Project ▾')`)), 'no Project ▾');
// a changed file: Changes n
await Bun.write(`${root}/bt.md`, (await Bun.file(`${root}/bt.md`).text()) + '\nA change.\n');
report(await until(`document.querySelector('.doc-head-tabs > a .n')?.textContent === '1'`, 8000), 'Changes 1 after a file changes', await tabs('.doc-head-tabs > a'));
report((await ev(`document.querySelector('.doc-head-tabs > a .n').closest('a').getAttribute('href')`)) === '/repo/?git=changes', 'Changes links to the Changes tab');
report((await ev(`document.querySelector('.doc-head-tabs > a.flow-tab').getAttribute('href')`))?.includes('?flow'), 'Flows links to the Flows page');
await shot(out, 'bt9-doc-light-1280');
// ⋯ by mouse
await click(`document.querySelector('.head-more-btn')`);
await until(`!!document.querySelector('.head-more-menu')`);
let menu = await tabs('.head-more-menu > a');
report(menu === 'Recent | Mine | Commits | Tracked', '⋯ holds Recent · Mine · Commits · Tracked', menu);
await shot(out, 'bt9-more-light-1280');
await key('Escape', 'Escape', 0, 27);
report(await until(`!document.querySelector('.head-more-menu')`), 'Esc closes ⋯');
// ⋯ by keyboard: focus Flows, Tab to ⋯, Enter, Tab into the menu, Enter follows
await ev(`document.querySelector('.doc-head-tabs > a.flow-tab').focus()`);
report((await tabTo()) === '⋯', 'Tab reaches ⋯');
await key('Enter', 'Enter', 0, 13, '\r');
report(await until(`!!document.querySelector('.head-more-menu')`), 'Enter opens ⋯');
const first = await tabTo();
report(first === 'Recent', 'Tab moves into the menu', first);
await key('Escape', 'Escape', 0, 27);
report((await until(`!document.querySelector('.head-more-menu')`)) && (await ev(`document.activeElement?.classList.contains('head-more-btn')`)), 'Esc closes ⋯ and focus returns to it');
await click(`document.querySelector('.head-more-btn')`);
await until(`!!document.querySelector('.head-more-menu')`);
await click(`[...document.querySelectorAll('.head-more-menu > a')].find(a=>a.textContent.trim()==='Tracked')`);
report(await until(`location.search === '?git=files'`), 'Tracked opens ?git=files', await ev('location.href'));
// the folder page
await until(`!!document.querySelector('.home-head .head-tabs')`);
await Bun.sleep(300);
row = await tabs('.home-head .head-tabs > *');
report(row === 'GIT | Recent | Mine | Changes | Commits | Tracked | Flows', 'folder head: GIT mark · Recent · Mine · Changes · Commits · Tracked · Flows', row);
report((await ev(`document.querySelector('.home-head .git-mark').tagName`)) === 'SPAN', 'GIT is a mark, not a link');
report((await ev(`[...document.querySelectorAll('.home-head .head-tabs > a')].find(a=>a.getAttribute('aria-selected')==='true')?.textContent.trim()`)) === 'Tracked', 'Tracked is the open tab');
await shot(out, 'bt9-folder-light-1280');
// dark, and the narrow desktop
await open('/repo/bt.md', docReady, 1280, 900, 'dark');
await shot(out, 'bt9-doc-dark-1280');
await open('/repo/bt.md', docReady, 760, 900, 'light');
report((await ev(`(()=>{const r=document.querySelector('.doc-head-tabs').getBoundingClientRect();return r.right<=innerWidth+1})()`)), '760: the head tabs fit the width');
await shot(out, 'bt9-doc-light-760');
await open('/repo/', `!!document.querySelector('.home-head .head-tabs')`, 760, 900, 'light');
await shot(out, 'bt9-folder-light-760');
finish();
