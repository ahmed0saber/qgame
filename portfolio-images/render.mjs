// Renders every NN-name.html in this folder to NN-name.png (1200x750 CSS px at 2x)
// and runs layout checks: lines that wrap, text overflowing the canvas, overlapping callouts.
// Usage: node render.mjs            (all pages)
//        node render.mjs 03         (only pages starting with 03)
import { chromium } from 'playwright';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];
const pages = (await readdir(dir)).filter((f) => /^\d\d-.*\.html$/.test(f) && (!only || f.startsWith(only))).sort();

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2 });
let problems = 0;

for (const file of pages) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push('failed to load ' + r.url()));
  await page.goto(pathToFileURL(path.join(dir, file)).href);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));

  const issues = await page.evaluate(() => {
    const out = [];
    if (!document.fonts.check('900 24px Nunito')) out.push('Nunito is not available: text falls back to another font');
    const lines = (el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      return Math.round(el.getBoundingClientRect().height / lh);
    };
    // single-line elements
    document.querySelectorAll('.points b, .points span, .callout, .label, .url, .brand .tag').forEach((el) => {
      if (el.matches('.callout, .label, .url')) {
        if (el.getBoundingClientRect().height > 40) out.push(`wraps: "${el.textContent.trim()}"`);
      } else if (lines(el) > 1) out.push(`wraps: "${el.textContent.trim()}"`);
    });
    // headline and lead limits; no last line holding a single word
    const h1 = document.querySelector('h1');
    if (lines(h1) > 2) out.push('headline is more than 2 lines');
    const lead = document.querySelector('.lead');
    if (lines(lead) > 3) out.push('lead is more than 3 lines');
    for (const el of [h1, lead]) {
      const r = document.createRange();
      r.selectNodeContents(el);
      const rects = [...r.getClientRects()];
      // count words on the last line by walking word boxes
      const words = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n; (n = walker.nextNode());) {
        for (const m of n.textContent.matchAll(/\S+/g)) {
          const wr = document.createRange(); wr.setStart(n, m.index); wr.setEnd(n, m.index + m[0].length);
          const box = wr.getClientRects()[0]; if (box) words.push(box.top);
        }
      }
      const onLast = words.filter((t) => Math.abs(t - Math.max(...words)) < 4).length;
      if (rects.length > 1 && words.length > 1 && onLast < 2) out.push(`single word on the last line of ${el.tagName.toLowerCase()}`);
    }
    // everything inside the canvas
    document.querySelectorAll('.left *, .callout, .frame, .phone, .cutout, .code').forEach((el) => {
      const b = el.getBoundingClientRect();
      if (b.width && (b.left < 0 || b.top < 0 || b.right > 1200 || b.bottom > 750)) {
        if (!el.closest('.frame, .phone, .cutout') || el.matches('.frame, .phone, .cutout'))
          out.push(`outside canvas: ${el.className || el.tagName} (${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.right)},${Math.round(b.bottom)})`);
      }
    });
    // left column must not run into the stage
    const left = document.querySelector('.left').getBoundingClientRect();
    const url = document.querySelector('.url').getBoundingClientRect();
    const lastPoint = [...document.querySelectorAll('.points li')].pop().getBoundingClientRect();
    if (lastPoint.bottom > url.top - 12) out.push('points run into the URL');
    if (left.right > 480) out.push('left column runs into the screenshots');
    // callouts must not overlap each other
    const cs = [...document.querySelectorAll('.callout')].map((c) => [c.textContent.trim(), c.getBoundingClientRect()]);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const [a, ra] = cs[i], [b, rb] = cs[j];
      if (ra.left < rb.right && rb.left < ra.right && ra.top < rb.bottom && rb.top < ra.bottom) out.push(`callouts overlap: "${a}" / "${b}"`);
    }
    if (cs.length > 3) out.push('more than 3 callouts');
    return out;
  });

  const png = file.replace(/\.html$/, '.png');
  await page.screenshot({ path: path.join(dir, png) });
  const all = [...errors, ...issues];
  problems += all.length;
  console.log(`${png}: ${all.length ? '\n  - ' + all.join('\n  - ') : 'ok'}`);
  await page.close();
}

await browser.close();
if (problems) { console.log(`\n${problems} issue(s) found`); process.exitCode = 1; }
