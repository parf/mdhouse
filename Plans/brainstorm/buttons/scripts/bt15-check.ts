// BT.15: the git view — Commit n files… → Changes, Push n, no origin → off with the fix, ↻ Check origin;
// a failed origin check leaves Pull/Push on; the document's Discard changes to <file>; no phone Git view.
// Pushes only to a temp bare repo under $TMPDIR, asserted before any push. Inside safe-smoke --rw.
// Usage: bun bt15-check.ts <shots-dir>
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { click, ev, finish, open, report, root, send, shot, until, ws } from './cdp-lib';
const [out = '.'] = process.argv.slice(2);
const git = (...a: string[]) => spawnSync('git', ['-C', root, '-c', 'user.name=smoke', '-c', 'user.email=smoke@localhost', ...a], { encoding: 'utf8' });
const btns = `[...document.querySelectorAll('.git-actions .git-buttons > *')].map(b => [b.textContent.trim(), !!b.disabled])`;
const ready = `!!document.querySelector('.git-actions .git-buttons') && !document.querySelector('.git-remote button:disabled')`;

report(git('remote').stdout.trim() === '', 'fixture repo has no remote');
appendFileSync(join(root, 'bt.md'), '\nA line to commit.\n');

// 1. No origin: Commit link, Pull and Push off with the fix, ↻ Check origin.
await open('/repo/?git', ready, 1280, 900);
const b1 = await ev(btns);
report(b1[0]?.[0] === 'Commit 1 file…' && b1[1]?.[0] === 'Pull' && b1[1]?.[1] === true && b1[2]?.[1] === true, 'no origin: Commit 1 file…, Pull and Push off', b1);
report(String(b1[3]?.[0]).startsWith('No remote named origin — add one in a terminal: git remote add origin'), 'no origin: the reason and the fix', b1[3]);
report((await ev(`document.querySelector('.git-remote button').textContent.trim()`)) === '↻ Check origin', '↻ Check origin');
await shot(out, 'bt15-noorigin-light-1280');

// 2. The Commit link opens the Changes tab: the file listed and ticked.
await click(`document.querySelector('.git-actions a.git-btn')`);
await until(`!!document.querySelector('.changes-list')`, 5000);
const search = await ev(`location.search`);
report(String(search).includes('git=changes'), 'Commit link → ?git=changes', search);
report((await ev(`[...document.querySelectorAll('.changes-list li')].map(l => [l.querySelector('.change-path')?.textContent, l.querySelector('input')?.checked])`)).toString() === 'bt.md,true', 'Changes: bt.md ticked');
await click(`document.querySelector('.changes-commit-btn')`);
await until(`!document.querySelector('.changes-commit-btn')`, 8000);
report(git('log', '-1', '--format=%s').stdout.trim() === 'Update bt.md', 'committed from Changes', git('log', '-1', '--format=%s').stdout.trim());

// 3. origin did not answer (faked 500): Pull and Push stay on.
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data as string);
  if (m.method === 'Fetch.requestPaused') void send('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 500, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from('{"error":"boom"}').toString('base64') });
});
await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/git/remote?*', requestStage: 'Request' }] });
await open('/repo/?git', ready, 1280, 900);
const b3 = await ev(btns);
report(b3[0]?.[0] === 'Pull' && b3[0]?.[1] === false && b3[1]?.[1] === false && b3.length === 2, 'origin check failed: Pull and Push on, no "no remote" line', b3);
await send('Fetch.disable');

// 4. A temp bare origin: Push 1, then Nothing to push.
const bare = join(mkdtempSync(join(process.env.TMPDIR ?? '/var/tmp', 'bt15-')), 'origin.git');
spawnSync('git', ['init', '-q', '--bare', bare]);
git('remote', 'add', 'origin', bare);
const remotes = git('remote', '-v').stdout.trim().split('\n');
const safe = remotes.length === 2 && remotes.every((l) => l.split(/\s+/)[1] === bare);
report(safe, 'the only remote is the temp bare repo', remotes);
if (!safe) { finish(); process.exit(1); }
const branch = git('branch', '--show-current').stdout.trim();
git('push', '-q', '-u', 'origin', `HEAD~1:refs/heads/${branch}`);
git('branch', '-q', '--set-upstream-to', `origin/${branch}`);
await open('/repo/?git', `${ready} && document.querySelectorAll('.git-actions .git-buttons > *').length >= 2`, 1280, 900);
const b4 = await ev(btns);
report(b4.some((b: [string, boolean]) => b[0] === 'Push 1' && !b[1]), 'Push 1', b4);
await shot(out, 'bt15-push-light-1280');
await click(`[...document.querySelectorAll('.git-actions .git-btn')].find(b => b.textContent.trim() === 'Push 1')`);
await until(`[...document.querySelectorAll('.git-actions .git-btn')].some(b => b.textContent.trim() === 'Nothing to push' && b.disabled)`, 10000);
report(spawnSync('git', ['-C', bare, 'log', '-1', '--format=%s', branch], { encoding: 'utf8' }).stdout.trim() === 'Update bt.md', 'pushed to the temp bare; button: Nothing to push');
await open('/repo/?git', ready, 1280, 900, 'dark');
await shot(out, 'bt15-git-dark-1280');
await open('/repo/?git', ready, 390, 800, 'light', true);
await shot(out, 'bt15-git-light-390');

// 5. The document: Discard changes to bt.md; no Git view in the phone sheet.
appendFileSync(join(root, 'bt.md'), '\nAnother line.\n');
await open('/repo/bt.md', `!!document.querySelector('.md')`, 1280, 900);
await click(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('🟠 Uncommitted changes'))`);
report(await until(`[...document.querySelectorAll('button')].some(b => b.textContent.trim().startsWith('Discard changes to'))`, 5000), 'the uncommitted diff opens');
report((await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Discard')).textContent.trim()`)) === 'Discard changes to bt.md', 'Discard changes to bt.md');
await shot(out, 'bt15-discard-light-1280');
await open('/repo/bt.md', `!!document.querySelector('.md')`, 390, 800, 'light', true);
report((await ev(`!!document.querySelector('.git-link') || [...document.querySelectorAll('[aria-label]')].some(e => e.getAttribute('aria-label') === 'Git view')`)) === false, 'phone: no Git view');
git('checkout', '-q', '--', 'bt.md');
finish();
