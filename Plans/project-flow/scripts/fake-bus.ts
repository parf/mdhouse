// A fake Agent Bus daemon for the plan dialog check: one live agent #claude/fake@h. A send is acked at once;
// after DELAY_MS the agent appends the next round to the brainstorm file named in the request, then answers:
// one question for send, two for more, and "No more questions" from round 3 on; generate writes the plan line and a
// README.md with three open 💡 suggestions; finish writes the Finished line.
// Run Flow (`flow`): detect writes the named issues file with two untriaged issues; resolve marks each accepted one ✅;
// report / report-week / delivery write the named report; the docs steps only answer.
// Automation: schedules and key-value pairs of the instance's record, kept in memory.
// bun fake-bus.ts <socket> <log>
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const socket = process.argv[2]!;
const log = process.argv[3]!;
const DELAY_MS = 2500;
const queued = new Map<string, object[]>();
const schedules = new Map<string, Record<string, unknown>>();
const kv = new Map<string, unknown>();
let n = 0;
let me = '#mdhouse@h';
writeFileSync(log, '');
Bun.serve({
  unix: socket,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/identity') return Response.json({ protocol: 1, protocol_min: 1 });
    if (url.pathname === '/status') return Response.json({ you: req.headers.get('x-agent-bus-token') === 'tok' ? me : 'test' });
    if (url.pathname === '/register') return Response.json(await req.json());
    if (url.pathname === '/token') {
      me = ((await req.json()) as { name: string }).name;
      return Response.json({ token: 'tok' });
    }
    if (url.pathname === '/ls') return Response.json([{ name: '#claude/fake@h', kind: 'agent', readers: 1, descr: 'fake' }]);
    if (url.pathname === '/send') {
      const m = (await req.json()) as { to: string; tag: string; topic: string; body: string };
      appendFileSync(log, `${m.to}\n${m.body}\n---\n`);
      const id = `m${++n}`;
      const base = { from: m.to, to: me, topic: m.topic, tag: m.tag };
      queued.set(m.tag, [{ ...base, message_id: `${id}-a`, body: '', receipt: 'ack', re: id }]);
      const flow = /Run Flow — step "([\w-]+)"/.exec(m.body)?.[1];
      if (flow) {
        setTimeout(() => {
          const out = / Write (\/\S+?\.md)[. ]/.exec(m.body)?.[1];
          const on = / on (\/\S+?\.md)\./.exec(m.body)?.[1];
          const write = (f: string, text: string) => {
            mkdirSync(dirname(f), { recursive: true });
            writeFileSync(f, text);
          };
          if (flow === 'detect' && out) write(out, '# Issues — fake\n\n- 🟠 A1 `a.ts:1` fake one\n  > 💡👾 Fix one.\n- ⚪ A2 `b.ts:2` fake two\n  > 💡👾 Fix two.\n');
          if ((flow === 'report' || flow === 'report-week') && out) write(out, '# Code review — fake\n\n- SP — fake summary\n');
          if (flow === 'delivery' && out) write(out, '# Feature delivery — fake\n\n## Delivered\n\n- fake feature\n');
          if (flow === 'resolve' && on) writeFileSync(on, readFileSync(on, 'utf8').replace(/^- ((?:🔴|🟠|⚪) [^\n]*\n  > ✅ 💡)/gmu, '- ✅ $1'));
          queued.get(m.tag)!.push({ ...base, message_id: `${id}-b`, body: `${flow} done` });
        }, DELAY_MS);
        return Response.json({ message_id: id, from: me, ...m });
      }
      setTimeout(() => {
        const file = /in (\/\S+?\.md)\./.exec(m.body)?.[1];
        const step = /step "(\w+)"/.exec(m.body)?.[1];
        const under = (line: string) => file && writeFileSync(file, readFileSync(file, 'utf8').replace(/^(# [^\n]*\n)/, `$1\n${line}\n`));
        if (file && step === 'generate') {
          under('Plan: [README.md](README.md)');
          const s = (n: number, t: string) => `- ❓ S${n} ${t}\n  > 💡👾 ${t} in v1\n`;
          writeFileSync(file.replace(/BRAINSTORM\.md$/, 'README.md'), `# Search filters\n\n## Suggestions\n\n${s(1, 'Date range')}${s(2, 'Saved filters')}${s(3, 'Share by link')}`);
        }
        if (file && step === 'finish') under('Finished — 📅2026-12-18');
        if (step === 'generate' || step === 'finish') {
          queued.get(m.tag)!.push({ ...base, message_id: `${id}-b`, body: `${step} done` });
          return;
        }
        const r = file ? (readFileSync(file, 'utf8').match(/^## Round \d+/gm)?.length ?? 0) + 1 : 0;
        const more = step === 'more';
        const round = !more ? `- ❓ G${r}.1 Fake follow-up from the agent?\n` : r >= 3 ? 'No more questions — fake agent.\n' : `- ❓ G${r}.1 Fake grill one?\n- ❓ G${r}.2 Fake grill two?\n`;
        if (file) appendFileSync(file, `\n## Round ${r}\n\n${round}`);
        queued.get(m.tag)!.push({ ...base, message_id: `${id}-b`, body: `Round ${r} added` });
      }, DELAY_MS);
      return Response.json({ message_id: id, from: me, ...m });
    }
    if (url.pathname === '/schedule/add') {
      const spec = (await req.json()) as Record<string, unknown>;
      const s = { id: `sch-${schedules.size + 1}`, holder: spec.record, kind: spec.expr ? 'recurring' : 'once', ...spec, enabled: true, next: '2026-12-21T13:00:00Z', runs: 0, sent: 0, dropped: 0, creator: me, created: '', changed: '' };
      schedules.set(s.id, s);
      return Response.json({ schedule: s, warning: '' });
    }
    if (url.pathname === '/schedule/list') return Response.json({ schedules: [...schedules.values()] });
    if (url.pathname === '/schedule/delete') return Response.json({ deleted: schedules.delete(((await req.json()) as { id: string }).id) });
    if (url.pathname === '/kv') {
      const name = url.searchParams.get('name')!;
      return kv.has(name) ? Response.json({ value: kv.get(name) }) : Response.json({ error: 'not found', kind: 'not_found' }, { status: 404 });
    }
    if (url.pathname === '/kv/list') return Response.json({ values: { string: [], int: [], json: [...kv.keys()].map((name) => ({ name })) } });
    if (url.pathname === '/kv/set' || url.pathname === '/kv/delete') {
      const b = (await req.json()) as { name: string; value?: unknown };
      if (url.pathname === '/kv/set') return kv.set(b.name, b.value), Response.json({});
      return Response.json({ deleted: kv.delete(b.name) });
    }
    if (url.pathname === '/consume') {
      const next = queued.get(url.searchParams.get('tag') ?? '')?.shift();
      return next ? Response.json(next) : new Response(null, { status: 204 });
    }
    return new Response('not found', { status: 404 });
  },
});
console.log('fake bus on', socket);
