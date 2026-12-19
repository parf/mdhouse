// BT.5 + BT.8 browser check, run inside safe-smoke (MDH_URL, MDH_ROOT, CDP_PORT; AUDIT = scripts/touch-audit.js). Usage: bun bt-check.ts <shots-dir> <rw|ro>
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

await open(1280, 900, 'light');
if (mode === 'ro') {
  report(!(await ev(`!!${stripNext}`)), 'read-only page: no Next ❓ in the strip');
  report(!(await ev(`!!document.querySelector('.md button.qa-next')`)), 'read-only page: no Next under items');
  await shot('ro-light-1280');
} else {
  // BT.5 labels on the items
  const s = await ev(`[...document.querySelectorAll('.md .s-act button')].map(b=>(b.getAttribute('aria-label')??'')+'='+b.textContent).join('|')`);
  report(s === 'Accept=✓ Ctrl ↵|=✗ Dismiss|=💬 Reply|Accept=✓ Ctrl ↵|=✗ Dismiss|=💬 Reply', '💡 buttons (BT-D7): ✓ Ctrl ↵ named Accept · ✗ Dismiss · 💬 Reply (question and issue)', s);
  const done = await ev(`(()=>{const b=document.querySelector('.md button.c-done');return b&&[b.textContent,b.getAttribute('aria-label'),b.dataset.tip]})()`);
  report(done?.[0] === '✓ Ctrl ↵' && done?.[1] === 'Confirm picks' && /^Confirm picks — .* · Ctrl\+Enter$/.test(done?.[2]), 'any-of: ✓ Ctrl ↵ named Confirm picks, the tooltip names it', done);
  const tip = await ev(`document.querySelector('.md .s-act button.reject')?.dataset.tip`);
  report(/^Closes the item/.test(tip), '✗ Dismiss tooltip: closes the item', tip);
  // BT.8 count in the strip
  report((await ev(`${stripNext}?.textContent`)) === 'Next ? (6)', 'strip: Next ? (6) — 4 open questions + 2 untriaged issues', await ev(`${stripNext}?.textContent`));
  await shot('strip-light-1280');
  // Next from nothing opened: the first
  await ev(`${stripNext}.click()`);
  await until(`!!document.querySelector('.qa-edit')`);
  report((await ev(formItem)) === 'Q1', 'Next with nothing opened → Q1', await ev(formItem));
  const bar = await ev(`[...document.querySelectorAll('.qa-edit .bar button, .qa-edit .bar label')].map(b=>b.textContent.trim()).join(' | ')`);
  report(bar === '💬 Ctrl ↵ | ✕ Dismiss1 | 🔍 Elaborate2 | ⋯ More | Esc | 🎫 Ticket3 | ⏸️ Defer4', 'question form: BT-D2 / D12 labels in order, BT-D17 digits (the second row after Esc)', bar);
  await shot('form-light-1280');
  // Cancel with a draft asks; Esc on the prompt keeps the text
  await typeText('half a thought');
  await key('Escape', 'Escape', 0, 27);
  report(await until(`!!document.querySelector('.qa-edit .discard')`), 'Esc with a draft: "Discard draft?" shows');
  await Bun.sleep(200);
  report((await ev(`document.activeElement?.textContent`)) === 'Keep', 'focus on Keep', await ev(`document.activeElement?.outerHTML.slice(0,120)`));
  report(await ev(`document.querySelector('.qa-edit .bar').hidden`), 'the action bar is hidden while asking');
  await shot('discard-light-1280');
  await key('Escape', 'Escape', 0, 27);
  report(await until(`!document.querySelector('.qa-edit .discard') && document.activeElement?.tagName==='TEXTAREA'`), 'Esc on the prompt: back to the text');
  report((await ev(`document.querySelector('.qa-edit textarea').value`)) === 'half a thought', 'the text is kept');
  await ev(`document.querySelector('.qa-edit .bar .cancel').click()`);
  await until(`!!document.querySelector('.qa-edit .discard')`);
  await ev(`[...document.querySelectorAll('.qa-edit .discard button')].find(b=>b.textContent==='Discard').click()`);
  report(await until(`!document.querySelector('.qa-edit')`), 'Cancel → Discard closes the form');
  // An empty draft closes at once
  const q2 = await opens(`${stripNext}.click()`);
  report(q2 === 'Q2', 'Next after Q1 → Q2', q2);
  await key('Escape', 'Escape', 0, 27);
  report(await until(`!document.querySelector('.qa-edit')`), 'Esc with an empty draft closes at once');
  // Next walks down and wraps: Q3 Q4 B1 B2 → Q1
  const seen: string[] = [];
  for (let i = 0; i < 5; i++) seen.push(await opens(`${stripNext}.click()`));
  report(seen.join(' ') === 'Q3 Q4 B1 B2 Q1', 'Next walks Q3 Q4 B1 B2, then wraps to Q1', seen);
  await key('Escape', 'Escape', 0, 27);
  await until(`!document.querySelector('.qa-edit')`);
  // Save a reply on Q4 → Next under it
  const q4 = await opens(`[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent==='Q4').querySelector('span.g-btn').click()`);
  report(q4 === 'Q4', 'the glyph opens Q4', q4);
  await typeText('forty is right');
  await key('Enter', 'Enter', 2, 13);
  report(await until(`!document.querySelector('.qa-edit') && !!document.querySelector('.md button.qa-next')`, 8000), 'after a save: Next ❓ under the saved item');
  const under = await ev(`document.querySelector('.md button.qa-next')?.closest('li.item')?.querySelector('.iid')?.textContent`);
  report(under === 'Q4', 'it stands under Q4', under);
  report((await ev(`document.querySelector('.md button.qa-next').textContent`)) === 'Next ? (5)' && (await ev(`${stripNext}.textContent`)) === 'Next ? (5)', 'both say 5 — Q4 is answered', [await ev(`document.querySelector('.md button.qa-next')?.textContent`), await ev(`${stripNext}?.textContent`)]);
  await shot('after-save-light-1280');
  const b1 = await opens(`document.querySelector('.md button.qa-next').click()`);
  report(b1 === 'B1', 'Next under Q4 → B1', b1);
  report(!(await ev(`!!document.querySelector('.md button.qa-next')`)), 'opening a form takes the after-save Next away');
  await key('Escape', 'Escape', 0, 27);
  await until(`!document.querySelector('.qa-edit')`);
  // the filter giving way: 🟠 then Next onto ⚪ B2
  await ev(`[...document.querySelectorAll('.qa-strip .chip')].find(c=>c.textContent.startsWith('🟠'))?.click()`);
  await until(`document.querySelector('.md').classList.contains('qa-filtered')`);
  console.log('info chips: ' + (await ev(`[...document.querySelectorAll('.qa-strip .chip')].map(c=>c.textContent+(c.getAttribute('aria-pressed')==='true'?'*':'')).join(' ')`)));
  const hidB2 = await ev(`[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent==='B2').classList.contains('qa-hide')`);
  const b2 = await opens(`${stripNext}.click()`);
  report(hidB2 && b2 === 'B2' && !(await ev(`document.querySelector('.md').classList.contains('qa-filtered')`)), 'filter 🟠 hides B2; Next onto B2 drops the filter', [hidB2, b2]);
  await key('Escape', 'Escape', 0, 27);
  // the edit form: unchanged text closes at once; a change asks — also after the page re-renders the form
  const replyOf = `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent==='Q4').querySelector('div.reply')`;
  await ev(`(()=>{const d=[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent==='Q4').querySelector('details'); if (d) d.open = true})()`);
  await opens(`${replyOf}.click()`);
  report((await ev(`document.querySelector('.qa-edit textarea')?.value`)) === 'forty is right', 'edit form opens with the reply', await ev(`document.querySelector('.qa-edit textarea')?.value`));
  report((await ev(`document.querySelector('.qa-edit .bar .save')?.getAttribute('aria-label')`)) === 'Save changes', 'edit form saves with Save changes (💬 Ctrl ↵)');
  await key('Escape', 'Escape', 0, 27);
  report(await until(`!document.querySelector('.qa-edit')`), 'edit form, unchanged: Esc closes at once');
  await ev(`(()=>{const d=[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent==='Q4').querySelector('details'); if (d) d.open = true})()`);
  await opens(`${replyOf}.click()`);
  await typeText(' — measured twice');
  const f = `${process.env.MDH_ROOT}/bt.md`;
  await Bun.write(f, (await Bun.file(f).text()) + '\nA line added outside.\n');
  await until(`document.body.innerText.includes('A line added outside.')`, 8000);
  await Bun.sleep(500);
  report((await ev(`document.querySelector('.qa-edit textarea')?.value`)) === 'forty is right — measured twice', 'the edit draft survives the reload');
  await ev(`document.querySelector('.qa-edit textarea').focus()`);
  await key('Escape', 'Escape', 0, 27);
  report(await until(`!!document.querySelector('.qa-edit .discard')`), 'edit form, changed, after a re-render: Esc asks first');
  await ev(`[...document.querySelectorAll('.qa-edit .discard button')].find(b=>b.textContent==='Discard').click()`);
  await until(`!document.querySelector('.qa-edit')`);
  // dark and narrow
  await open(1280, 900, 'dark');
  await ev(`${stripNext}.click()`);
  await until(`!!document.querySelector('.qa-edit')`);
  await shot('form-dark-1280');
  await open(390, 844, 'light');
  report(await ev(`!!${stripNext}`), '390px pointer: Next ❓ in the strip');
  await shot('strip-light-390');
  // touch: the compact strip, 44px targets
  await open(390, 844, 'light', true);
  report(await ev(`matchMedia('(pointer: coarse)').matches`), 'touch emulation: pointer: coarse');
  report(await ev(`!!document.querySelector('.qa-strip.compact .qa-toggle') && !!document.querySelector('.qa-strip.compact .qa-next-chip')`), 'touch ≤720px: compact strip with Next ❓ beside the toggle');
  const h1 = await ev(`${stripNext}.getBoundingClientRect().height`);
  report(h1 >= 43.5, 'touch: strip Next ≥44px tall', h1);
  await shot('strip-touch-390');
  const q = await opens(`${stripNext}.click()`);
  await typeText('from the phone');
  await key('Enter', 'Enter', 2, 13);
  report(await until(`!document.querySelector('.qa-edit') && !!document.querySelector('.md button.qa-next')`, 8000), `touch: after a save on ${q}, Next ❓ under it`);
  await ev(`document.querySelector('.md button.qa-next').scrollIntoView({block:'center'})`);
  const r = await ev(`(()=>{const b=document.querySelector('.md button.qa-next').getBoundingClientRect();return [b.width,b.height]})()`);
  report(r[0] >= 43.5 && r[1] >= 43.5, 'touch: after-save Next ≥44×44', r);
  const audit = await ev(require('fs').readFileSync(process.env.AUDIT!, 'utf8'));
  console.log('info touch-audit: ' + JSON.stringify(audit).slice(0, 1500));
  await shot('after-save-touch-390');
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
ws.close();
process.exit(failed ? 1 : 0);
