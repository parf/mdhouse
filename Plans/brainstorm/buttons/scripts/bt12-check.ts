// BT.12 sidebar and search. Desktop: inside safe-smoke --rw with CHROME=Plans/brainstorm/buttons/scripts/chrome-mouse.sh.
// Touch: TOUCH=1 AUDIT=scripts/touch-audit.js CHROME=…/chrome-touch.sh. Usage: bun bt12-check.ts <shots-dir>
import { click, ev, finish, key, open, report, shot, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const ready = `!!document.querySelector('.sidebar .tabs')`;
const setSidebar = (s: string) => ev(`localStorage.setItem('mdhouse.sidebar', ${JSON.stringify(JSON.stringify(s))})`);
const path = () => ev(`location.pathname + location.search`);

if (process.env.TOUCH) {
  await open('/repo/bt.md', ready, 1024, 900, 'light', true);
  await setSidebar('open');
  await open('/repo/bt.md', ready, 1024, 900, 'light', true);
  const audit = JSON.parse(await ev(await Bun.file(process.env.AUDIT!).text()));
  const ours = (x: string[]) => x.filter((e) => /kind-flip|dir-toggle|badge\.count|home-link|scope-opt|icon-btn|\.md|"All"/.test(e));
  report(!ours(audit.small).length && !ours(audit.cut).length && !ours(audit.overlap).length, 'touch audit: .md | All, folder row and count, project name, scope, gear — none small, cut or overlapping', [ours(audit.small), ours(audit.cut), ours(audit.overlap)]);
  await shot(out, 'bt12-sidebar-touch-1024');
  finish();
}
await open('/repo/bt.md', ready);
await setSidebar('open');
await open('/repo/bt.md', ready);
const tabs = await ev(`[...document.querySelectorAll('.sidebar .tabs > button:not(.view-tab)')].map(b=>b.textContent.trim()).join(' · ')`);
report(tabs === 'Files · Recent · Mine · Favorites', 'sidebar tabs: Files · Recent · Mine · Favorites', tabs);
const scope = await ev(`[...document.querySelectorAll('.sidebar .scope-switch button')].map(b=>b.textContent.trim()).join(' | ')`);
report(scope === 'Files | Index', 'search scope: Files | Index', scope);
const acts = await ev(`[...document.querySelectorAll('.root-switch select optgroup option')].map(o=>o.textContent.trim()).join(' | ')`);
report(acts === '＋ Add project…', 'project chooser: ＋ Add project… only (Create goes)', acts);
// .md | All
const kindSw = `document.querySelector('.sidebar .side-kind')`;
report((await ev(`[...${kindSw}.querySelectorAll('button')].map(b=>b.textContent.trim()+(b.getAttribute('aria-pressed')==='true'?'*':'')).join(' | ')`)) === '.md* | All', '.md | All switch, .md on');
report(!(await ev(`[...document.querySelectorAll('.sidebar .row.file .label')].some(l=>l.textContent==='notes.txt')`)), '.md: no notes.txt in the tree');
await click(`[...${kindSw}.querySelectorAll('button')].at(-1)`);
report(await until(`[...document.querySelectorAll('.sidebar .row.file .label')].some(l=>l.textContent==='notes.txt')`, 5000), 'All: notes.txt shows');
await shot(out, 'bt12-sidebar-light-1280');
await click(`${kindSw}.querySelector('button')`);
// the folder count is a link to the folder page; the project name a link to /
const count = `document.querySelector('.sidebar .row.dir[data-dir="sub"] a.badge.count')`;
report((await ev(`${count}?.getAttribute('href')`)) === '/repo/sub/', 'tree: the folder count is <a href="/repo/sub/">', await ev(`${count}?.getAttribute('href')`));
await click(count);
report(await until(`location.pathname === '/repo/sub/'`, 5000), 'a click on the count opens the folder page', await path());
report((await ev(`document.querySelector('.sidebar a.home-link')?.getAttribute('href')`)) === '/', 'sidebar: the project name is <a href="/">');
// a click on the row toggles the folder; its button too
const expanded = () => ev(`document.querySelector('.sidebar .row.dir[data-dir="sub"] .dir-toggle').getAttribute('aria-expanded')`);
const was = await expanded();
await click(`document.querySelector('.sidebar .row.dir[data-dir="sub"] .dir-toggle')`);
report((await until(`document.querySelector('.sidebar .row.dir[data-dir="sub"] .dir-toggle').getAttribute('aria-expanded') !== ${JSON.stringify(was)}`)), 'the folder row still toggles');
// DirPage subfolder: a link
await open('/repo/', `!!document.querySelector('.dir-table')`);
const sub = await ev(`document.querySelector('.dir-table a.dir-link')?.getAttribute('href')`);
report(sub === '/repo/sub/', 'folder page: the subfolder is <a href>', sub);
// gear: a link; Close returns to the page before Settings; a direct landing closes to /
await open('/repo/bt.md', ready);
const gear = `[...document.querySelectorAll('a.icon-btn')].find(a=>/Settings/.test(a.getAttribute('aria-label')))`;
report((await ev(`${gear}?.getAttribute('href')`)) === '/settings', 'gear: <a href="/settings">');
await click(gear);
await until(`location.pathname === '/settings'`, 5000);
const closeHref = await ev(`[...document.querySelectorAll('a.icon-btn')].find(a=>a.getAttribute('aria-label')==='Close settings')?.getAttribute('href')`);
report(closeHref === '/repo/bt.md', 'Close settings goes back to /repo/bt.md', closeHref);
await click(`[...document.querySelectorAll('a.icon-btn')].find(a=>a.getAttribute('aria-label')==='Close settings')`);
report(await until(`location.pathname === '/repo/bt.md'`, 5000), 'Close: back on the document', await path());
await open('/settings', `!!document.querySelector('.settings')`);
report((await ev(`[...document.querySelectorAll('a.icon-btn')].find(a=>a.getAttribute('aria-label')==='Close settings')?.getAttribute('href')`)) === '/', 'Settings as the first page: Close goes to /');
// compact: Search opens the sidebar and focuses the field
await setSidebar('compact');
await open('/repo/bt.md', ready);
await click(`document.querySelector('.sidebar .side-head button[aria-label=Search]')`);
report(await until(`document.querySelector('.sidebar').classList.contains('open') && document.activeElement?.matches('[data-search-input]')`, 3000), 'compact Search: the sidebar opens, the field has focus');
await key('Escape', 'Escape', 0, 27);
await open('/repo/bt.md', ready, 1280, 900, 'dark');
await shot(out, 'bt12-sidebar-dark-1280');
finish();
