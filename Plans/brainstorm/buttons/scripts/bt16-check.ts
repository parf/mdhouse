// BT.16: Settings — the Allow editing switch, Save project; About — the added shortcuts.
// Inside safe-smoke --rw (the scratch project is unsaved). Usage: bun bt16-check.ts <shots-dir>
import { click, ev, finish, key, open, report, shot, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const sw = `document.querySelector('.project-mode[role=switch]')`;
for (const [w, scheme] of [[1280, 'light'], [1280, 'dark'], [390, 'light']] as const) {
  await open('/settings?project=repo', `!!${sw}`, w, 900, scheme, w < 500);
  const s = await ev(`(() => { const b = ${sw}; return [b.textContent.trim(), b.getAttribute('aria-checked'), b.disabled]; })()`);
  report(s[0] === 'Allow editing' && s[1] === 'true' && s[2] === false, `${w} ${scheme}: Allow editing switch, on`, s);
  const save = await ev(`(() => { const b = document.querySelector('.project-save'); return b && [b.textContent.trim(), b.parentElement.textContent.trim()]; })()`);
  report(save?.[0] === 'Save project' && String(save?.[1]).includes('unsaved — served until mdhouse stops'), `${w} ${scheme}: Save project`, save);
  report((await ev(`document.body.innerText.includes('[RW]') || document.body.innerText.includes('[unsaved]')`)) === false, `${w} ${scheme}: no [RW] / [unsaved]`);
  await shot(out, `bt16-settings-${scheme}-${w}`);
}
await open('/settings?project=repo', `!!${sw}`, 1280, 900);
await ev(`(window.confirm = () => true, 1)`); // the switch confirms first
await click(sw);
report(await until(`${sw}.getAttribute('aria-checked') === 'false'`, 5000), 'switch off: read-only');
await shot(out, 'bt16-switch-off-light-1280');
await click(sw);
report(await until(`${sw}.getAttribute('aria-checked') === 'true'`, 5000), 'switch on again');
await open('/repo/notes.md', `!!document.querySelector('.md')`, 1280, 900);
await key('?', 'Slash', 8, 191, '?');
await until(`!!document.querySelector('.shortcuts-table')`, 4000);
const rows = await ev(`[...document.querySelectorAll('.shortcuts-table td:first-child')].map(t => t.textContent.trim())`);
report(['Alt+1…Alt+9', 'Ctrl+Shift+Space', 'Ctrl+S / ⌘S'].every((k) => rows.includes(k)), 'About: Alt+1…9, Ctrl+Shift+Space, Ctrl+S', rows);
await shot(out, 'bt16-about-light-1280');
finish();
