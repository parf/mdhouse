// The Run Flow sections check (PF.19–PF.22, PF.24, PF.28–PF.30), run inside safe-smoke with a fake bus:
//   B=$(mktemp -d /tmp/mdhfb-XXXX); bun Plans/project-flow/scripts/fake-bus.ts $B/bus.sock $B/log &
//   bun scripts/safe-smoke.ts --fixtures <dir> --rw --cdp --agent-bus $B/bus.sock --timeout 150 -- \
//     bun Plans/project-flow/scripts/runflow-check.ts <out-prefix>
// Every step waits on a page condition, never a fixed time; any failed condition fails the check.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2]!;
const url = process.env.MDH_URL!;
const root = process.env.MDH_ROOT!;
const flow = `${url}/repo/?flow=`;

/** A page step that resolves once `cond` holds and throws after 15 s. */
const until = (cond: string) =>
  `(async () => { for (let i = 0; i < 150; i++) { if (${cond}) return 'ok'; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timeout: ' + ${JSON.stringify(cond)}); })()`;
const section = (name: string) => `[...document.querySelectorAll('.flow-section')].find((s) => s.querySelector('h2')?.textContent === ${JSON.stringify(name)})`;
const text = (name: string) => `(${section(name)}?.textContent ?? '')`;
const step = (s: string) => `document.querySelector('button[data-step="${s}"]')`;

async function page(name: string, target: string, size: string, scheme: string, ...steps: string[]) {
  const p = Bun.spawn(['bun', 'scripts/cdp.ts', target, `${out}-${name}`, size, scheme, ...steps], { stdout: 'pipe', stderr: 'inherit' });
  const got = await new Response(p.stdout).text();
  process.stdout.write(got.replace(/^/gm, `${name} `));
  if ((await p.exited) !== 0 || /\bERR\b/.test(got)) throw new Error(`${name} failed`);
}

/** The one issues file the fake agent wrote. */
const issuesFile = () => {
  const dir = join(root, 'Plans', 'issues');
  const month = readdirSync(dir)[0]!;
  return join(dir, month, readdirSync(join(dir, month))[0]!);
};

// No default agent: four sections; each AI button says why; Plans still creates; All flows opens the runner in place
await page('blocked', flow, '1280,900', 'light',
  until(`[...document.querySelectorAll('.flow-section h2')].map((h) => h.textContent).join() === 'Plans,Issues,Docs,Work report'`),
  until(`document.querySelector('.flow-ai-note')?.textContent.includes('No default agent') && document.querySelector('.flow-ai-note a[href*="settings"]')`),
  until(`${step('detect')}.disabled && ${step('resolve')}.disabled && ${step('report')}.disabled && ${step('docs-new')}.disabled`),
  until(`document.querySelector('.plan-name input') && !document.querySelector('.flow-on')`),
  `document.querySelector('.flow-all-toggle').click(), true`,
  until(`document.querySelector('.flow-on')?.offsetParent != null && document.querySelector('.flow-all-toggle').getAttribute('aria-expanded') === 'true'`));

// A default agent: Detect → "AI is writing" → the issues file lands; Resolve waits for triage
await page('detect', flow, '1280,900', 'light',
  `fetch('/api/ab/default', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ names: ['#claude/fake@h'] }) }).then((r) => r.ok)`,
  'location.reload(), true',
  until(`${step('detect')} && !${step('detect')}.disabled && !document.querySelector('.flow-ai-note')`),
  until(`${text('Issues')}.includes('No issues file yet')`),
  `${step('detect')}.click(), true`,
  until(`${text('Issues')}.includes('AI is writing') && ${step('detect')}.disabled`),
  until(`${text('Issues')}.includes('0 to resolve · 2 untriaged') && !${text('Issues')}.includes('AI is writing') && ${text('Issues')}.includes('Nothing triaged yet') && ${step('resolve')}.disabled`));

// The person accepts one fix on the issues page (here: in the file) → Resolve 1 issue → the agent marks it ✅
const file = issuesFile();
await Bun.write(file, (await Bun.file(file).text()).replace('  > 💡👾 Fix one.', '  > ✅ 💡👾 Fix one.'));
await page('resolve', flow, '1280,900', 'light',
  until(`${step('resolve')}?.textContent === 'Resolve 1 issue' && !${step('resolve')}.disabled && ${text('Issues')}.includes('1 to resolve · 1 untriaged')`),
  `${step('resolve')}.click(), true`,
  until(`${text('Issues')}.includes('AI is writing') && ${step('resolve')}.disabled`),
  until(`${text('Issues')}.includes('0 to resolve · 1 untriaged') && !${text('Issues')}.includes('AI is writing')`));
if (!/^- ✅ 🟠 A1 /m.test(await Bun.file(file).text())) throw new Error('resolve: A1 not marked ✅');

// Code review → its file lands and the section links it
await page('report', flow, '1280,900', 'light',
  until(`${step('report')} && !${step('report')}.disabled`),
  `${step('report')}.click(), true`,
  until(`${text('Work report')}.includes('Latest code review') && !${text('Work report')}.includes('AI is writing')`));

// This week: a second report into the same day file
await page('week', flow, '1280,900', 'light',
  until(`${step('report-week')} && !${step('report-week')}.disabled`),
  `${step('report-week')}.click(), true`,
  until(`${text('Work report')}.includes('AI is writing')`),
  until(`!${text('Work report')}.includes('AI is writing')`));

// Feature delivery → its own file and link
await page('delivery', flow, '1280,900', 'light',
  until(`${step('delivery')} && !${step('delivery')}.disabled && ${step('delivery')}.textContent.includes('Feature delivery')`),
  `${step('delivery')}.click(), true`,
  until(`${text('Work report')}.includes('Latest delivery report') && !${text('Work report')}.includes('AI is writing')`));

// Plan the project: the Project brainstorm opens with its bar; Plan something new does not offer the Project template
await page('project', flow, '1280,900', 'light',
  until(`document.querySelector('.plan-kinds') && ![...document.querySelectorAll('.plan-kind')].some((k) => k.textContent.includes('Project'))`),
  `[...document.querySelectorAll('.flow-plan-project button')][0].click(), true`,
  until(`location.pathname.endsWith('/Plans/project/BRAINSTORM.md') && (document.querySelector('.dialog-bar')?.textContent ?? '').includes('0 of 11 answered')`),
  'history.back(), true',
  until(`document.querySelector('.flow-plan-project button')`),
  `document.querySelector('.flow-plan-project button').click(), true`,
  until(`location.pathname.endsWith('/Plans/project/BRAINSTORM.md')`));

// Dark, narrow, phone
await page('dark', flow, '1280,900', 'dark', until(`${text('Issues')}.includes('Latest issues')`));
await page('narrow', flow, '720,900', 'light', until(`${text('Issues')}.includes('Latest issues')`));
await page('phone', flow, '390,844', 'dark', until(`${text('Issues')}.includes('Latest issues')`), `${section('Work report')}.scrollIntoView(), true`);
console.log('runflow check: ok');
