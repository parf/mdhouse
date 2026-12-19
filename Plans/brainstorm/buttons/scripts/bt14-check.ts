// BT.14: the plan dialog bar — Send answers, the next step the one filled button; Run Flow — Custom run, Folder.
// The bus is faked at the page's fetches (CDP Fetch): no daemon. Inside safe-smoke --rw. Usage: bun bt14-check.ts <shots-dir>
import { click, ev, finish, open, report, root, send, shot, until, ws } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const PLAN = `${root}/Plans/x/BRAINSTORM.md`;
await Bun.write(PLAN, '# x\n<!-- mdhouse: plan-dialog -->\n\n- ❓ G1.1 What for?\n');
const INFO = { enabled: true, me: '#mdhouse', socket: 's', connected: true, default: ['#claude/alpha'], filter: [], endpoint: 'unix:s', source: 'instance', agents: [{ name: '#claude/alpha', descr: '', alive: true }] };
const b64 = (s: string) => Buffer.from(s).toString('base64');
const fulfill = (requestId: string, body: unknown) => send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: b64(JSON.stringify(body)) });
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
  return send('Fetch.continueRequest', { requestId });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/doc?*', requestStage: 'Response' }, { urlPattern: '*/api/ab?*', requestStage: 'Request' }] });

await open('/repo/Plans/x/BRAINSTORM.md', `!!document.querySelector('.dialog-bar .field-tabs button')`, 1280, 900);
const steps = await ev(`[...document.querySelectorAll('.dialog-bar .field-tabs button')].map(b=>[b.getAttribute('aria-label') || b.textContent.trim(), b.classList.contains('primary')])`);
report(JSON.stringify(steps) === JSON.stringify([['Send answers', true], ['Generate plan', false]]), 'dialog bar: Send answers, the one filled button; Generate plan outlined', steps);
await shot(out, 'bt14-dialog-light-1280');
await open('/repo/?flow=notes.md', `!!document.querySelector('.flow-all-toggle')`, 1280, 900);
report((await ev(`document.querySelector('.flow-all-toggle').textContent.trim()`)) === 'Custom run', 'Run Flow: Custom run');
await click(`document.querySelector('.flow-all-toggle')`);
await until(`!!document.querySelector('.flow-on-label')`, 4000);
const on = await ev(`[...document.querySelectorAll('.flow-on-label')].map(l=>l.textContent.trim())`);
report(JSON.stringify(on) === JSON.stringify(['Page', 'Folder', 'Project']), 'Custom run on: Page · Folder · Project', on);
await shot(out, 'bt14-custom-light-1280');
await Bun.file(PLAN).delete();
finish();
