// The plan dialog acceptance check (PF.3–PF.5, PF.7–PF.10), run inside safe-smoke with a fake bus:
//   B=$(mktemp -d /tmp/mdhfb-XXXX); bun Plans/project-flow/scripts/fake-bus.ts $B/bus.sock $B/log &
//   bun scripts/safe-smoke.ts --fixtures <dir> --rw --cdp --agent-bus $B/bus.sock --timeout 150 -- \
//     bun Plans/project-flow/scripts/dialog-check.ts <out-prefix>
// Every step waits on a page condition, never a fixed time; any failed condition fails the check.
import { join } from 'node:path';

const out = process.argv[2]!;
const url = process.env.MDH_URL!;
const root = process.env.MDH_ROOT!;
const doc = `${url}/repo/Plans/search-filters/BRAINSTORM.md`;
const file = join(root, 'Plans', 'search-filters', 'BRAINSTORM.md');

/** A page step that resolves once `cond` holds and throws after 15 s. */
const until = (cond: string) =>
  `(async () => { for (let i = 0; i < 150; i++) { if (${cond}) return 'ok'; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timeout: ' + ${JSON.stringify(cond)}); })()`;
const bar = `(document.querySelector('.dialog-bar')?.textContent ?? '')`;
const button = (label: string) => `[...document.querySelectorAll('.dialog-bar button')].find((b) => b.textContent.includes(${JSON.stringify(label)}))`;

async function page(name: string, target: string, size: string, scheme: string, ...steps: string[]) {
  const p = Bun.spawn(['bun', 'scripts/cdp.ts', target, `${out}-${name}`, size, scheme, ...steps], { stdout: 'pipe', stderr: 'inherit' });
  const text = await new Response(p.stdout).text();
  process.stdout.write(text.replace(/^/gm, `${name} `));
  if ((await p.exited) !== 0 || /\bERR\b/.test(text)) throw new Error(`${name} failed`);
}

const setName = `(() => { const i = document.querySelector('.plan-name input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Search filters'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`;

// No default agent: create a brainstorm, the bar sends the user to Settings
await page('create', `${url}/repo/?flow=`, '1280,900', 'light',
  until(`document.querySelector('.plan-name input')`), setName,
  `document.querySelector('.plan-new button[type=submit]').click(), true`,
  until(`location.pathname.endsWith('/BRAINSTORM.md') && ${bar}.includes('0 of 13 answered')`),
  until(`${bar}.includes('No default agent') && document.querySelector('.dialog-bar a[href*="settings"]')`));

// An answer written to the file moves the count
const text = await Bun.file(file).text();
await Bun.write(file, text.replace(/(- ❓ Q1 [^\n]*\n)/, '$1  > 💬 👤tester People filter by date.\n'));
await page('answer', doc, '1280,900', 'light', until(`${bar}.includes('1 of 13 answered')`));

// A default agent: Send to AI → "AI is writing" → the agent's round lands → idle again
await page('send', doc, '1280,900', 'light',
  `fetch('/api/ab/default', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ names: ['#claude/fake@h'] }) }).then((r) => r.ok)`,
  'location.reload(), true',
  until(`${button('Send to AI')} && !${button('Send to AI')}.disabled`),
  `${button('Send to AI')}.click(), true`,
  until(`${bar}.includes('AI is writing') && ${button('Generate plan')}.disabled`),
  until(`${bar}.includes('1 of 14 answered') && !${bar}.includes('AI is writing') && !${button('Send to AI')}.disabled`));

// PF.7: Ask more questions → a second round; the button waits while the AI writes
const shown = (id: string) => `(document.getElementById(${JSON.stringify(id)})?.offsetParent != null)`;
await page('more', doc, '1280,900', 'light',
  until(`${button('Ask more questions')} && !${button('Ask more questions')}.disabled`),
  `${button('Ask more questions')}.click(), true`,
  until(`${bar}.includes('AI is writing') && ${button('Ask more questions')}.disabled && ${button('Send to AI')}.disabled`),
  until(`${bar}.includes('1 of 16 answered') && !${bar}.includes('AI is writing') && ${shown('G2.2')} && !${button('Ask more questions')}.disabled`));

// PF.8: a "don't know" stays open and on the page; Hide folds only the untouched Grill-Me questions, and keeps it after a reload
const answered = (await Bun.file(file).text()).replace(/(- ❓ G2\.1 [^\n]*\n)/, "$1  > 💬 ⚠️ 👤tester don't know\n");
await Bun.write(file, answered);
await page('hide', doc, '1280,900', 'light',
  until(`${bar}.includes('Hide 2 unanswered')`),
  `${button('Hide 2 unanswered')}.click(), true`,
  until(`${bar}.includes('Show 2 hidden') && !${shown('G1.1')} && !${shown('G2.2')} && ${shown('G2.1')} && ${shown('Q1')} && ${shown('Q2')}`),
  'location.reload(), true',
  until(`${bar}.includes('Show 2 hidden') && !${shown('G2.2')} && ${shown('G2.1')}`));
if ((await Bun.file(file).text()) !== answered) throw new Error('hide changed the file');
await page('hide-dark', doc, '390,844', 'dark', until(`${bar}.includes('Show 2 hidden') && ${button('Ask more questions')}`));

// PF.7: the AI ends the session — the bar says so and stops offering more rounds
await page('end', doc, '1280,900', 'light',
  until(`${button('Ask more questions')} && !${button('Ask more questions')}.disabled`),
  `${button('Ask more questions')}.click(), true`,
  until(`${bar}.includes('No more questions') && !${button('Ask more questions')} && !${bar}.includes('AI is writing')`),
  `${button('Show 2 hidden')}.click(), true`,
  until(`${bar}.includes('Hide 2 unanswered') && ${shown('G2.2')}`));

// Generate plan: the plan line lands; Generate goes, Finish comes, Send to AI now proposes plan changes
await page('generate', doc, '1280,900', 'light',
  until(`${button('Generate plan')} && !${button('Generate plan')}.disabled`),
  `${button('Generate plan')}.click(), true`,
  until(`!${button('Generate plan')} && ${button('Finish brainstorm')} && !${button('Finish brainstorm')}.disabled && ${bar}.includes('No more questions')`),
  until(`${button('Send to AI')}.title.includes('plan changes')`));

// PF.9: Accept all on the plan's Suggestions — a stale answer stops the run and says how far it got
const plan = `${url}/repo/Plans/search-filters/README.md`;
const planFile = join(root, 'Plans', 'search-filters', 'README.md');
const all = `document.querySelector('.heading-accept-all')`;
const stale409 = `(() => { const f = window.fetch; let n = 0; window.fetch = (u, o) => String(u).includes('/api/qa') && o?.method === 'POST' && ++n === 2 ? Promise.resolve(new Response(JSON.stringify({ error: 'the file changed since this page was loaded', reason: 'stale' }), { status: 409, headers: { 'content-type': 'application/json' } })) : f(u, o); return true; })()`;
await page('plan-stale', plan, '1280,900', 'light',
  until(`${all}?.textContent.includes('Accept all 3')`),
  stale409,
  `${all}.click(), true`,
  until(`document.querySelector('.task-note')?.textContent.includes('Accepted 1 of 3') && ${all}?.textContent.includes('Accept all 2') && !${all}.disabled`));
if ((await Bun.file(planFile).text()).match(/✅ 💡👾/g)?.length !== 1) throw new Error('stale run: expected exactly one accepted 💡');
await page('plan-dark', plan, '390,844', 'dark', until(`${all}?.textContent.includes('Accept all 2')`), `${all}.scrollIntoView(), true`);
await page('plan-accept', plan, '1280,900', 'light',
  until(`${all}?.textContent.includes('Accept all 2')`),
  `${all}.click(), true`,
  until(`!${all} && !document.querySelector('.md button.accept') && !document.querySelector('.task-note')`));
if ((await Bun.file(planFile).text()).match(/✅ 💡👾/g)?.length !== 3) throw new Error('accept all: expected three accepted 💡');

// PF.10: Finish brainstorm → the bar shows the brainstorm finished and offers no AI step
await page('finish', doc, '1280,900', 'light',
  until(`${button('Finish brainstorm')} && !${button('Finish brainstorm')}.disabled`),
  `${button('Finish brainstorm')}.click(), true`,
  until(`${bar}.includes('AI is writing') && ${button('Finish brainstorm')}.disabled`),
  until(`${bar}.includes('Finished — the answers are in the plan') && !document.querySelector('.dialog-bar .flow-go') && !${bar}.includes('AI is writing')`));

// Narrow and dark: the bar stays on screen while the page scrolls
await page('narrow', doc, '390,844', 'dark',
  until(`${bar}.includes('Finished')`),
  `[...document.querySelectorAll('[data-k]')].pop().scrollIntoView(), true`,
  until(`(() => { const r = document.querySelector('.dialog-bar').getBoundingClientRect(); return r.top >= 0 && r.bottom < 200; })()`));
await page('narrow-light', doc, '720,900', 'light', until(`${bar}.includes('Finished')`));
console.log('dialog check: ok');
