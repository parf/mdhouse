// BT.25 — safe-smoke with the Buttons fixtures and chrome-mouse.sh or chrome-touch.sh.
import { click, ev, finish, key, open, report, root, send, shot, until } from './cdp-lib';
const [out = '.', mode = 'mouse'] = process.argv.slice(2);
const touch = mode === 'touch';
await Bun.write(`${root}/attention.md`, `# Attention

- ❓ Q1 Which branch?
- ⁉️ Q2 The build time differs.
- ❓ 🟠 Q3 Review before merging?
- 🎯 🔴 B1 Selected critical
- ⚪ B2 Minor
- ✅ 🔴 B3 Fixed
- 🔵 B4 FYI
- ⏳ 🟠 B5 Waiting on AI
- 📌 P1 Decision
- ❓ Q4 Where?
  > 💬 👤sam Here.
`);
await Bun.write(`${root}/quiet.md`, '# Quiet\n\n- ✅ ⚪ B6 Fixed\n');
const filler = 'Paragraph.\n\n'.repeat(30);
await Bun.write(`${root}/jump.md`, `[Jump](#destination)\n\n- ❓ Q5 Jump?\n\n${filler}## Destination\n\n[Plain page](plain.md)\n\n${filler}`);
await Bun.write(`${root}/plain.md`, '# Plain page\n');
for (const theme of ['light', 'dark']) {
  const width = touch ? 390 : 1280;
  await open('/repo/attention.md', '!!document.querySelector("#Q1")', width, 900, theme, touch);
  const toggle = 'document.querySelector(".qa-toggle")';
  if (touch) {
    const marks = await ev(`[...document.querySelectorAll('.g-btn.qa-mark')].map(el => {
      const hit = getComputedStyle(el, '::after');
      return [parseFloat(hit.width), parseFloat(hit.height)];
    })`);
    report(marks.length > 0 && marks.every(([w, h]: number[]) => w >= 44 && h >= 44), theme + ' question hit areas ≥44px', marks);
    await click(toggle);
  }
  const first = 'document.querySelector(".qa-strip .chip[aria-label*=waiting]")';
  report(await until(`${first}?.textContent==='? 3'`), theme + ' compact count');
  const glyphs = await ev(`['Q1','Q2','Q3','Q4'].map(id=>document.querySelector('#'+id+' .g').textContent)`);
  report(glyphs.join() === '?,!?,?,?', theme + ' text marks', glyphs);
  const edges = await ev(`[...document.querySelectorAll('li.item')].map(el=>getComputedStyle(el).getPropertyValue('--qa-edge').trim())`);
  const expected = ['#e9ad20', '#e9ad20', '#ff9800', '#ef7171', '#c2cad4', '#54b984', '#3386df', 'transparent', 'transparent', 'transparent'];
  report(edges.join() === expected.join(), theme + ' edge follows action, severity and state', edges);
  report(await ev(`getComputedStyle(document.querySelector('#B1')).boxShadow.includes('239, 113, 113')`), 'selection preserves critical edge');
  report(await ev(`getComputedStyle(document.querySelector('#B3 .past-severity')).display==='none'`), 'fixed summary drops old red mark');
  report(await ev(`document.documentElement.scrollWidth <= innerWidth`), theme + ' no overflow');
  if (!touch) {
    await key('Tab', 'Tab', 0, 9);
    await ev(`${first}.focus()`);
    report(await ev(`getComputedStyle(${first},'::after').content.includes('3 waiting on you')`), theme + ' keyboard tooltip');
    await ev(`${first}.blur()`);
    const [x,y] = await ev(`(()=>{const r=${first}.getBoundingClientRect();return [r.x+8,r.y+8]})()`);
    await send('Input.dispatchMouseEvent', { type:'mouseMoved', x, y });
    report(await until(`getComputedStyle(${first},'::after').content.includes('3 waiting on you')`, 800), theme + ' hover tooltip');
  } else {
    report(await ev(`${first}.offsetHeight>=44 && ${first}.offsetWidth>=44`), theme + ' touch target');
  }
  await shot(out, `bt25-${mode}-${theme}`);
  await click(first);
  report(await until(`document.querySelectorAll('.item:not(.qa-hide)').length===3`), theme + ' filter');
  if (touch) await click(toggle);
  await click(`[...document.querySelectorAll('.qa-strip .chip')].find(c=>c.textContent==='All 10')`);
  report(await until(`!document.querySelector('.qa-hide')`), theme + ' reset');
  await open('/repo/quiet.md', '!!document.querySelector("#B6")', width, 900, theme, touch);
  if (touch) await click(toggle);
  report(await ev(`!${first} && document.querySelector('.qa-strip').textContent.includes('All 1')`), theme + ' strip survives zero open questions');
  await open('/repo/jump.md#destination', '!!document.querySelector("#destination")', width, 900, theme, touch);
  const bar = 'document.querySelector(".qa-strip")';
  const target = 'document.querySelector("#destination")';
  const clear = `${target}.getBoundingClientRect().top >= ${bar}.getBoundingClientRect().bottom && ${target}.getBoundingClientRect().bottom < innerHeight`;
  report(await ev(clear), theme + ' heading link clears sticky strip');
  if (touch) {
    await open('/repo/jump.md', '!!document.querySelector(".qa-strip:not(.compact)")', 1280, 900, theme, true);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    // A desktop sidebar becomes an open drawer when the viewport narrows.
    await ev('document.querySelector(".scrim")?.click()');
    const sized = `parseInt(getComputedStyle(document.querySelector("main")).scrollPaddingTop) === ${bar}.offsetHeight`;
    report(await until(`${toggle} && ${sized}`), theme + ' compact strip after resize');
    await click(`document.querySelector('.md a[href="#destination"]:not(.header-anchor)')`);
    report(await until(`location.hash === '#destination' && ${clear} && ${target}.getBoundingClientRect().top < ${bar}.getBoundingClientRect().bottom + 18`), theme + ' anchor after 1280 → 390');
    await click(toggle);
    report(await until(`!!document.querySelector(".qa-chips") && ${sized}`), theme + ' expanded strip height');
    await ev(`${target}.scrollIntoView()`);
    report(await ev(clear), theme + ' heading clears expanded filters');
  }
  await click(`document.querySelector('.md a[href$="plain.md"]')`);
  report(await until('!!document.querySelector("#plain-page") && !document.querySelector("main").style.scrollPaddingTop'), theme + ' plain page clears strip offset');
}
finish();
