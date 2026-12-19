// BT.21 (doc/qa-ask.md#replies-and-drafts, #voice-input): the Discard draft? card (the draft, Keep first and filled,
// a red Discard), the External editor notice (Opened <file>, Back first, Close), a microphone error in red with an
// alert triangle that keeps the text, and the saved line (✓ Saved · On this page only, then Next ? and Ask AI at the
// right). Speech recognition and the bus are faked in the page: no microphone, no daemon.
// Inside safe-smoke --rw with CHROME=…/chrome-mouse.sh. Usage: bun bt21-check.ts <shots-dir>
import { ev, finish, key, open, report, root, send, shot, until, ws } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
const area = `document.querySelector('.qa-edit textarea')`;
const danger = `(()=>{const p=document.createElement('span');p.style.color='var(--danger)';document.querySelector('.md').append(p);const c=getComputedStyle(p).color;p.remove();return c})()`;

// the bus: Ask AI on, so the saved line offers it
const b64 = (s: string) => Buffer.from(s).toString('base64');
const fulfill = (requestId: string, body: unknown) =>
  send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: b64(JSON.stringify(body)) });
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
  if (u.pathname === '/api/ab' && u.searchParams.has('root'))
    return fulfill(requestId, { enabled: true, me: '#mdhouse', socket: 'sandbox', connected: true, default: ['#claude/alpha'], filter: [], endpoint: 'unix:sandbox', source: 'instance', agents: [{ name: '#claude/alpha', descr: '', alive: true }] });
  if (u.pathname.startsWith('/api/ab/')) return fulfill(requestId, { events: [] });
  return send('Fetch.continueRequest', { requestId });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/doc*', requestStage: 'Response' }, { urlPattern: '*/api/ab*', requestStage: 'Request' }] });
// a recognizer that fails as a machine without a microphone does
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.SpeechRecognition = class { start() { setTimeout(() => { this.onerror?.({ error: 'audio-capture' }); this.onend?.(); }, 50); } stop() {} abort() {} };`,
});

const openQ2 = async () => {
  await ev(`${item('Q2')}.querySelector('span.g-btn').click()`);
  await until(`!!${area}`);
  await ev(`${area}.focus()`);
};

await open('/repo/bt.md', ready);
await openQ2();
await send('Input.insertText', { text: 'draft words' });
// Esc with a draft: the card
await key('Escape', 'Escape', 0, 27);
await until(`!!document.querySelector('.qa-edit .discard')`);
await until(`document.activeElement?.classList.contains('keep')`, 2000);
const card = await ev(`(()=>{const d=document.querySelector('.qa-edit .discard');return [d.querySelector('strong').textContent,d.querySelector('.discard-text').textContent,[...d.querySelectorAll('button')].map(b=>b.textContent.trim()).join(' · '),document.activeElement?.className]})()`);
report(card[0] === 'Discard draft?' && card[1] === 'draft words', 'Discard draft? shows the draft', card);
report(card[2] === 'Keep · Discard' && card[3] === 'keep', 'Keep first, focused; then Discard', card);
report(await ev(`getComputedStyle(document.querySelector('.qa-edit .discard .drop')).color === ${danger}`), 'Discard is red (--danger)');
report(await ev(`getComputedStyle(document.querySelector('.qa-edit .discard .keep')).color === 'rgb(255, 255, 255)'`), 'Keep is the filled button');
await shot(out, 'bt21-discard-light-1280');
await ev(`document.querySelector('.qa-edit .discard .keep').click()`);
await until(`!document.querySelector('.qa-edit .discard')`);
report((await ev(`${area}.value`)) === 'draft words', 'Keep: back to the form, the text kept');

// ↗ Open in editor: the External editor notice (the edit: navigation itself is held back — no handler in a test Chrome)
await ev(`document.addEventListener('click', (e) => { if (e.target.closest('.form-edit')) e.preventDefault(); }, true)`);
await ev(`document.querySelector('.qa-edit .more-row .form-edit').click()`);
await until(`!!document.querySelector('.form-opened')`, 3000);
const notice = await ev(`(()=>{const n=document.querySelector('.form-opened');return [n.querySelector('strong').textContent,n.querySelector('.opened-what').textContent,[...n.querySelectorAll('button')].map(b=>b.textContent.trim()).join(' · ')]})()`);
report(notice[0] === 'External editor' && notice[1] === 'Opened bt.md' && notice[2] === 'Back · Close', 'External editor · Opened bt.md · Back · Close', notice);
await shot(out, 'bt21-opened-light-1280');
await ev(`document.querySelector('.form-opened .opened-back').click()`);
await until(`!!${area}`);
report((await ev(`${area}.value`)) === 'draft words', 'Back: the form, the text kept');

// the microphone fails: red, a triangle, the text stays
await ev(`document.querySelector('.qa-edit .voice-btn').click()`);
await until(`!!document.querySelector('.qa-edit .form-error')`, 3000);
const err = await ev(`(()=>{const e=document.querySelector('.qa-edit .form-error');return [e.textContent.trim(),e.getAttribute('role'),!!e.querySelector('svg'),getComputedStyle(e).color===${danger}]})()`);
report(/^Microphone .*\. You can keep typing\.$/.test(err[0]) && err[1] === 'alert' && err[2] && err[3], 'mic error: red, alert triangle, "Microphone …. You can keep typing."', err);
report((await ev(`${area}.value`)) === 'draft words', 'the draft stays after the error');
await shot(out, 'bt21-mic-error-light-1280');

// save: the saved line
await ev(`${area}.focus()`);
await key('Enter', 'Enter', 2, 13);
await until(`!!document.querySelector('.qa-saved')`, 6000);
const saved = await ev(`(()=>{const l=document.querySelector('.qa-saved'),n=l.querySelector('.qa-saved-note'),b=[...l.querySelectorAll('button')];return [n.textContent,n.title,b.map(x=>x.textContent).join(' · '),b.length?b[0].getBoundingClientRect().left>n.getBoundingClientRect().right+40:false]})()`);
report(saved[0] === '✓ Saved On this page only', 'saved line: ✓ Saved On this page only', saved);
report(saved[1] === 'Saved to bt.md · not sent to the AI', 'its tooltip names the file', saved[1]);
report(/^Next \? \(\d+\) · Ask AI$/.test(saved[2]) && saved[3], 'Next ? (n) · Ask AI at the right', saved);
await shot(out, 'bt21-saved-light-1280');
await open('/repo/bt.md', ready, 1280, 900, 'dark');
await ev(`${item('Q4')}.querySelector('span.g-btn').click()`);
await until(`!!${area}`);
await ev(`${area}.focus()`);
await send('Input.insertText', { text: 'draft words' });
await key('Escape', 'Escape', 0, 27);
await until(`!!document.querySelector('.qa-edit .discard')`);
await shot(out, 'bt21-discard-dark-1280');
await ev(`document.querySelector('.qa-edit .discard .drop').click()`);
await Bun.write(FILE, ORIGINAL);
finish();
