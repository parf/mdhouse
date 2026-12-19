// BT.21: a refused save (409 stale, 403 read-only) leaves the form open with focus back in its field, so Esc works
// without a click — the Q&A form by Ctrl+Enter and by its button, and the ＋ Add form. /api/qa and /api/insert are
// answered at the page's fetch (CDP Fetch). Inside safe-smoke --rw with CHROME=…/chrome-mouse.sh. Usage: bun bt21-focus-check.ts
import { ev, finish, key, open, report, root, send, until, ws } from './cdp-lib';
const FILE = `${root}/bt.md`;
const ORIGINAL = await Bun.file(FILE).text();
const ready = `!!document.querySelector('.md li.item')`;
const item = (id: string) => `[...document.querySelectorAll('.md li.item')].find(l=>l.querySelector('.iid')?.textContent===${JSON.stringify(id)})`;
let status = 409;
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data as string);
  if (m.method === 'Page.javascriptDialogOpening') return send('Page.handleJavaScriptDialog', { accept: true });
  if (m.method !== 'Fetch.requestPaused') return;
  const body = status === 409 ? { error: 'stale', reason: 'stale' } : { error: 'read-only' };
  return send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: status, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from(JSON.stringify(body)).toString('base64') });
});
await send('Page.enable');
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/qa', requestStage: 'Request' }, { urlPattern: '*/api/insert', requestStage: 'Request' }] });
for (const [how, code] of [['Ctrl+Enter', 409], ['Ctrl+Enter', 403], ['click', 409]] as const) {
  status = code;
  await open('/repo/bt.md', ready);
  await ev(`${item('Q4')}.querySelector('span.g-btn').click()`);
  await until(`!!document.querySelector('.qa-edit textarea')`);
  await ev(`document.querySelector('.qa-edit textarea').focus()`);
  await send('Input.insertText', { text: 'my answer' });
  if (how === 'click') await ev(`document.querySelector('.qa-edit .bar .save').click()`);
  else await key('Enter', 'Enter', 2, 13);
  await until(`!!document.querySelector('.qa-edit .answer-note')`, 6000);
  await Bun.sleep(1000);
  const a = await ev(`[document.activeElement?.tagName, document.querySelector('.qa-edit textarea')?.value, document.querySelector('.qa-edit .answer-note')?.textContent]`);
  report(a[0] === 'TEXTAREA' && a[1] === 'my answer', `${how} → ${code}: focus back in the field, text kept`, a);
  await key('Escape', 'Escape', 0, 27);
  report(await until(`!!document.querySelector('.qa-edit .discard')`, 2000), `${how} → ${code}: Esc then asks Discard draft?`);
  await ev(`document.querySelector('.qa-edit .discard .drop')?.click()`);
}
// the ＋ Add form
status = 409;
await open('/repo/bt.md', ready);
if (!(await ev(`document.querySelector('.md h2 .heading-add[data-where=below]')?.getBoundingClientRect().width`))) await ev(`[...document.querySelectorAll('.md h2 :is(.heading-add-more, .heading-more)')].find((b) => b.getBoundingClientRect().width)?.click()`);
await ev(`document.querySelector('.md h2 .heading-add[data-where=below]').click()`);
await until(`!!document.querySelector('.add-editor textarea')`);
await ev(`document.querySelector('.add-editor textarea').focus()`);
await send('Input.insertText', { text: 'added words' });
await key('Enter', 'Enter', 2, 13);
await until(`!!document.querySelector('.add-editor .answer-note')`, 6000);
await Bun.sleep(1000);
const b = await ev(`[document.activeElement?.tagName, document.querySelector('.add-editor textarea')?.value]`);
report(b[0] === 'TEXTAREA' && b[1] === 'added words', '＋ Add → 409: focus back in the field, text kept', b);
await key('Escape', 'Escape', 0, 27);
report(await until(`!document.querySelector('.add-editor')`, 2000), '＋ Add → 409: Esc then cancels');
report((await Bun.file(FILE).text()) === ORIGINAL, 'nothing was written');
await Bun.write(FILE, ORIGINAL);
finish();
