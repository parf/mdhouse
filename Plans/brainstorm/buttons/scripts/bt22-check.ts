// BT.22 (BT-D13, BT-D16): the Ask AI panel as the approved boards draw it (doc/qa-ask.md#ask-ai) — the title and
// "To <agent> ▾" once in the head, Send is `Ctrl ↵` only with 🎯 n right of it when positive, the reader's messages
// right in blue with the time and the person icon, the agents' left in purple starting with the robot, waiting grey,
// errors red with the alert triangle and a way on, no side rails. The bus is faked at the page's fetches (CDP Fetch).
// Inside safe-smoke --rw with CHROME=…/chrome-mouse.sh. Usage: bun bt22-check.ts <shots-dir>
import { click, ev, finish, key, open, report, root, send, shot, until, ws } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const sent: Array<{ targets: string[]; action: string; note: string }> = [];
const INFO = {
  enabled: true, me: '#mdhouse', socket: 'sandbox', connected: true, error: undefined as string | undefined, default: ['#md/cto'], filter: [],
  endpoint: 'unix:sandbox', source: 'instance',
  agents: [
    { name: '#md/cto', descr: '', alive: true },
    { name: '#md/review', descr: '', alive: true },
    { name: '#md/docs', descr: '', alive: false },
  ],
};
const JOBS: Record<string, unknown[]> = {};
/** The run the page shows on bt.md, when set; flow events change it as the server would. */
let FLOW: null | { runId: string; version: number; status: string; node: { id: string; title: string; outcomes: string[] }; holds: string[];
  evidence: Array<{ label: string; status: string; note: string; required: boolean }>; questions: Array<{ id: string; title: string; required: boolean; status: string }>; canAct: boolean } = null;
const flowEvents: Array<{ action: { type: string } }> = [];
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
    if (doc && doc.kind === 'md' && FLOW) doc.flow = FLOW;
    return fulfill(requestId, doc);
  }
  if (u.pathname === '/api/flow/event' && FLOW) {
    const b = JSON.parse(request.postData ?? '{}');
    flowEvents.push(b);
    FLOW.version++;
    if (b.action.type === 'cancel') FLOW.status = 'cancelled';
    if (b.action.type === 'outcome') FLOW.status = b.action.outcome;
    return fulfill(requestId, { status: FLOW.status, version: FLOW.version, url: '/repo/bt.md' });
  }
  if (u.pathname === '/api/ab' && u.searchParams.has('root')) return fulfill(requestId, INFO);
  if (u.pathname === '/api/ab/send') {
    sent.push(JSON.parse(request.postData ?? '{}'));
    return fulfill(requestId, { job: `j${sent.length}` });
  }
  if (u.pathname === '/api/ab/job') return fulfill(requestId, { events: JOBS[u.searchParams.get('id') ?? ''] ?? [] });
  return send('Fetch.continueRequest', { requestId });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/doc?*', requestStage: 'Response' }, { urlPattern: '*/api/ab*', requestStage: 'Request' }, { urlPattern: '*/api/flow/*', requestStage: 'Request' }] });

const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const panel = `document.querySelector('.ab-panel')`;
const sendBtn = `${panel}.querySelector('.ab-tabs button')`;
const pressA = () => key('a', 'KeyA', 0, 65, 'a');
/** Opens the page with the panel open; `chat` is put in the panel's store first. */
const openPanel = async (w: number, h: number, scheme: string, chat?: unknown) => {
  await open('/repo/bt.md', ready, w, h, scheme);
  await ev(`(()=>{try{${chat ? `localStorage.setItem('mdhouse.ab.repo/bt.md', ${JSON.stringify(JSON.stringify(chat))})` : `localStorage.removeItem('mdhouse.ab.repo/bt.md')`}}catch{}})()`);
  await open('/repo/bt.md', ready, w, h, scheme);
  await ev(`document.activeElement?.blur()`);
  await pressA();
  await until(`!!${panel}?.querySelector('.ab-to')`, 3000);
  await until(`!${panel}.querySelector('.ab-notice.waiting')`, 3000);
};
const head = () => ev(`[...${panel}.querySelectorAll('.ab-head > *')].map(x=>x.textContent.trim()||x.getAttribute('aria-label'))`);

// Ready: "Ask AI · To #md/cto ▾ · Close"; Send is `Ctrl ↵` alone, nothing right of it at 0
await openPanel(1280, 900, 'light');
const h0 = await head();
report(JSON.stringify(h0) === JSON.stringify(['Ask AI', 'To #md/cto▾', 'Close']), 'head: the title, the recipient once, close', h0);
const tabs = await ev(`[...${panel}.querySelectorAll('.ab-tabs > *')].map(x=>x.tagName+':'+x.textContent.trim())`);
report(JSON.stringify(tabs) === JSON.stringify(['BUTTON:Ctrl ↵']), 'Send shows only Ctrl ↵; no 🎯 count at 0', tabs);
report((await ev(`${sendBtn}.getAttribute('aria-label')`)) === 'Send' && /Ctrl\+Enter$/.test(await ev(`${sendBtn}.title`)), 'Send: accessible name and the key in its tooltip', await ev(`${sendBtn}.title`));
report(!(await ev(`${sendBtn}.disabled`)), 'Send is on');
report((await ev(`${panel}.querySelector('textarea').placeholder`)) === 'Add a note…', 'the note: Add a note…');
report(!(await ev(`${panel}.innerText`)).includes('AI is') && !/\bbt\.md\b/.test(await ev(`${panel}.innerText`)), 'no AI label, no page name');
const sendColor = await ev(`getComputedStyle(${sendBtn}).backgroundColor`);
report(sendColor === (await ev(`getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()`)).replace(/^#(..)(..)(..)$/, (_: string, r: string, g: string, b: string) => `rgb(${parseInt(r, 16)}, ${parseInt(g, 16)}, ${parseInt(b, 16)})`), 'Send is the accent blue', sendColor);
await shot(out, 'bt22-ready-light-1280');

// The picker: names in purple; the offline one greyed with Offline and not tickable
await click(`${panel}.querySelector('.ab-to')`);
report(await until(`!!${panel}.querySelector('.ab-agents')`, 2000), 'the recipient opens the picker');
const rows = await ev(`[...${panel}.querySelectorAll('.ab-agent')].map(l=>[l.querySelector('.ab-name').textContent, l.querySelector('input').checked, l.querySelector('input').disabled, l.querySelector('.ab-dead')?.textContent ?? ''])`);
report(JSON.stringify(rows) === JSON.stringify([['#md/cto', true, false, ''], ['#md/review', false, false, ''], ['#md/docs', false, true, 'Offline']]), 'picker: cto ticked, review free, docs Offline and not tickable', rows);
await shot(out, 'bt22-picker-light-1280');
// untick cto: nobody chosen — "Choose agent ▾", plain "Select an agent…", Send off
await click(`${panel}.querySelector('.ab-agent input')`);
await click(`${panel}.querySelector('.ab-to')`);
report(await until(`${panel}.querySelector('.ab-to').textContent.trim() === 'Choose agent▾'`, 2000), 'nobody chosen: Choose agent ▾');
const none = await ev(`(()=>{const n=${panel}.querySelector('.ab-notice');return [n?.className, n?.textContent.trim(), !!n?.querySelector('svg')]})()`);
report(JSON.stringify(none) === JSON.stringify(['ab-notice ', 'Select an agent to send this note.', false]), 'nobody chosen: plain text, no triangle', none);
report(await ev(`${sendBtn}.disabled`), 'Send is off');
await shot(out, 'bt22-none-light-1280');

// 🎯 on the page: Send acts on them; the count right after Send only when positive (BT-D13)
await openPanel(1280, 900, 'light');
report(await ev(`!${panel}.querySelector('.ab-tgt') && ${sendBtn}.getAttribute('aria-label') === 'Send'`), '0 🎯: no count beside Send');
await ev(`document.activeElement?.blur()`);
await pressA();
await click(`${item('Q1')}.querySelector('.tgt')`);
await until(`(${item('Q1')}?.dataset.k ?? '').includes('🎯')`, 4000);
await click(`${item('Q2')}.querySelector('.tgt')`);
await until(`(${item('Q2')}?.dataset.k ?? '').includes('🎯')`, 4000);
await ev(`document.activeElement?.blur()`);
await pressA();
await until(`!!${panel}?.querySelector('.ab-tgt')`, 3000);
const after = await ev(`(()=>{const b=${sendBtn};return [b.nextElementSibling?.className, b.nextElementSibling?.textContent.trim(), b.getAttribute('aria-label'), b.title]})()`);
report(after[0] === 'ab-tgt' && after[1] === '🎯 2' && after[2] === 'Send with 2 🎯' && /act on the 2 🎯/.test(after[3]), '🎯 2 right after Send; its name and tooltip say so', after);
await shot(out, 'bt22-target-light-1280');
// Ctrl ↵ sends the page and the note; then a reply comes: blue on the right, purple on the left with the robot
await ev(`${panel}.querySelector('textarea').focus()`);
await send('Input.insertText', { text: 'Does the test cover Friday?' });
await key('Enter', 'Enter', 2, 13);
for (let i = 0; i < 30 && !sent.length; i++) await Bun.sleep(100);
report(sent.length === 1 && sent[0]!.action === 'updated' && sent[0]!.note === 'Does the test cover Friday?' && JSON.stringify(sent[0]!.targets) === '["#md/cto"]', 'Ctrl ↵: one send — the note, to #md/cto', sent);
report(await until(`${panel}.querySelector('.ab-line')?.textContent === 'Sending…' || ${panel}.querySelector('.ab-line')?.textContent === 'Waiting for a reply…'`, 2000), 'waiting: grey text');
const wait = await ev(`getComputedStyle(${panel}.querySelector('.ab-line')).color === getComputedStyle(${panel}.querySelector('.ab-meta')).color`);
report(wait, 'waiting is the muted grey');
await click(`${item('Q1')}.querySelector('.tgt')`);
await until(`!(${item('Q1')}?.dataset.k ?? '').includes('🎯')`, 4000);
await click(`${item('Q2')}.querySelector('.tgt')`);
await until(`!(${item('Q2')}?.dataset.k ?? '').includes('🎯')`, 4000);
report(await until(`!${panel}.querySelector('.ab-tgt') && ${sendBtn}.getAttribute('aria-label') === 'Send'`, 3000), 'back to 0 🎯: the count goes');
const now = Date.now();
const chat = {
  sent: [
    { job: 'j1', action: 'updated', note: 'Does the test cover Friday?', targets: ['#md/cto'], at: now - 60000 },
    { job: 'j2', action: 'updated', note: 'Show me that test.', targets: ['#md/cto'], at: now - 30000 },
    { job: 'j3', action: 'updated', note: 'And the release notes?', targets: ['#md/cto'], at: now - 10000 },
  ],
  events: [
    { job: 'j1', to: '#md/cto', kind: 'sent', at: now - 59000 },
    { job: 'j1', to: '#md/cto', kind: 'answer', body: 'It covers weekdays. Friday has a separate test.', at: now - 50000 },
    { job: 'j2', to: '#md/cto', kind: 'timeout', at: now - 20000 },
    { job: 'j3', to: '#md/cto', kind: 'sent', at: now - 9000 },
  ],
};
JOBS.j3 = [chat.events[3]];
await openPanel(1280, 900, 'light', chat);
await until(`!!${panel}.querySelector('.ab-msg.agent')`, 3000);
const msgs = await ev(`[...${panel}.querySelectorAll('.ab-msg, .ab-line')].map(m=>{const r=m.getBoundingClientRect(),p=${panel}.querySelector('.ab-log').getBoundingClientRect();return [m.className, Math.round(r.left-p.left) < 30 ? 'left' : 'right', m.innerText.replace(/\\s+/g,' ').trim()]})`);
report(msgs[0]?.[0] === 'ab-msg me' && msgs[0]?.[1] === 'right', 'the reader: right', msgs[0]);
report(msgs[1]?.[0] === 'ab-msg agent' && msgs[1]?.[1] === 'left' && (await ev(`${panel}.querySelector('.ab-msg.agent .ab-text').textContent`)).startsWith('It covers weekdays'), 'the agent: left, its text after the robot', msgs[1]);
report(await ev(`!!${panel}.querySelector('.ab-msg.agent .ab-bot svg') && !${panel}.querySelector('.ab-msg.me .ab-bot')`), 'the robot only on the agent');
report(await ev(`!!${panel}.querySelector('.ab-msg.me .ab-meta svg')`), 'the person icon by the time on the reader');
const bg = await ev(`[getComputedStyle(${panel}.querySelector('.ab-msg.me')).backgroundColor, getComputedStyle(${panel}.querySelector('.ab-msg.agent')).backgroundColor, getComputedStyle(${panel}.querySelector('.ab-msg.agent')).boxShadow, getComputedStyle(${panel}.querySelector('.ab-msg.agent')).borderLeftWidth]`);
/** r, g, b of an `rgb(…)` or `color(srgb …)` value, on one scale. */
const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number).slice(0, 3);
const [r1, g1, b1] = rgb(bg[0]);
const [r2, g2, b2] = rgb(bg[1]);
report(b1! > r1! && b1! > g1!, 'the reader in blue', bg[0]);
report(r2! > g2! && b2! > g2!, 'the agent in purple', bg[1]);
report(bg[2] === 'none' && bg[3] === '0px', 'no side rail', bg.slice(2));
const timeout = await ev(`(()=>{const l=[...${panel}.querySelectorAll('.ab-line.error')][0];return l?[l.textContent.trim(), !!l.querySelector('svg'), getComputedStyle(l).color]:null})()`);
report(timeout?.[0] === 'No reply in 10 minutes.' && timeout[1], 'no reply: red text with the triangle', timeout);
report(await ev(`[...${panel}.querySelectorAll('.ab-line')].at(-1).textContent === 'Waiting for a reply…'`), 'the last one: Waiting for a reply…');
await shot(out, 'bt22-chat-light-1280');
await openPanel(1280, 900, 'dark', chat);
await until(`!!${panel}.querySelector('.ab-msg.agent')`, 3000);
await shot(out, 'bt22-chat-dark-1280');
await openPanel(390, 844, 'dark', chat);
await until(`!!${panel}.querySelector('.ab-msg.agent')`, 3000);
await shot(out, 'bt22-chat-dark-390');

// An offline agent chosen: red, the triangle, Choose another agent + Copy link; the draft kept
INFO.default = ['#md/docs'];
await openPanel(1280, 900, 'light');
await ev(`${panel}.querySelector('textarea').focus()`);
await send('Input.insertText', { text: 'Check the two findings.' });
const off = await ev(`(()=>{const n=${panel}.querySelector('.ab-notice');return [n?.className, n?.querySelector('p')?.textContent.trim(), !!n?.querySelector('svg'), [...(n?.querySelectorAll('.ab-links > *') ?? [])].map(a=>a.textContent.trim())]})()`);
report(JSON.stringify(off) === JSON.stringify(['ab-notice error', 'This agent is offline.', true, ['Choose another agent', 'Copy link']]), 'offline: red, triangle, two ways on', off);
report(await ev(`${sendBtn}.disabled`), 'Send is off');
await click(`[...${panel}.querySelectorAll('.ab-links > *')][0]`);
report(await until(`!!${panel}.querySelector('.ab-agents')`, 2000), 'Choose another agent opens the picker');
report((await ev(`${panel}.querySelector('textarea').value`)) === 'Check the two findings.', 'the draft is kept');
await click(`${panel}.querySelector('.ab-to')`);
await shot(out, 'bt22-offline-light-1280');

// The bus unreachable: red, the triangle, Connection settings (a real link) + Copy link
INFO.default = ['#md/cto'];
INFO.connected = false;
INFO.error = 'connect ENOENT';
await openPanel(1280, 900, 'light');
const unr = await ev(`(()=>{const n=${panel}.querySelector('.ab-notice');return [n?.className, n?.querySelector('p')?.textContent.trim(), !!n?.querySelector('svg'), [...(n?.querySelectorAll('.ab-links > *') ?? [])].map(a=>a.tagName+':'+a.textContent.trim()+':'+(a.getAttribute('href') ?? ''))]})()`);
report(JSON.stringify(unr) === JSON.stringify(['ab-notice error', 'Agent Bus is unreachable.', true, ['A:Connection settings:/settings?tab=instance', 'BUTTON:Copy link:']]), 'unreachable: red, triangle, Connection settings link + Copy link', unr);
report(await ev(`${sendBtn}.disabled`), 'Send is off');
await shot(out, 'bt22-unreachable-light-1280');
await openPanel(1280, 900, 'dark');
await shot(out, 'bt22-unreachable-dark-1280');
await openPanel(390, 844, 'light');
await shot(out, 'bt22-unreachable-light-390');
INFO.connected = true;
INFO.error = undefined;

// The flow run bar (doc/qa-ask.md#flow-run): rows waiting on a person carry the action edge, the outcomes hang from
// the note — Done filled, Failed red, Cancel run at the far right — and cancelling asks again
FLOW = {
  runId: 'r1', version: 1, status: 'running', node: { id: 'verify', title: 'Verify the release', outcomes: ['complete', 'blocked', 'failed'] }, holds: [],
  evidence: [{ label: 'Build log', status: 'missing', note: '', required: true }, { label: 'Test report', status: 'supplied', note: '', required: true }],
  questions: [{ id: 'Q1', title: 'Has the owner reviewed the release?', required: true, status: 'unanswered' }, { id: 'Q2', title: 'Are checks green?', required: true, status: 'answered' }],
  canAct: true,
};
const fbar = `document.querySelector('.flow-bar')`;
const openRun = async (w: number, h: number, scheme: string) => {
  await open('/repo/bt.md', `!!document.querySelector('.flow-bar')`, w, h, scheme);
  await ev(`${fbar}.scrollIntoView({ block: 'start' })`);
};
await openRun(1280, 900, 'light');
const fhead = await ev(`[...${fbar}.querySelectorAll('.flow-bar-head > *')].map(x=>x.textContent.trim())`);
report(JSON.stringify(fhead) === JSON.stringify(['Verify the release', 'In progress']), 'run: the step, then In progress', fhead);
const frows = await ev(`[...${fbar}.querySelectorAll('.flow-items li')].map(l=>[l.querySelector('.flow-label').textContent.replace(/\s+/g,' ').trim(), l.classList.contains('wait-me'), l.querySelector('button').textContent.trim()])`);
report(JSON.stringify(frows.map((r: unknown[]) => r[1])) === '[true,false,true,false]' && frows[0][2] === 'Mark supplied' && frows[3][2] === 'Reopen', 'the action edge on the missing log and the open question only', frows);
const qcol = await ev(`[...${fbar}.querySelectorAll('.flow-q')].map(q=>getComputedStyle(q).color)`);
report(qcol[0] !== qcol[1], 'the open ? and the answered ? differ in color', qcol);
const ftabs = await ev(`[...${fbar}.querySelectorAll('.field-tabs > button')].map(b=>b.textContent.trim()+(b.classList.contains('primary')?'*':''))`);
report(JSON.stringify(ftabs) === JSON.stringify(['✓ Done*', '⛔ Blocked', '✕ Failed', 'Cancel run']), 'tabs: Done filled, Blocked, Failed, Cancel run', ftabs);
const ends = await ev(`(()=>{const t=${fbar}.querySelector('.flow-text').getBoundingClientRect(),c=[...${fbar}.querySelectorAll('.field-tabs > button')].at(-1).getBoundingClientRect();return [Math.round(t.right), Math.round(c.right), Math.round(c.top - t.bottom)]})()`);
report(Math.abs(ends[0] - ends[1]) <= 1 && Math.abs(ends[2]) <= 1, 'Cancel run at the far right, the tabs hang from the note', ends);
await shot(out, 'bt22-run-light-1280');
// an outcome without a note: refused, red with the triangle, nothing sent
await click(`${fbar}.querySelector('.field-tabs > button.primary')`);
const ferr = await ev(`(()=>{const e=${fbar}.querySelector('.flow-error');return e?[e.textContent.trim(), !!e.querySelector('svg')]:null})()`);
report(!!ferr && ferr[1] && flowEvents.length === 0, 'no note: an error with the triangle, nothing sent', ferr);
// Cancel run → "Cancel this run?" with the edge; Esc goes back; Confirm cancel sends the note as the reason
await click(`[...${fbar}.querySelectorAll('.field-tabs > button')].at(-1)`);
const conf = await ev(`[${fbar}.classList.contains('wait-me'), ${fbar}.querySelector('.flow-confirm')?.textContent, [...${fbar}.querySelectorAll('.field-tabs > button')].map(b=>b.textContent.trim()), ${fbar}.querySelectorAll('.flow-items').length]`);
report(JSON.stringify(conf) === JSON.stringify([true, 'Cancel this run?', ['Confirm cancel', 'Esc'], 0]), 'cancelling: the question with the edge, Confirm cancel and Esc', conf);
await ev(`${fbar}.querySelector('.flow-text').focus()`);
await send('Input.insertText', { text: 'The release was postponed.' });
await shot(out, 'bt22-cancel-light-1280');
await ev(`${fbar}.querySelector('.flow-text').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
report(await until(`!${fbar}.querySelector('.flow-confirm') && !${fbar}.classList.contains('wait-me') && ${fbar}.querySelector('.flow-text').value === 'The release was postponed.'`, 2000), 'Esc: back to the run, the note kept');
await openRun(1280, 900, 'dark');
await shot(out, 'bt22-run-dark-1280');
await openRun(390, 844, 'light');
const narrow = await ev(`(()=>{const t=${fbar}.querySelector('.flow-text').getBoundingClientRect(),c=[...${fbar}.querySelectorAll('.field-tabs > button')].at(-1).getBoundingClientRect();return Math.round(t.right) - Math.round(c.right)})()`);
report(Math.abs(narrow) <= 1, 'phone: Cancel run still at the far right', narrow);
await shot(out, 'bt22-run-light-390');
// a finished run: the glyph and the word first, no tabs
FLOW.status = 'complete';
await openRun(1280, 900, 'light');
const done = await ev(`[[...${fbar}.querySelectorAll('.flow-bar-head > *')].map(x=>x.textContent.trim()), !!${fbar}.querySelector('.field-tabs')]`);
report(JSON.stringify(done) === JSON.stringify([['✓ Done', 'Verify the release'], false]), 'finished: ✓ Done, the step, no tabs', done);
await shot(out, 'bt22-run-done-light-1280');
FLOW = null;

await Bun.write(FILE, ORIGINAL);
finish();
