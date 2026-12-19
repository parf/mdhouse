// BT.6a (BT-D11 / D12, BTQ15): the Q&A form — the mic inside the field at the bottom right; rounded tabs hanging
// from the field's bottom edge, at the left 💬 Ctrl ↵ · ✕ Dismiss · 🔍 Elaborate · ⋯ More, Esc at the right edge;
// More opens a second row;
// the Reply tooltip on hover and on focus names Ctrl+Shift+Enter; signing is in Settings.
// Desktop: inside safe-smoke --rw with CHROME=…/chrome-mouse.sh. Usage: bun bt6a-check.ts <shots-dir>
import { ev, finish, key, open, report, root, send, shot, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const openQ2 = async () => {
  await ev(`${item('Q2')}.querySelector('span.g-btn').click()`);
  await until(`!!document.querySelector('.qa-edit textarea')`);
  await ev(`document.querySelector('.qa-edit').scrollIntoView({block:'center'})`);
  await Bun.sleep(150);
};
const geo = `(()=>{const r=(s)=>document.querySelector(s).getBoundingClientRect();const t=r('.qa-edit textarea'),b=r('.qa-edit .bar'),s=r('.qa-edit .bar .save'),c=r('.qa-edit .bar .cancel'),m=r('.qa-edit .voice-btn');return {tl:t.left,tr:t.right,tb:t.bottom,bl:b.left,sl:s.left,ct:c.top,cr:c.right,st:s.top,mr:m.right,mb:m.bottom,ml:m.left}})()`;

for (const w of [1280, 1700]) {
  await open('/repo/bt.md', ready, w, 900);
  await openQ2();
  const g = await ev(geo);
  report(Math.abs(g.sl - g.tl) < 2, `${w}: 💬 starts at the field's left edge (BT-D11)`, g);
  report(Math.abs(g.cr - g.tr) < 2 && Math.abs(g.ct - g.st) < 4, `${w}: Esc at the right edge, on the same row`, g);
  report(g.mr <= g.tr - 12 && g.mb <= g.tb && g.ml > g.tl + (g.tr - g.tl) / 2, `${w}: the mic inside the field at the bottom right, clear of the resize handle`, g);
  report(await ev(`parseFloat(getComputedStyle(document.querySelector('.qa-edit textarea')).paddingRight) >= document.querySelector('.qa-edit textarea').getBoundingClientRect().right - document.querySelector('.qa-edit .voice-btn').getBoundingClientRect().left`), `${w}: the text keeps clear of the mic`);
  await shot(out, `bt6a-form-light-${w}`);
}
// BT-D12 rounded tabs: flush to the field's bottom edge, no top border, rounded lower corners, 3px gaps, 12px labels
const tabs = `(()=>{const t=document.querySelector('.qa-edit textarea'),bs=[...document.querySelectorAll('.qa-edit .bar.qa-tabs > button')],c=getComputedStyle(bs[1]),ts=getComputedStyle(t),s=getComputedStyle(bs[0]);
  return {flush:bs.every(b=>Math.abs(b.getBoundingClientRect().top-t.getBoundingClientRect().bottom)<1.5),top:c.borderTopWidth,bl:c.borderBottomLeftRadius,tl:c.borderTopLeftRadius,
  gap:Math.round(bs[2].getBoundingClientRect().left-bs[1].getBoundingClientRect().right),font:c.fontSize,field:ts.borderBottomLeftRadius,blue:s.backgroundColor}})()`;
const accent = await ev(`(()=>{const p=document.createElement('i');p.style.color='var(--accent)';document.body.append(p);const c=getComputedStyle(p).color;p.remove();return c})()`);
for (const scheme of ['light', 'dark']) {
  await open('/repo/bt.md', ready, 1280, 900, scheme);
  await openQ2();
  const k = await ev(tabs);
  report(k.flush && k.top === '0px' && k.bl === '7px' && k.tl === '0px' && k.gap === 3 && k.font === '12px' && k.field === '0px', `${scheme}: tabs flush under the field — no top border, 7px lower corners, 3px gaps, 12px; the field's lower corners square`, k);
  if (scheme === 'light') report(k.blue === accent, '💬 is blue (accent)', [k.blue, accent]);
  await shot(out, `bt6a-tabs-${scheme}-1280`);
}
// the Reply tooltip: on hover, and on keyboard focus
const tip = `getComputedStyle(document.querySelector('.qa-edit .bar .save'), '::after').content`;
const want = /^"Reply · Ctrl\+Enter · Reply and next · Ctrl\+Shift\+Enter"$/;
report((await ev(`document.querySelector('.qa-edit .bar .save').dataset.tip`)) === 'Reply — write your answer', 'empty, on a question without 💡: Reply is off and says what to write (BT-D21)');
await ev(`document.querySelector('.qa-edit textarea').focus()`);
await send('Input.insertText', { text: 'x' });
await key('Tab', 'Tab', 0, 9); // the mic
await key('Tab', 'Tab', 0, 9); // 💬
report((await ev(`document.activeElement?.classList.contains('save')`)) === true, 'Tab from the field: the mic, then 💬');
report(want.test(await ev(tip)), 'on focus: the tooltip says Reply · Ctrl+Enter · Reply and next · Ctrl+Shift+Enter', await ev(tip));
await shot(out, 'bt6a-tip-focus-light-1700');
await ev(`document.activeElement.blur()`);
const c = await ev(`(()=>{const r=document.querySelector('.qa-edit .bar .save').getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c[0], y: c[1] });
await Bun.sleep(150);
report(want.test(await ev(tip)), 'on hover: the same tooltip', await ev(tip));
await shot(out, 'bt6a-tip-hover-light-1700');
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
await ev(`document.querySelector('.qa-edit textarea').focus()`);
await key('Backspace', 'Backspace', 0, 8);
// More: a second row under the first
await ev(`document.querySelector('.qa-edit .bar .more-toggle').click()`);
await Bun.sleep(150);
const rows = await ev(`(()=>{const a=document.querySelector('.qa-edit .bar:not(.more-row)').getBoundingClientRect(),b=document.querySelector('.qa-edit .more-row').getBoundingClientRect();return [b.top>=a.bottom-1, [...document.querySelectorAll('.qa-edit .more-row button')].map(x=>x.textContent.trim()).join(' · ')]})()`);
report(rows[0] && rows[1] === '🎫 Ticket3 · ⏸️ Defer4', '⋯ More (BTQ15): a second row in place — 🎫 Ticket 3 · ⏸️ Defer 4', rows);
await shot(out, 'bt6a-more-light-1700');
// a wrapped row (narrow): Esc stays at the right edge
await open('/repo/bt.md', ready, 480, 900);
await openQ2();
const n = await ev(geo);
report(Math.abs(n.cr - n.tr) < 2, '480: Esc stays at the right edge', n);
await shot(out, 'bt6a-form-light-480');
for (const scheme of ['light', 'dark']) {
  await open('/repo/bt.md', ready, 390, 844, scheme);
  await openQ2();
  const g = await ev(geo);
  const k = await ev(tabs);
  report(k.flush && Math.abs(g.cr - g.tr) < 2 && Math.abs(g.ct - g.st) < 4, `390 ${scheme}: one row of tabs, flush; Esc at the right edge`, [k, g]);
  report((await ev(`document.querySelector('.qa-edit .bar .more-toggle').textContent.trim()`)) === '⋯ More' && (await ev(`document.querySelector('.qa-edit .bar .more-toggle .lbl').getBoundingClientRect().width`)) === 0, `390 ${scheme}: More shows as ⋯ (its name stays More)`);
  report((await ev(`[...document.querySelectorAll('.qa-edit .bar.qa-tabs > button')].map(b=>b.getBoundingClientRect().width).every(w=>w>=24)`)) && (await ev(`document.querySelector('.qa-edit .bar.qa-tabs').scrollWidth <= document.querySelector('.qa-edit .bar.qa-tabs').clientWidth`)), `390 ${scheme}: no tab is cut`);
  await shot(out, `bt6a-tabs-${scheme}-390`);
}
// signing: Settings → Sign my replies; a reply then starts with 👤name
await open('/settings?tab=instance', `!!document.querySelector('.settings-option')`);
const box = `[...document.querySelectorAll('.settings-option label')].find(l=>l.textContent.includes('Sign my replies'))?.querySelector('input')`;
report(await ev(`!!${box}`), 'Settings → Instance → Personal: Sign my replies');
await shot(out, 'bt6a-settings-sign-light');
await ev(`${box}.click()`);
report((await ev(`localStorage.getItem('mdhouse.qa.sign')`)) === '1', 'ticked: remembered in this browser');
await open('/repo/bt.md', ready);
report(!(await ev(`(${item('Q2')}.querySelector('span.g-btn').click(), !!document.querySelector('.qa-edit .sign, .qa-edit input[type=checkbox]'))`)), 'no sign box in the form');
await until(`!!document.querySelector('.qa-edit textarea')`);
await ev(`document.querySelector('.qa-edit textarea').focus()`);
await send('Input.insertText', { text: 'port 7790' });
await key('Enter', 'Enter', 2, 13);
await until(`!document.querySelector('.qa-edit')`, 6000);
const file = await Bun.file(FILE).text();
report(/Q2 Which port\?[\s\S]*> 💬 👤\S+ port 7790/.test(file), 'the reply is signed 👤name', file.split('\n').slice(6, 11).join(' ⏎ '));
await Bun.write(FILE, ORIGINAL);
finish();
