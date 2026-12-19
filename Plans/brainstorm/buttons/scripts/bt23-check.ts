// BT.23 (BT-D19): a reply under a checklist task, checked or not, leaves its box as it is. 💬 shows on its own row's
// hover and keyboard focus (not a nested task's), always on touch; an unchecked task has the amber edge; a stale
// page and a read-only folder keep the typed text and say why (refusals faked at the page's fetch). In a quote,
// `> [ ] x` is a task too; a reply turns a one-line `> - [ ] x` into it.
// Inside safe-smoke --rw with CHROME=…/chrome-mouse.sh or chrome-touch.sh. Usage: bun bt23-check.ts <shots-dir> mouse|touch
import { click, ev, finish, key, open, report, root, send, shot, until, ws } from './cdp-lib';
const [out = '.', mode = 'mouse'] = process.argv.slice(2);
const touch = mode === 'touch';
const FILE = `${root}/tasks.md`;
const SRC = '# Tasks\n\n- [ ] open task\n- [x] done task\n- [ ] parent\n  - [ ] child\n\n> - [ ] quoted one\n>\n> [x] quoted done\n';
const read = () => Bun.file(FILE).text();

/** The next task comment is refused with this status, once. */
let refuse: null | { status: number; body: object } = null;
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data as string);
  if (m.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = m.params;
  const body = JSON.parse(request.postData ?? '{}');
  if (refuse && body.op === 'comment') {
    const r = refuse;
    refuse = null;
    return send('Fetch.fulfillRequest', {
      requestId, responseCode: r.status, responseHeaders: [{ name: 'content-type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(r.body)).toString('base64'),
    });
  }
  return send('Fetch.continueRequest', { requestId });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/task', requestStage: 'Request' }] });

const task = (text: string) => `[...document.querySelectorAll('.md li.task-item')].find(l=>[...l.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()===${JSON.stringify(text)}) || l.querySelector(':scope > p')?.textContent.trim()===${JSON.stringify(text)})`;
const btn = (text: string) => `${task(text)}?.querySelector(':scope > .t-reply, :scope > p > .t-reply')`;
const shown = (text: string) => ev(`(()=>{const b=${btn(text)};return !!b && getComputedStyle(b).opacity==='1' && getComputedStyle(b).visibility==='visible'})()`);
const hover = async (text: string) => {
  const p = (await ev(`(()=>{const r=${task(text)}.querySelector('input.task-checkbox').getBoundingClientRect();return [r.right+30,r.top+r.height/2]})()`)) as number[];
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] });
  await Bun.sleep(100);
};
const away = async () => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  await Bun.sleep(100);
};
const type = async (text: string) => {
  await until(`document.activeElement?.tagName==='TEXTAREA'`);
  await send('Input.insertText', { text });
};
const ctrlEnter = () => key('Enter', 'Enter', 2, 13);
const ready = `!!document.querySelector('.md li.task-item .t-reply')`;

for (const theme of touch ? ['light'] : ['light', 'dark']) {
  await Bun.write(FILE, SRC);
  refuse = null;
  const width = touch ? 390 : 1280;
  await open('/repo/tasks.md', ready, width, 900, theme, touch);
  const tag = `${mode} ${theme}`;

  // the amber edge: unchecked rows only
  const edges = await ev(`['open task','done task','parent','child','quoted one','quoted done'].map(t=>getComputedStyle(${task('x').replace('"x"', 't')}, '::before').backgroundColor.includes('233, 173, 32'))`);
  report(edges.join() === 'true,false,true,true,true,false', `${tag}: amber edge on unchecked tasks only`, edges);

  if (touch) {
    const all = await ev(`[...document.querySelectorAll('.t-reply')].map(b=>{const r=b.getBoundingClientRect();return [getComputedStyle(b).opacity, Math.round(r.width), Math.round(r.height)]})`);
    report(all.length === 6 && all.every(([o, w, h]: [string, number, number]) => o === '1' && w >= 44 && h >= 44), `${tag}: 💬 always shown, ≥44px`, all);
  } else {
    report(!(await shown('open task')), `${tag}: 💬 hidden at rest`);
    await hover('open task');
    report(await shown('open task'), `${tag}: hover shows its row's 💬`);
    report(!(await shown('done task')), `${tag}: …and no other row's`);
    await hover('child');
    report((await shown('child')) && !(await shown('parent')), `${tag}: a nested task's hover shows its own 💬, not its parent's`);
    await away();
    await ev(`${task('done task')}.querySelector('input.task-checkbox').focus()`);
    await key('Tab', 'Tab', 0, 9);
    report(await ev(`document.activeElement===${btn('done task')}`), `${tag}: Tab from the box reaches its 💬`);
    report(await shown('done task'), `${tag}: keyboard focus shows it`);
    await shot(out, `bt23-${mode}-${theme}-focus`);
  }

  // a reply on a checked task: the box stays checked
  await click(btn('done task'));
  report(await until(`!!${task('done task')}.querySelector('textarea')`), `${tag}: 💬 opens the form under the checked task`);
  report(await ev(`${task('done task')}.querySelector('.qa-edit-title')?.textContent`) === '💬 Reply', `${tag}: the form is titled 💬 Reply`);
  await type('why so early?');
  await shot(out, `bt23-${mode}-${theme}-form`);
  await ctrlEnter();
  report(await until(`!document.querySelector('.md textarea')`), `${tag}: Ctrl+Enter saves and closes the form`);
  const after1 = await read();
  report(/- \[x\] done task\n  > 💬 (👤\S+ )?why so early\?\n/.test(after1), `${tag}: the reply is quoted under the checked task`, after1);
  report(await until(`${task('done task')}?.querySelector('input.task-checkbox').checked===true && !!${task('done task')}.querySelector('.thread')`), `${tag}: the page shows it, box still checked`);

  // on an unchecked task
  await click(btn('open task'));
  await type('blocked on review');
  await ctrlEnter();
  await until(`!document.querySelector('.md textarea')`);
  const after2 = await read();
  report(/- \[ \] open task\n  > 💬 (👤\S+ )?blocked on review\n/.test(after2), `${tag}: the reply is quoted under the unchecked task, box unchecked`, after2);

  // a reply on a parent goes above its sub-task
  await until(ready);
  await click(btn('parent'));
  await type('split it');
  await ctrlEnter();
  await until(`!document.querySelector('.md textarea')`);
  const after3 = await read();
  report(/- \[ \] parent\n  > 💬 (👤\S+ )?split it\n  - \[ \] child\n/.test(after3), `${tag}: a parent's reply goes above its sub-tasks`, after3);

  // in a quote: `> - [ ] quoted one` becomes `> [ ] quoted one`, the reply on the next quote line; its box ticks
  await until(ready);
  await click(btn('quoted one'));
  await type('why quoted?');
  await ctrlEnter();
  await until(`!document.querySelector('.md textarea')`);
  const after4 = await read();
  report(/\n> \[ \] quoted one\n> 💬 (👤\S+ )?why quoted\?\n>\n> \[x\] quoted done\n$/.test(after4), `${tag}: a quoted task's reply makes it \`> [ ]\``, after4);
  report(await until(`!!${task('quoted one')}?.querySelector('.thread .reply')`), `${tag}: the page shows the quoted task with its reply`);
  const box = `${task('quoted one')}?.querySelector('input.task-checkbox')`;
  report(await until(`${box}?.disabled===false`), `${tag}: a quoted task's box is enabled`, await ev(`${box}?.outerHTML ?? null`));
  await click(box);
  let ticked = '';
  for (let k = 0; k < 30 && !/\n> \[x\] quoted one\n/.test(ticked); k++) {
    await Bun.sleep(100);
    ticked = await read();
  }
  report(/\n> \[x\] quoted one\n> 💬 /.test(ticked), `${tag}: a quoted task ticks in place`, ticked);
  await shot(out, `bt23-${mode}-${theme}-quoted`);

  // refusals keep the text and say why
  for (const [status, body, says] of [
    [409, { error: 'the file changed since this page was loaded', reason: 'stale' }, 'The file changed since this page was loaded'],
    [403, { error: 'read-only: this folder is read-only' }, 'read-only'],
  ] as const) {
    await until(ready);
    await click(btn('child'));
    report(await until(`!!${task('child')}?.querySelector('textarea')`), `${tag}: ${status}: the form opens`);
    await type('kept text');
    refuse = { status, body };
    const before = await read();
    await ctrlEnter();
    const note = await until(`document.querySelector('.answer-host')?.textContent.includes(${JSON.stringify(says)})`);
    report(note, `${tag}: ${status} says why`, await ev(`document.querySelector('.answer-host')?.textContent ?? null`));
    report(await ev(`document.querySelector('.answer-host textarea')?.value==='kept text'`), `${tag}: ${status} keeps the text`);
    report((await read()) === before, `${tag}: ${status} writes nothing`);
    if (status === 409) await shot(out, `bt23-${mode}-${theme}-stale`);
    // a refused save leaves focus on the page (as every Q&A form does): back into the field, then Esc
    await ev(`document.querySelector('.answer-host textarea').focus()`);
    await key('Escape', 'Escape', 0, 27);
    // a draft asks first: confirm discarding it
    if (await until(`!!document.querySelector('.answer-host') && [...document.querySelectorAll('.answer-host button')].some(b=>/discard/i.test(b.textContent))`, 1500)) {
      await click(`[...document.querySelectorAll('.answer-host button')].find(b=>/discard/i.test(b.textContent))`);
    }
    report(await until(`!document.querySelector('.answer-host')`), `${tag}: ${status}: Esc → Discard closes the form`);
  }
  await shot(out, `bt23-${mode}-${theme}-done`);
}
await Bun.write(FILE, SRC);
finish();
