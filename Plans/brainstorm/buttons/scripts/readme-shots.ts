// The README pictures, from readme-fixture.sh's project. The Agent Bus is faked at the page's fetches
// (CDP Fetch): no daemon. Inside safe-smoke <readme>/mdhouse --rw, with GIT_CONFIG_GLOBAL=/dev/null and the
// mouse wrapper. Usage: bun readme-shots.ts <out-dir>
import { click, ev, finish, key, open, report, send, until, ws } from './cdp-lib';
const [out = '.', only = ''] = process.argv.slice(2);
const want = (n: string) => !only || only.split(',').includes(n);
const log = (s: string) => console.log(`· ${s}`);
const clip = async (name: string, x: number, y: number, width: number, height: number) => {
  const r = await send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } });
  await Bun.write(`${out}/${name}.png`, Buffer.from(r.data, 'base64'));
};
const view = (name: string, w: number, h: number) => clip(name, 0, 0, w, h);
const box = async (sel: string) => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height]; })()`) as Promise<number[]>;
const type = async (text: string) => send('Input.insertText', { text });
// Leaving a page with a draft asks first: the pictures leave their drafts.
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data as string);
  if (m.method === 'Page.javascriptDialogOpening') void send('Page.handleJavaScriptDialog', { accept: true });
});
await send('Page.enable');
const hideCaret = () => ev(`(document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '* { caret-color: transparent !important }' })), 1)`);

// 1. The workspace: tree, a document with its contents and history.
if (want('screenshot')) {
await open('/mdhouse/doc/qa.md', `!!document.querySelector('.md h1')`, 1317, 820);
await Bun.sleep(1500);
report(!(await ev(`document.body.innerText.includes('example.com')`)), 'screenshot: no e-mail shown');
await view('screenshot', 1317, 820);
}

// 2. Recent: the sidebar's Recent tab.
if (want('recent')) {
await open('/mdhouse/doc/cli.md', `!!document.querySelector('.md h1')`, 1205, 627);
await click(`document.querySelector('.sidebar [role=tab][aria-label^="Uncommitted, then recently"]')`);
await Bun.sleep(800);
await view('recent', 1205, 627);
}

// 3. Add: a heading's ✎ · ＋ Add ▾, the editor open at the end of its section.
if (want('rw-add')) {
await open('/mdhouse/release.md', `!!document.querySelector('.md .heading-add-more')`, 1000, 700);
await ev(`(document.querySelectorAll('.md h2')[0].scrollIntoView({ block: 'start' }), scrollBy(0, -12), 1)`);
const h2 = `[...document.querySelectorAll('.md h2')].find(h => h.textContent.includes('Notes'))`;
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...(await ev(`(() => { const r = ${h2}.getBoundingClientRect(); return { x: r.left + 20, y: r.top + 10 }; })()`)) });
await click(`${h2}.querySelector('.heading-add-more')`);
await until(`!!${h2}.querySelector('.heading-actions.adding')`, 3000);
await click(`${h2}.querySelector('.heading-add[data-where=end]')`);
await until(`!!document.querySelector('.md .add-editor textarea')`, 3000);
await type('Code freeze starts Monday.');
await hideCaret();
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...(await ev(`(() => { const r = ${h2}.getBoundingClientRect(); return { x: r.left + 40, y: r.top + 10 }; })()`)) });
await Bun.sleep(300);
{
  const [x0, y0, w0] = await ev(`(() => { const r = ${h2}.getBoundingClientRect(); return [r.left, r.top, r.width]; })()`);
  const [, ey, , eh] = await ev(`(() => { const r = document.querySelector('.md .add-editor').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
  await clip('rw-add', x0 - 16, y0 - 8, w0 + 32, ey + eh - y0 + 20);
}
}

// 4. Answer: settled, a proposal, options, and the form open.
if (want('rw-answer')) {
log('answer: open');
await open('/mdhouse/release.md', `!!document.querySelector('.md li.item')`, 1000, 900);
await ev(`([...document.querySelectorAll('.md h2')].find(h => h.textContent.includes('Open questions')).scrollIntoView({ block: 'start' }), scrollBy(0, -12), 1)`);
log('answer: click');
await click(`[...document.querySelectorAll('.md li.item')].at(-1).querySelector('.r-btn, .g-btn')`);
log('answer: clicked');
await until(`!!document.querySelector('.md .qa-edit textarea')`, 3000);
await type('Not yet — the 2.0 entries are missing.');
await hideCaret();
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
await Bun.sleep(300);
{
  const top = await ev(`[...document.querySelectorAll('.md h2')].find(h => h.textContent.includes('Open questions')).getBoundingClientRect().top`);
  const [left, width] = await ev(`(() => { const r = document.querySelector('.md').getBoundingClientRect(); return [r.left, r.width]; })()`);
  const bottom = await ev(`[...document.querySelectorAll('.md li.item')].at(-1).getBoundingClientRect().bottom`);
  await clip('rw-answer', left - 16, top - 8, width + 32, bottom - top + 20);
}
}

// 5. Ask AI: the panel beside the page, one request and the agent's answer.
if (want('agent-bus')) {
const INFO = { enabled: true, me: '#mdhouse', socket: 'sandbox', connected: true, default: ['#claude/docs'], filter: [], endpoint: 'unix:sandbox', source: 'instance', agents: [{ name: '#claude/docs', descr: 'the docs agent', alive: true }] };
const b64 = (s: string) => Buffer.from(s).toString('base64');
const fulfill = (requestId: string, body: unknown) => send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: b64(JSON.stringify(body)) });
let asked = 0;
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data as string);
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request, responseStatusCode } = m.params;
  const u = new URL(request.url);
  if (u.pathname === '/api/doc' && responseStatusCode !== undefined) {
    const got = await send('Fetch.getResponseBody', { requestId });
    const doc = JSON.parse(got.base64Encoded ? Buffer.from(got.body, 'base64').toString() : got.body);
    if (doc && doc.kind === 'md') doc.ab = [];
    return fulfill(requestId, doc);
  }
  if (u.pathname === '/api/ab' && u.searchParams.has('root')) return fulfill(requestId, INFO);
  if (u.pathname === '/api/ab/send') return fulfill(requestId, { job: `j${++asked}` });
  if (u.pathname === '/api/ab/job') {
    const at = Date.now();
    return fulfill(requestId, { events: [
      { job: u.searchParams.get('id'), to: '#claude/docs', kind: 'ack', at: at - 4000 },
      { job: u.searchParams.get('id'), to: '#claude/docs', kind: 'answer', at, body: 'Done: the 2.0 entries are in CHANGELOG.md under Unreleased, and the security review question now names Dana with Friday as the date.' },
    ] });
  }
  return send('Fetch.continueRequest', { requestId });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/doc?*', requestStage: 'Response' }, { urlPattern: '*/api/ab*', requestStage: 'Request' }] });
await open('/mdhouse/release.md', `!!document.querySelector('.md h1')`, 1280, 760);
await key('a', 'KeyA', 0, 65, 'a');
await until(`!!document.querySelector('.ab-panel textarea')`, 4000);
await click(`document.querySelector('.ab-panel textarea')`);
await type('Fill in the changelog for 2.0');
await until(`!document.querySelector('.ab-tabs button.primary').disabled`, 4000);
await key('Enter', 'Enter', 2, 13);
report(await until(`document.querySelector('.ab-panel').innerText.includes('Done: the 2.0 entries')`, 8000), 'Ask AI: the answer shows');
await hideCaret();
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
await Bun.sleep(400);
await view('agent-bus', 1280, 760);
}
finish();
