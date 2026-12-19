// BT.10 ⋯ File actions on tree rows. Usage, inside safe-smoke with --rw: bun bt10-check.ts <shots-dir>
import { click, ev, finish, key, open, report, shot, tabTo, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const ready = `!!document.querySelector('.tree .row.file .file-more')`;
const row = (name: string) => `[...document.querySelectorAll('.tree .row.file')].find(r=>r.querySelector('.label')?.textContent===${JSON.stringify(name)})`;
const more = (name: string) => `${row(name)}?.querySelector('.file-more')`;
const opacity = (expr: string) => ev(`+getComputedStyle(${expr}).opacity`);
const menuItems = `[...document.querySelectorAll('.file-menu:popover-open button')].map(b=>b.textContent.trim()).join(' | ')`;
const menuOpen = `!!document.querySelector('.file-menu:popover-open')`;

await open('/repo/bt.md', ready);
report((await opacity(more('bt'))) === 1, 'the current row shows ⋯');
report((await opacity(more('notes'))) === 0, 'another row keeps ⋯ faint until hover or focus');
report((await ev(`${more('notes')}.getAttribute('aria-label')`)) === 'File actions: notes', 'its name: File actions: notes');
// mouse
await click(more('notes'));
report(await until(menuOpen), '⋯ opens the menu');
report((await ev(menuItems)) === 'Favorite | Mute', 'menu: Favorite · Mute', await ev(menuItems));
report((await ev(`location.pathname`)) === '/repo/bt.md', 'opening it does not follow the row link');
report(await ev(`(()=>{const r=document.querySelector('.file-menu:popover-open').getBoundingClientRect();return r.bottom<=innerHeight&&r.left>=0})()`), 'the menu is inside the window');
await shot(out, 'bt10-menu-light-1280');
await click(`[...document.querySelectorAll('.file-menu:popover-open button')].find(b=>b.textContent.includes('Favorite'))`);
report(await until(`!${menuOpen}`), 'a pick closes the menu');
report(await until(`${row('notes')}?.classList.contains('fav')`, 5000), 'Favorite marks the row ★');
report((await ev(`location.pathname`)) === '/repo/bt.md', 'the pick does not follow the row link');
// keyboard: the row link, Tab to ⋯, Enter, ↓, Enter
await ev(`${row('notes')}.focus()`);
const t = await tabTo();
report(t === '⋯' && (await opacity(`document.activeElement`)) === 1, 'Tab from the row reaches a visible ⋯', t);
await key('Enter', 'Enter', 0, 13, '\r');
report(await until(menuOpen), 'Enter opens the menu');
report((await ev(`document.activeElement?.textContent.trim()`)) === 'Unfavorite', 'focus on the first item, now Unfavorite', await ev(`document.activeElement?.textContent.trim()`));
await key('ArrowDown', 'ArrowDown', 0, 40);
report((await ev(`document.activeElement?.textContent.trim()`)) === 'Mute', '↓ moves to Mute');
await key('Enter', 'Enter', 0, 13, '\r');
report(await until(`${row('notes')}?.classList.contains('muted')`, 5000), 'Enter on Mute mutes the row');
report((await ev(`document.activeElement?.classList.contains('file-more')`)) === true, 'focus back on ⋯ after a pick');
await key('Enter', 'Enter', 0, 13, '\r');
await until(menuOpen);
await key('Escape', 'Escape', 0, 27);
report((await until(`!${menuOpen}`)) && (await ev(`document.activeElement?.classList.contains('file-more')`)), 'Esc closes, focus back on ⋯');
// dark
await open('/repo/bt.md', ready, 1280, 900, 'dark');
await click(more('notes'));
await until(menuOpen);
await shot(out, 'bt10-menu-dark-1280');
// touch, a tablet with the sidebar: ⋯ always there, 44px
await open('/repo/bt.md', ready, 1024, 768, 'light', true);
report(await ev(`matchMedia('(pointer: coarse)').matches`), 'touch: pointer: coarse');
report((await opacity(more('notes'))) === 1, 'touch: ⋯ shows on every row');
const box = (expr: string) => ev(`(()=>{const r=(${expr}).getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})()`);
const b = (await box(more('notes'))) as number[];
report(b[0]! >= 44 && b[1]! >= 44, 'touch: ⋯ is ≥44×44', b);
await click(more('notes'));
await until(menuOpen);
const items = (await ev(`[...document.querySelectorAll('.file-menu:popover-open button')].map(e=>Math.round(e.getBoundingClientRect().height))`)) as number[];
report(items.every((h) => h >= 44), 'touch: menu items ≥44px tall', items);
await shot(out, 'bt10-menu-touch-1024');
if (process.env.AUDIT) {
  const audit = JSON.parse(await ev(await Bun.file(process.env.AUDIT).text()));
  const ours = (x: string[]) => x.filter((e) => /file-more|file-menu|head-more|row file/.test(e));
  report(!ours(audit.small).length && !ours(audit.cut).length && !ours(audit.overlap).length, 'touch-audit: no small, cut or overlapping ⋯ / menu / row target', audit);
  console.log('info touch-audit (all): ' + JSON.stringify(audit.small));
}
finish();
