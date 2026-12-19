// BT.13 (BT-D10, BT-D13): the Ask AI panel — one Send (Ctrl ↵), 🎯 n right after it only when positive, the
// recipient once at the top with chips that open the picker, an agent not running cannot be ticked, no page name or
// item IDs, `a` toggles, the phone bar says Ask AI. The bus is faked at the page's fetches (CDP Fetch): no daemon.
// Inside safe-smoke --rw with CHROME=…/chrome-mouse.sh. Usage: bun bt13-check.ts <shots-dir>
import { click, ev, finish, key, open, report, root, send, shot, until, ws } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const sent: Array<{ targets: string[]; action: string; note: string }> = [];
const INFO = {
  enabled: true, me: '#mdhouse', socket: 'sandbox', connected: true, default: ['#claude/alpha', '#claude/beta'], filter: [], endpoint: 'unix:sandbox', source: 'instance',
  agents: [
    { name: '#claude/alpha', descr: '', alive: true },
    { name: '#claude/beta', descr: 'stopped', alive: false },
    { name: '#claude/gamma', descr: 'a live one', alive: true },
  ],
};
const b64 = (s: string) => Buffer.from(s).toString('base64');
const fulfill = (requestId: string, body: unknown) =>
  send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: b64(JSON.stringify(body)) });
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data as string);
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request, responseStatusCode } = m.params;
  const u = new URL(request.url);
  if (u.pathname === '/api/doc' && responseStatusCode !== undefined) {
    // the page as a bus-enabled instance serves it: Ask AI on
    const got = await send('Fetch.getResponseBody', { requestId });
    const doc = JSON.parse(got.base64Encoded ? Buffer.from(got.body, 'base64').toString() : got.body);
    if (doc && doc.kind === 'md') doc.ab = [];
    return fulfill(requestId, doc);
  }
  if (u.pathname === '/api/ab' && u.searchParams.has('root')) return fulfill(requestId, INFO);
  if (u.pathname === '/api/ab/send') {
    sent.push(JSON.parse(request.postData ?? '{}'));
    return fulfill(requestId, { job: `j${sent.length}` });
  }
  if (u.pathname === '/api/ab/job') return fulfill(requestId, { events: [] });
  return send('Fetch.continueRequest', { requestId });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/doc?*', requestStage: 'Response' }, { urlPattern: '*/api/ab*', requestStage: 'Request' }] });

const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const panel = `document.querySelector('.ab-panel')`;
const pressA = () => key('a', 'KeyA', 0, 65, 'a');

await open('/repo/bt.md', ready, 1280, 900);
report(await ev(`!!document.querySelector('.ab-btn')`), 'Ask AI on (the faked bus)');
await ev(`document.activeElement?.blur()`);
await pressA();
report(await until(`!!${panel}`, 3000), '`a` opens the panel');
await until(`!!${panel}.querySelector('.ab-to .ab-chip.alive')`, 3000);
// one Send; nothing beside it without 🎯
const bar = await ev(`[...${panel}.querySelectorAll('.ab-bar > *')].map(x=>x.tagName+':'+x.textContent.trim())`);
report(JSON.stringify(bar) === JSON.stringify(['BUTTON:Send Ctrl ↵']), 'one button: Send Ctrl ↵; no 🎯 count at 0', bar);
// the recipient once, at the top; no page name or item IDs anywhere in the panel
const to = await ev(`[...${panel}.querySelectorAll('.ab-to .ab-chip')].map(c=>c.tagName+':'+c.textContent.trim())`);
report(JSON.stringify(to) === JSON.stringify(['BUTTON:alpha', 'BUTTON:beta']), 'to: the default agents, once, as buttons', to);
report(await ev(`${panel}.querySelector('.ab-bar button').disabled`), 'beta not running: Send is off and says why', await ev(`${panel}.querySelector('.ab-bar button').title`));
const text = await ev(`${panel}.innerText`);
report(!/bt\.md|\bQ\d\b|\bB\d\b/.test(text), 'no page name or item IDs in the panel', text.slice(0, 200));
await shot(out, 'bt13-panel-light-1280');
// a chip opens the picker; the agent not running cannot be ticked
await click(`${panel}.querySelector('.ab-to .ab-chip')`);
report(await until(`!!${panel}.querySelector('.ab-agents')`, 2000), 'a chip opens the picker');
const rows = () => ev(`[...${panel}.querySelectorAll('.ab-agent')].map(l=>[l.querySelector('.ab-name').textContent, l.querySelector('input').checked, l.querySelector('input').disabled])`);
const r0 = await rows();
report(JSON.stringify(r0) === JSON.stringify([['#claude/alpha', true, false], ['#claude/beta', true, false], ['#claude/gamma', false, false]]), 'picker: beta, chosen but not running, can be unticked', r0);
await click(`[...${panel}.querySelectorAll('.ab-agent')].find(l=>l.textContent.includes('beta')).querySelector('input')`);
const r1 = await rows();
report(JSON.stringify(r1) === JSON.stringify([['#claude/alpha', true, false], ['#claude/beta', false, true], ['#claude/gamma', false, false]]), 'unticked, beta (not running) cannot be ticked again', r1);
report(!(await ev(`${panel}.querySelector('.ab-bar button').disabled`)), 'Send is on again');
await shot(out, 'bt13-picker-light-1280');
await click(`${panel}.querySelector('.ab-pick')`);
// `a` closes it again (from the page, not the note)
await ev(`document.activeElement?.blur()`);
await pressA();
report(await until(`!${panel}`, 2000), '`a` closes the panel');

// a 🎯 on the page: its count right after Send
await click(`${item('Q1')}.querySelector('.tgt')`);
await until(`(${item('Q1')}?.dataset.k ?? '').includes('🎯')`, 4000);
await ev(`document.activeElement?.blur()`);
await pressA();
await until(`!!${panel}?.querySelector('.ab-tgt')`, 3000);
const after = await ev(`(()=>{const b=${panel}.querySelector('.ab-bar button');return [b.nextElementSibling?.className, b.nextElementSibling?.textContent.trim(), b.title]})()`);
report(after[0] === 'ab-tgt' && after[1] === '🎯 1', '🎯 1 right after Send', after);
report(/and its 1 🎯/.test(after[2]), 'Send names the 🎯 in its tooltip', after[2]);
await shot(out, 'bt13-target-light-1280');
// Ctrl ↵ sends: the page and the note; the server adds the 🎯
await ev(`(()=>{const t=${panel}.querySelector('textarea');t.focus()})()`);
await send('Input.insertText', { text: 'see Q1' });
await key('Enter', 'Enter', 2, 13);
await until(`${sent.length} > 0 || true`, 100);
for (let i = 0; i < 30 && !sent.length; i++) await Bun.sleep(100);
report(sent.length === 1 && sent[0]!.action === 'updated' && sent[0]!.note === 'see Q1' && JSON.stringify(sent[0]!.targets) === '["#claude/alpha"]', 'Ctrl ↵: one send — action updated, the note, to alpha', sent);
report(await until(`${panel}.querySelector('.ab-msg.me b')?.textContent === 'Do 🎯'`, 2000), 'the conversation names it Do 🎯');
await open('/repo/bt.md', ready, 1280, 900, 'dark');
await ev(`document.activeElement?.blur()`);
await pressA();
await until(`!!${panel}?.querySelector('.ab-tgt')`, 3000);
await shot(out, 'bt13-target-dark-1280');

// the phone bar: Ask AI
await open('/repo/bt.md', ready, 390, 844, 'light', true);
const nav = await ev(`[...document.querySelectorAll('.phone-nav .nav-dest')].map(n=>n.textContent.trim())`);
report(nav.includes('Ask AI'), 'phone bar: Ask AI', nav);
await shot(out, 'bt13-phone-light-390');

await Bun.write(FILE, ORIGINAL);
finish();
