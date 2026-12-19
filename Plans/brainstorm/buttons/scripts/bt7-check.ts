// BT.7 (BT-D14, BTQ4, BTQ10): item rows — a visible 💬 Reply on every open item (the only 💬 on a question's row);
// the green ? is status only, Change answer opens the form with the pick kept; plain tags; 🎯 `just doubleclick`
// at 0.4; a double-click, a 🎯 click and Alt+9 each toggle 🎯 once; ❓ n waiting on you first in the strip;
// after a save, the saved line `✓ Saved On this page only` + Next ?; ✎ Edit reply.
// Desktop: inside safe-smoke --rw with CHROME=…/chrome-mouse.sh. Usage: bun bt7-check.ts <shots-dir>
import { click, ev, finish, key, open, report, root, send, shot, until } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const EXTRA = `${root}/bt7.md`;
await Bun.write(
  EXTRA,
  '# Rows\n\n- ⏳ 🟠 R1 waits on the agent\n- 🎫 🟠 R2 a ticket asked\n- ❓ R3 Which port?\n  - (x) 7790\n  - ( ) 7791\n  > 💬 👤a 7790 is free\n',
);
const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const head = (id: string) => `${item(id)}.querySelector(':scope > .head, :scope > details > summary')`;
const targeted = (id: string) => ev(`(${item(id)}?.dataset.k ?? '').split(' ').includes('🎯')`);
const fileTargets = async () => ((await Bun.file(FILE).text()).match(/🎯/g) ?? []).length;
const settle = async (before: string) => {
  await until(`document.querySelector('.md')?.dataset.v !== ${JSON.stringify(before)}`, 1500);
  await Bun.sleep(700);
};
/** A real double-click on `expr`: near its left end, or with `blank` just left of the row's 💬 Reply. */
const dbl = async (expr: string, blank = false) => {
  const p = (await ev(`(()=>{const e=${expr};e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [${blank ? "e.querySelector('.r-btn').getBoundingClientRect().left-6" : 'r.x+Math.min(r.width/2,40)'},r.y+r.height/2]})()`)) as number[];
  for (const n of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: n });
};

await open('/repo/bt.md', ready, 1280, 900);
// 💬 Reply on every open item; a question with options has no second 💬 at its row end
const rows = await ev(`[...document.querySelectorAll('.md li.item')].map(l=>[l.querySelector('.iid')?.textContent, l.querySelector(':scope > .head .r-btn')?.textContent ?? null, !!l.querySelector(':scope > .head .c-btn')])`);
const want = [['Q1', '💬 Reply', false], ['Q2', '💬 Reply', false], ['Q3', '💬 Reply', false], ['Q4', '💬 Reply', false], ['B1', '💬 Reply', false], ['B2', '💬 Reply', false], ['B3', null, false]];
report(JSON.stringify(rows) === JSON.stringify(want), 'every open item ends with 💬 Reply; one 💬 per row; B3 (✅) none', rows);
report(await ev(`[...${item('Q2')}.querySelectorAll('.opts button.c-btn')].length === 2`), 'Q2: each option keeps its own 💬');
await click(`${item('Q2')}.querySelector('.r-btn')`);
report(await until(`!!${item('Q2')}.querySelector('.qa-edit textarea')`, 3000), '💬 Reply on Q2 opens its form');
await key('Escape', 'Escape', 0, 27);
await until(`!document.querySelector('.qa-edit')`, 2000);
// 🎯: `just doubleclick`, 0.4 at rest on a pointer
report((await ev(`${item('Q1')}.querySelector('.tgt').dataset.tip`)) === 'just doubleclick', '🎯 tooltip: just doubleclick');
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
await Bun.sleep(200);
report((await ev(`getComputedStyle(${item('Q1')}.querySelector('.tgt')).opacity`)) === '0.4', '🎯 visible at 0.4 on a pointer', await ev(`getComputedStyle(${item('Q1')}.querySelector('.tgt')).opacity`));
await shot(out, 'bt7-rows-light-1280');

// a double-click toggles 🎯 once: on the row's text, on the glyph, on the row
for (const [what, expr] of [
  ['the text', `${item('Q1')}.querySelector('.h-t')`],
  ['the glyph', `${item('Q4')}.querySelector('.g-btn')`],
  ['the row', head('B2')],
] as const) {
  const id = what === 'the text' ? 'Q1' : what === 'the glyph' ? 'Q4' : 'B2';
  const n0 = await fileTargets();
  let v = await ev(`document.querySelector('.md').dataset.v ?? ''`);
  await dbl(expr, what === 'the row');
  await settle(v);
  report((await targeted(id)) && (await fileTargets()) === n0 + 1 && !(await ev(`!!document.querySelector('.qa-edit')`)), `double-click on ${what} (${id}): 🎯 on, once, no form left open`, [await targeted(id), await fileTargets(), n0]);
  v = await ev(`document.querySelector('.md').dataset.v ?? ''`);
  await dbl(expr, what === 'the row');
  await settle(v);
  report(!(await targeted(id)) && (await fileTargets()) === n0, `double-click again on ${what}: 🎯 off`, [await targeted(id), await fileTargets()]);
}
// the 🎯 button: one click, one toggle
{
  const n0 = await fileTargets();
  await click(`${item('B1')}.querySelector('.tgt')`);
  await until(`(${item('B1')}?.dataset.k ?? '').includes('🎯')`, 3000);
  await Bun.sleep(400);
  report((await fileTargets()) === n0 + 1, '🎯 click: on, once');
  await click(`${item('B1')}.querySelector('.tgt')`);
  await until(`!(${item('B1')}?.dataset.k ?? '').includes('🎯')`, 3000);
  await Bun.sleep(400);
  report((await fileTargets()) === n0, '🎯 click again: off');
}
// Alt+9 in the form: one toggle
{
  const n0 = await fileTargets();
  await click(`${item('Q3')}.querySelector('.r-btn')`);
  await until(`!!document.querySelector('.qa-edit textarea')`, 3000);
  await ev(`document.querySelector('.qa-edit textarea').focus()`);
  await key('9', 'Digit9', 1, 57); // Alt
  await until(`(${item('Q3')}?.dataset.k ?? '').includes('🎯')`, 3000);
  await Bun.sleep(400);
  report((await fileTargets()) === n0 + 1, 'Alt+9: 🎯 on, once', [await fileTargets(), n0]);
  if (await ev(`!!document.querySelector('.qa-edit')`)) {
    await key('Escape', 'Escape', 0, 27);
    await until(`!document.querySelector('.qa-edit')`, 2000);
  }
  await click(`${item('Q3')}.querySelector('.tgt')`);
  await until(`!(${item('Q3')}?.dataset.k ?? '').includes('🎯')`, 3000);
}

// The first chip keeps the explanation available on hover and keyboard focus.
const chips = await ev(`[...document.querySelectorAll('.qa-strip .chip:not(.qa-next-chip)')].map(c=>c.textContent)`);
report(chips[0] === '? 4' && chips[1] === 'All 7', 'strip: ? 4 first, then All 7', chips);
report(await ev(`document.querySelector('.qa-strip .chip').dataset.tip === '4 waiting on you'`), 'question count tooltip');
report(await ev(`document.querySelector('.qa-strip .chip').getAttribute('aria-label') === '4 waiting on you'`), 'accessible count');
await click(`[...document.querySelectorAll('.qa-strip .chip')][0]`);
await Bun.sleep(200);
const shown = await ev(`[...document.querySelectorAll('.md li.item:not(.qa-hide)')].map(l=>l.querySelector('.iid')?.textContent)`);
report(JSON.stringify(shown) === JSON.stringify(['Q1', 'Q2', 'Q3', 'Q4']), 'the filter shows Q1–Q4 only', shown);
await click(`[...document.querySelectorAll('.qa-strip .chip')][0]`);

// one Reply form on a question with options: text, no pick — a reply; the options stay unpicked
await click(`${item('Q2')}.querySelector('.r-btn')`);
await until(`!!document.querySelector('.qa-edit textarea')`, 3000);
await ev(`(()=>{const t=document.querySelector('.qa-edit textarea');t.focus();t.value='either is fine';t.dispatchEvent(new Event('input',{bubbles:true}))})()`);
let v = await ev(`document.querySelector('.md').dataset.v ?? ''`);
await key('Enter', 'Enter', 2, 13);
await until(`!document.querySelector('.qa-edit')`, 4000);
await settle(v);
const saved = await Bun.file(FILE).text();
report(/- ❓ Q2 Which port\?\n {2}- \( \) 7790 🌟\n {2}- \( \) 7791\n {2}> 💬 .*either is fine/.test(saved), 'Q2: a reply without a pick — written, no option picked', saved.split('\n').slice(6, 11));
// the saved line under Q2
const line = await ev(`${item('Q2')}.querySelector('.qa-saved')?.textContent ?? null`);
report(/^✓ Saved On this page onlyNext \? \(\d\)$/.test(line ?? '') && (await ev(`${item('Q2')}.querySelector('.qa-saved-note').title`)) === 'Saved to bt.md · not sent to the AI', 'after a save: ✓ Saved On this page only (tooltip: Saved to bt.md · not sent to the AI) + Next ? (n) under the item', line);
report(!(await ev(`!!document.querySelector('.qa-saved .qa-send')`)), 'Ask AI off in the scratch: no Send in the saved line');
await ev(`${item('Q2')}.scrollIntoView({block:'center'})`);
await shot(out, 'bt7-saved-light-1280');
await click(`${item('Q1')}.querySelector('.r-btn')`);
report(await until(`!document.querySelector('.qa-saved') && !!document.querySelector('.qa-edit')`, 3000), 'the next action takes the saved line away');
await key('Escape', 'Escape', 0, 27);

// tags and Change answer
await open('/repo/bt7.md', ready, 1280, 900);
const tags = await ev(`[...document.querySelectorAll('.md li.item .tag')].map(t=>[t.textContent, getComputedStyle(t).borderTopStyle, t.tagName])`);
report(JSON.stringify(tags) === JSON.stringify([['waiting on agent', 'none', 'SPAN'], ['ticket pending', 'none', 'SPAN']]), 'R1 / R2: plain tags, no button frame', tags);
const g = `${item('R3')}.querySelector('.g-answered')`;
report((await ev(`${g}.getAttribute('role')`)) === null && !(await ev(`${g}.dataset.tip`)), 'the green ? is status only: no button role, no action tooltip', [await ev(`${g}.getAttribute('role')`), await ev(`${g}.dataset.tip`)]);
const before = await Bun.file(EXTRA).text();
await click(g);
await Bun.sleep(500);
report((await Bun.file(EXTRA).text()) === before && !(await ev(`!!document.querySelector('.qa-edit')`)), 'a click on ? changes nothing');
await click(`${item('R3')}.querySelector('.ch-ans')`);
report(await until(`!!document.querySelector('.qa-edit textarea')`, 3000), 'Change answer opens the form');
report((await ev(`document.querySelector('.qa-edit textarea').value`)) === '7790 is free' && /\(x\) 7790/.test(await Bun.file(EXTRA).text()), 'its answer in the field; the pick kept', await ev(`document.querySelector('.qa-edit textarea').value`));
await shot(out, 'bt7-change-light-1280');
await key('Escape', 'Escape', 0, 27);
await until(`!document.querySelector('.qa-edit')`, 2000);
// ✎ Edit reply: visible at the end of the reply, opens its edit form
await ev(`${item('R3')}.querySelector('details').open = true`);
report(await ev(`!!${item('R3')}.querySelector('div.reply .e-btn')?.getBoundingClientRect().width`), '✎ Edit reply shows at the end of the reply');
await click(`${item('R3')}.querySelector('div.reply .e-btn')`);
report(await until(`document.querySelector('.qa-edit textarea')?.value === '7790 is free'`, 3000), '✎ opens the reply in its edit form');
await shot(out, 'bt7-edit-light-1280');
await key('Escape', 'Escape', 0, 27);

await Bun.write(FILE, ORIGINAL);
await Bun.file(EXTRA).delete();
finish();
