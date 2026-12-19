// The New automation check (PF.26, PF.27), run inside safe-smoke with a fake bus (it keeps schedules and approvals):
//   B=$(mktemp -d /tmp/mdhfb-XXXX); bun Plans/project-flow/scripts/fake-bus.ts $B/bus.sock $B/log &
//   bun scripts/safe-smoke.ts --fixtures <dir> --rw --cdp --agent-bus $B/bus.sock --timeout 150 -- \
//     bun Plans/project-flow/scripts/automation-check.ts <out-prefix>
// Run Flow's ⏰ → New automation with the step picked → Create → the file → Review → Approve → approved.
// Every step waits on a page condition, never a fixed time; any failed condition fails the check.
import { join } from 'node:path';

const out = process.argv[2]!;
const url = process.env.MDH_URL!;
const root = process.env.MDH_ROOT!;
const flow = `${url}/repo/?flow=`;

/** A page step that resolves once `cond` holds and throws after 15 s. */
const until = (cond: string) =>
  `(async () => { for (let i = 0; i < 150; i++) { if (${cond}) return 'ok'; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timeout: ' + ${JSON.stringify(cond)}); })()`;
const reg = (id: string) => `document.querySelector('section[aria-label="Registration ${id}"]')`;
const button = (scope: string, label: string) => `[...(${scope}?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === ${JSON.stringify(label)})`;

async function page(name: string, target: string, size: string, scheme: string, ...steps: string[]) {
  const p = Bun.spawn(['bun', 'scripts/cdp.ts', target, `${out}-${name}`, size, scheme, ...steps], { stdout: 'pipe', stderr: 'inherit' });
  const got = await new Response(p.stdout).text();
  process.stdout.write(got.replace(/^/gm, `${name} `));
  if ((await p.exited) !== 0 || /\bERR\b/.test(got)) throw new Error(`${name} failed`);
}

// ⏰ beside Feature delivery → the Automation page, New automation open on that step, Friday 17:00 local
await page('clock', flow, '1280,900', 'light',
  until(`document.querySelector('a[data-clock="delivery"]') && !document.querySelector('a[data-clock="resolve"]') && !document.querySelector('a[data-clock="docs-new"]')`),
  `document.querySelector('a[data-clock="delivery"]').click(), true`,
  until(`location.search.includes('new=delivery') && document.querySelector('form.auto-new select')?.value === 'delivery'`),
  until(`document.querySelector('form.auto-new').textContent.includes('.mdhouse/automation/delivery.json')`),
  `${button(`document.querySelector('form.auto-new')`, 'Create')}.click(), true`,
  until(`${reg('delivery')}?.querySelector('.auto-confirm') && ${reg('delivery')}.textContent.includes('Run Flow: Feature delivery') && !document.querySelector('form.auto-new')`),
  `${button(reg('delivery'), 'Approve this version')}.click(), true`,
  until(`${reg('delivery')}?.querySelector('.auto-state.s-approved')`));
const file = await Bun.file(join(root, '.mdhouse/automation/delivery.json')).json();
if (file.step !== 'delivery' || !/^\d+ \d+ \* \* \d$/.test(file.when?.cron ?? '')) throw new Error(`unexpected file: ${JSON.stringify(file)}`);

// A second one for the same step is refused, the file kept
await page('exists', `${url}/repo/?automation&new=delivery`, '1280,900', 'light',
  until(`document.querySelector('form.auto-new')`),
  `${button(`document.querySelector('form.auto-new')`, 'Create')}.click(), true`,
  until(`document.querySelector('.settings-error')?.textContent.includes('already exists')`));

// New automation by hand: the custom cron; dark, narrow, phone
await page('dark', `${url}/repo/?automation`, '1280,900', 'dark',
  until(`${button('document', 'New automation')}`),
  `${button('document', 'New automation')}.click(), true`,
  until(`document.querySelector('form.auto-new select')?.value === 'detect'`));
await page('narrow', `${url}/repo/?automation&new=detect`, '720,900', 'light', until(`document.querySelector('form.auto-new')`));
await page('phone', `${url}/repo/?automation&new=report-week`, '390,844', 'dark', until(`document.querySelector('form.auto-new select')?.value === 'report-week'`));
await page('phone-flow', flow, '390,844', 'light', until(`document.querySelector('a[data-clock="detect"]')`));
console.log('automation check: ok');
