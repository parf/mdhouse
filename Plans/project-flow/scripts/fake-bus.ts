// A fake Agent Bus daemon for the plan dialog check: one live agent #claude/fake@h. A send is acked at once;
// after DELAY_MS the agent appends a round to the brainstorm file named in the request, then answers.
// bun fake-bus.ts <socket> <log>
import { appendFileSync, writeFileSync } from 'node:fs';
const socket = process.argv[2]!;
const log = process.argv[3]!;
const DELAY_MS = 2500;
const queued = new Map<string, object[]>();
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
      setTimeout(() => {
        const file = /in (\/\S+?\.md)\./.exec(m.body)?.[1];
        if (file) appendFileSync(file, '\n## Round 1\n\n- ❓ G1.1 Fake follow-up from the agent?\n');
        queued.get(m.tag)!.push({ ...base, message_id: `${id}-b`, body: 'Round 1 added' });
      }, DELAY_MS);
      return Response.json({ message_id: id, from: me, ...m });
    }
    if (url.pathname === '/consume') {
      const next = queued.get(url.searchParams.get('tag') ?? '')?.shift();
      return next ? Response.json(next) : new Response(null, { status: 204 });
    }
    return new Response('not found', { status: 404 });
  },
});
console.log('fake bus on', socket);
