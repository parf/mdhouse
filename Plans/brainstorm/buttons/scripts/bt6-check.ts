// BT.6 browser check (BT-D2 / BT-D3 form), run inside safe-smoke with --rw (MDH_URL, MDH_ROOT, CDP_PORT; AUDIT = scripts/touch-audit.js). Usage: bun bt6-check.ts <shots-dir> rw
const [outDir = '.', mode = 'rw'] = process.argv.slice(2);
const base = process.env.MDH_URL!;
if (new URL(base).port === '7777') throw new Error('refusing :7777');
const cdp = `http://127.0.0.1:${process.env.CDP_PORT}`;
const tab = await (await fetch(`${cdp}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data as string);
  if (m.id && pending.has(m.id)) pending.get(m.id)!(m.result ?? m.error);
};
const send = (method: string, params: object = {}) => new Promise<any>((r) => (pending.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
const ev = async (expr: string) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) throw new Error(`${expr}: ${r.exceptionDetails.exception?.description}`);
  return r?.result?.value;
};
const until = async (expr: string, ms = 5000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(expr)) return true;
    await Bun.sleep(100);
  }
  return false;
};
const key = async (k: string, code: string, modifiers = 0, keyCode = 0) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers, windowsVirtualKeyCode: keyCode });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers, windowsVirtualKeyCode: keyCode });
};
const typeText = (t: string) => send('Input.insertText', { text: t });
const shot = async (name: string) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  await Bun.write(`${outDir}/${name}.png`, Buffer.from(r.data, 'base64'));
};
let failed = 0;
const report = (ok: boolean, what: string, got?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${ok || got === undefined ? '' : ` — got ${JSON.stringify(got)}`}`);
};
const open = async (w: number, h: number, scheme: string, touch = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 0 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  await send('Page.navigate', { url: `${base}/repo/bt.md` });
  await until(`!!document.querySelector('.md li.item')`, 10000);
  await Bun.sleep(300);
};
const formItem = `document.querySelector('.qa-edit')?.closest('li.item')?.querySelector('.iid')?.textContent`;
/** Runs `expr`, then waits for a form on an item other than the one open before. */
const opens = async (expr: string) => {
  const before = await ev(`${formItem} ?? ''`);
  await ev(expr);
  await until(`(${formItem} ?? '') !== '' && (${formItem} ?? '') !== ${JSON.stringify(before)}`);
  await Bun.sleep(150);
  return ev(formItem);
};
const stripNext = `document.querySelector('.qa-strip .qa-next-chip')`;

// ── BT.6: the form under BT-D2 / BT-D3 ──
const FILE = `${process.env.MDH_ROOT}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const fileText = () => Bun.file(FILE).text();
const reset = async (w = 1280, h = 900, scheme = 'light', touch = false) => {
  await Bun.write(FILE, ORIGINAL);
  await Bun.sleep(400);
  await open(w, h, scheme, touch);
};
const itemSel = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const visibleBar = `[...document.querySelectorAll('.qa-edit .bar button, .qa-edit .bar label')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.textContent.trim()).join(' | ')`;
const lineOf = async (id: string) => (await fileText()).split('\n').find((l) => l.includes(` ${id} `)) ?? '';
const after = async (id: string) => { const t = (await fileText()).split('\n'); const i = t.findIndex((l) => l.includes(` ${id} `)); return t.slice(i, i + 4).join('\n'); };

await reset();
// the question form
let got = await opens(`${itemSel('Q2')}.querySelector('span.g-btn').click()`);
report(got === 'Q2', 'glyph opens Q2', got);
let bar = await ev(visibleBar);
report(bar === '💬 Ctrl ↵ | ✕ Dismiss1 | 🔍 Elaborate2 | ⋯ More | Esc', 'question form (BT-D12), More closed: 💬 · ✕ Dismiss · Elaborate · ⋯ More · Esc; the mic in the field', bar);
report(await ev(`document.querySelector('.qa-edit .bar').getBoundingClientRect().left - document.querySelector('.qa-edit textarea').getBoundingClientRect().left < 2`), 'BT-D11: the row starts at the field\'s left edge');
report(await ev(`(()=>{const p=document.createElement('span');p.style.color='var(--danger)';document.body.append(p);const c=getComputedStyle(p).color;p.remove();return getComputedStyle(document.querySelector('.qa-edit .bar button.dismiss')).color===c})()`), '✕ Dismiss is red (--danger)');
report(!(await ev(`!!document.querySelector('.qa-edit .sign, .qa-edit input[type=checkbox]')`)), 'no sign box in the form (Settings has it)');
report((await ev(`document.querySelector('.qa-edit .bar .save').disabled`)) === true, 'empty Reply is off for a question without 💡 (BT-D21)');
await shot('bt6-question-light-1280');
// keyboard: Tab from the textarea reaches every action, More opens in place, the next Tab lands on Ticket
const tabTo = async () => { await key('Tab', 'Tab', 0, 9); return ev(`document.activeElement?.textContent?.trim()`); };
const order: string[] = [];
for (let i = 0; i < 3; i++) order.push(await tabTo() || ((await ev(`document.activeElement?.matches('.voice-btn')`)) ? 'mic' : '?'));
report(order.join(' | ') === 'mic | ✕ Dismiss1 | 🔍 Elaborate2', 'Tab: the mic in the field → Dismiss → Elaborate (an empty Reply is off, BT-D21)', order);
report(await ev(`(()=>{const t=document.querySelector('.qa-edit textarea').getBoundingClientRect(), m=document.querySelector('.qa-edit .voice-btn').getBoundingClientRect();return m.right<=t.right && m.bottom<=t.bottom && m.left > t.left + t.width/2 && parseFloat(getComputedStyle(document.querySelector('.qa-edit textarea')).paddingRight) >= m.width})()`), 'the mic is inside the field at the bottom right; the text keeps clear of it');
const m = await tabTo();
report(m === '⋯ More', 'Tab reaches ⋯ More', m);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await Bun.sleep(200);
report((await ev(`document.querySelector('.qa-edit .bar .more-toggle').getAttribute('aria-expanded')`)) === 'true', 'Enter opens More');
const t2 = [await tabTo(), await tabTo(), await tabTo()];
report(t2.join(' | ') === 'Esc | 🎫 Ticket3 | ⏸️ Defer4', 'the next Tabs: Esc, then the second row — Ticket, Defer', t2);
bar = await ev(visibleBar);
report(/⋯ More \| Esc \| 🎫 Ticket3 \| ⏸️ Defer4/.test(bar) && !/👤/.test(bar), 'More open (BTQ15): a second row in place — Ticket · Defer (✎ when on); no sign box', bar);
report(await ev(`document.querySelector('.qa-edit .more-row').getBoundingClientRect().top > document.querySelector('.qa-edit .bar').getBoundingClientRect().bottom - 1`), 'the second row sits under the first');
await shot('bt6-more-light-1280');
// keys (BT-D17): Alt+9 selects; Alt+5 / Alt+8 nothing; Alt+1 dismisses; Alt+4 defers (a button under More, closed)
await ev(`document.querySelector('.qa-edit textarea').focus()`);
await key('9', 'Digit9', 1, 57);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report((await lineOf('Q2')).includes('🎯'), 'Alt+9 selects Q2 for the next run (key, no button)', await lineOf('Q2'));
await reset();
await opens(`${itemSel('Q4')}.querySelector('span.g-btn').click()`);
await typeText('half of it');
let before = await fileText();
await key('5', 'Digit5', 1, 53);
await Bun.sleep(800);
report((await fileText()) === before && (await ev(`!!document.querySelector('.qa-edit')`)), 'Alt+5 does nothing (partial is gone): the file and the form stay');
await key('8', 'Digit8', 1, 56);
await Bun.sleep(800);
report((await fileText()) === before && (await ev(`!!document.querySelector('.qa-edit')`)), 'Alt+8 does nothing');
await key('Escape', 'Escape', 0, 27);
await until(`!!document.querySelector('.qa-edit .discard')`);
await ev(`[...document.querySelectorAll('.qa-edit .discard button')].find(b=>b.textContent==='Discard').click()`);
await reset();
await opens(`${itemSel('Q4')}.querySelector('span.g-btn').click()`);
await key('1', 'Digit1', 1, 49);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/^- 🚫 Q4/.test(await lineOf('Q4')), 'Alt+1 dismisses Q4 🚫 — no longer ✅', await lineOf('Q4'));
await reset();
await opens(`${itemSel('Q4')}.querySelector('span.g-btn').click()`);
await key('4', 'Digit4', 1, 52);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/^- ⏸️ Q4/.test(await lineOf('Q4')), 'Alt+4 defers Q4 ⏸️ with More closed', await lineOf('Q4'));
// empty Reply: a question without 💡 → off, Ctrl+Enter writes nothing; with 💡 → ✅ 💡 agree; an issue with 💡 → accept; without 💡 → off
await reset();
await opens(`${itemSel('Q4')}.querySelector('span.g-btn').click()`);
await key('Enter', 'Enter', 2, 13);
await Bun.sleep(700);
report(/^- ⁉️ Q4/.test(await lineOf('Q4')) && !!(await ev(`document.querySelector('.qa-edit')`)), 'Ctrl+Enter on an empty Q4 (no 💡): nothing written, the form stays', await after('Q4'));
await key('Escape', 'Escape', 0, 27);
await reset();
await opens(`${itemSel('Q1')}.querySelector('span.g-btn').click()`);
await ev(`document.querySelector('.qa-edit .bar .save').click()`);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/✅ 💡/.test(await after('Q1')) && /agree/.test(await after('Q1')), 'empty Reply on Q1 (with 💡): ✅ 💡 + agree', await after('Q1'));
report(await until(`!!${itemSel('Q1')}?.querySelector('button.qa-next')`, 4000), 'Next ❓ under Q1 after the empty Reply');
await reset();
await opens(`${itemSel('B1')}.querySelector('span.g-btn').click()`);
report((await ev(`document.querySelector('.qa-edit .bar .save').disabled`)) === false, 'issue with 💡: empty Reply is on');
await key('Enter', 'Enter', 2, 13);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/✅ 💡/.test(await after('B1')) && /accept/.test(await after('B1')), 'empty Reply on B1 (issue with 💡): accepted', await after('B1'));
await reset();
await opens(`${itemSel('B2')}.querySelector('span.g-btn').click()`);
report((await ev(`document.querySelector('.qa-edit .bar .save').disabled`)) === true, 'issue without 💡: empty Reply is off');
report((await ev(`document.querySelector('.qa-edit .bar .save').dataset.tip`)) === 'Reply — write what was done, or Dismiss', 'its tooltip names it and says why', await ev(`document.querySelector('.qa-edit .bar .save').dataset.tip`));
await typeText('cleaned');
report((await ev(`document.querySelector('.qa-edit .bar .save').disabled`)) === false, 'with text, Reply is on');
await key('Escape', 'Escape', 0, 27);
await until(`!!document.querySelector('.qa-edit .discard')`);
await ev(`[...document.querySelectorAll('.qa-edit .discard button')].find(b=>b.textContent==='Discard').click()`);
// the 💡 form
await reset();
got = await opens(`${itemSel('Q1')}.querySelector('button.s-reply').click()`);
bar = await ev(visibleBar);
report(bar === '✓ Accept | ✕ Dismiss1 | 🔍 Elaborate2 | ⋯ More | Esc', '💡 form: Accept · Dismiss · Elaborate · ⋯ More · Esc', bar);
report(await ev(`document.querySelector('.qa-edit .bar button.default')?.textContent.trim() === '✓ Accept'`), '✓ Accept is the filled default');
report(!/with note/i.test(bar), 'no "with note" in any label');
await shot('bt6-proposal-light-1280');
await typeText('and keep a list');
await key('Enter', 'Enter', 2, 13);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/✅ 💡/.test(await after('Q1')) && /agree — and keep a list/.test(await after('Q1')), 'Ctrl+Enter in the 💡 form: Accept with the note', await after('Q1'));
await reset();
await opens(`${itemSel('Q1')}.querySelector('button.s-reply').click()`);
await ev(`[...document.querySelectorAll('.qa-edit .bar button')].find(b=>b.textContent.includes('Dismiss')).click()`);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/^- 🚫 Q1/.test(await lineOf('Q1')) && /🚫 💡/.test(await after('Q1')), '💡 form Dismiss without a note: Q1 🚫, 💡 🚫', await after('Q1'));
// BT-D6: the 💡 row's ✓ / ✗ stay beside the open form and take the typed reason
await reset();
await opens(`${itemSel('Q1')}.querySelector('button.s-reply').click()`);
report(await ev(`!!${itemSel('Q1')}.querySelector('.s-act button.accept') && !!${itemSel('Q1')}.querySelector('.s-act button.reject')`), "the row's ✓ Accept · ✗ Dismiss stay while the form is open");
await typeText('the old ones are in README');
await ev(`${itemSel('Q1')}.querySelector('.s-act button.accept').click()`);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/✅ 💡/.test(await after('Q1')) && /agree — the old ones are in README/.test(await after('Q1')), "row ✓ Accept with the form open: the verdict and the typed reason", await after('Q1'));
await reset();
await opens(`${itemSel('B1')}.querySelector('button.s-reply').click()`);
await typeText('not worth it');
await ev(`${itemSel('B1')}.querySelector('.s-act button.reject').click()`);
await until(`!document.querySelector('.qa-edit')`, 4000);
await Bun.sleep(500);
report(/🚫/.test(await lineOf('B1')) && /not worth it/.test(await after('B1')), "row ✗ Dismiss with the form open: B1 🚫 and the typed reason", await after('B1'));
// one-click Accept on the row: Next under it
await reset();
await ev(`${itemSel('B1')}.querySelector('.s-act button.accept').click()`);
report(await until(`!!${itemSel('B1')}?.querySelector('button.qa-next')`, 5000), 'one-click ✓ Accept: Next ❓ under B1');
await shot('bt6-oneclick-light-1280');
// dark
await reset(1280, 900, 'dark');
await opens(`${itemSel('Q2')}.querySelector('span.g-btn').click()`);
await ev(`document.querySelector('.qa-edit .bar .more-toggle').click()`);
await shot('bt6-more-dark-1280');
// touch 390: 44px inside ⋯
await reset(390, 844, 'light', true);
report(await ev(`matchMedia('(pointer: coarse)').matches`), 'touch: pointer: coarse');
await opens(`${itemSel('Q2')}.querySelector('span.g-btn').click()`);
bar = await ev(visibleBar);
report(bar === '💬 Ctrl ↵ | ✕ Dismiss1 | 🔍 Elaborate2 | ⋯ More | Esc', 'touch form, More closed', bar);
report(await ev(`getComputedStyle(document.querySelector('.qa-edit .bar .save .kb')).display === 'none'`), 'touch: Reply shows 💬 only (no Ctrl ↵ hint)');
const rb = (await ev(`(()=>{const r=document.querySelector('.qa-edit .bar .save').getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})()`)) as number[];
report(rb[0]! >= 44 && rb[1]! >= 44, 'touch: 💬 Reply ≥44×44', rb);
const cb = (await ev(`(()=>{const c=document.querySelector('.qa-edit .bar .cancel');const r=c.getBoundingClientRect();return [c.innerText.trim(),c.getAttribute('aria-label'),Math.round(r.width),Math.round(r.height)]})()`)) as [string, string, number, number];
report(cb[0] === 'Esc' && cb[1] === 'Cancel' && cb[2] >= 44 && cb[3] >= 44, 'touch: Cancel is the Esc button, named Cancel, ≥44×44', cb);
await ev(`document.querySelector('.qa-edit .bar .more-toggle').click()`);
await Bun.sleep(300);
await ev(`document.querySelector('.qa-edit').scrollIntoView({block:'center'})`);
const sizes = await ev(`[...document.querySelectorAll('.qa-edit .bar button, .qa-edit .bar label, .qa-edit .bar a')].filter(e=>e.getBoundingClientRect().height>0).map(e=>{const r=e.getBoundingClientRect();return e.textContent.trim()+' '+Math.round(r.width)+'x'+Math.round(r.height)})`);
const small = (sizes as string[]).filter((x) => { const [w, h] = x.split(' ').at(-1)!.split('x').map(Number); return w! < 43.5 || h! < 43.5; });
report(small.length === 0, 'touch: every target in the open ⋯ row ≥44×44', small.length ? small : sizes);
const audit = await ev(require('fs').readFileSync(process.env.AUDIT!, 'utf8'));
console.log('info touch-audit (More open): ' + audit);
await shot('bt6-more-touch-390');
await Bun.write(FILE, ORIGINAL);
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
ws.close();
process.exit(failed ? 1 : 0);
