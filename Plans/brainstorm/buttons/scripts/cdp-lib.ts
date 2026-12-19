// CDP helpers for the Buttons browser checks, run inside safe-smoke (MDH_URL, MDH_ROOT, CDP_PORT).
export const base = process.env.MDH_URL!;
if (new URL(base).port === '7777') throw new Error('refusing :7777');
export const root = process.env.MDH_ROOT!;
const cdp = `http://127.0.0.1:${process.env.CDP_PORT}`;
const tab = await (await fetch(`${cdp}/json/new?about:blank`, { method: 'PUT' })).json();
export const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data as string);
  if (m.id && pending.has(m.id)) pending.get(m.id)!(m.result ?? m.error);
};
export const send = (method: string, params: object = {}) => new Promise<any>((r) => (pending.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
export const ev = async (expr: string) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) throw new Error(`${expr}: ${r.exceptionDetails.exception?.description}`);
  return r?.result?.value;
};
export const until = async (expr: string, ms = 5000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(expr)) return true;
    await Bun.sleep(100);
  }
  return false;
};
export const key = async (k: string, code: string, modifiers = 0, keyCode = 0, text?: string) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers, windowsVirtualKeyCode: keyCode, ...(text ? { text } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers, windowsVirtualKeyCode: keyCode });
};
/** A real mouse click at the centre of the element `expr` names; false when it has no box. */
export const click = async (expr: string) => {
  const p = (await ev(`(()=>{const e=${expr};if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return r.width?[r.x+r.width/2,r.y+r.height/2]:null})()`)) as number[] | null;
  if (!p) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
  return true;
};
export const tabTo = async () => {
  await key('Tab', 'Tab', 0, 9);
  return ev(`document.activeElement?.textContent?.trim() ?? ''`);
};
export const shot = async (dir: string, name: string) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  await Bun.write(`${dir}/${name}.png`, Buffer.from(r.data, 'base64'));
};
let failed = 0;
export const report = (ok: boolean, what: string, got?: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${ok || got === undefined ? '' : ` — got ${JSON.stringify(got)}`}`);
};
/** Sets the viewport, touch and colour scheme, then opens `path` and waits for `ready`. */
export const open = async (path: string, ready: string, w = 1280, h = 900, scheme = 'light', touch = false) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 0 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  await send('Page.navigate', { url: base + path });
  await until(ready, 10000);
  await Bun.sleep(300);
};
export const finish = () => {
  console.log(failed ? `${failed} FAILED` : 'ALL PASS');
  ws.close();
  process.exit(failed ? 1 : 0);
};
