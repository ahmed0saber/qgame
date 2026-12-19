// Captures real screenshots of QGame for the portfolio images.
// Usage: serve the repo root (e.g. `python -m http.server 8765 --bind 127.0.0.1` from the repo root),
// then `node capture.mjs` (override the base URL with BASE=http://host:port).
// Desktop shots: 1440x900 viewport at 2x. Mobile shots: 390x844 at 2x.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE || 'http://127.0.0.1:8765';
const OUT = new URL('./shots/', import.meta.url);
await mkdir(OUT, { recursive: true });
const out = (name) => fileURLToPath(new URL(name, OUT));

// index.js picks 4 random games; seed Math.random so the "Popular Games" row is stable between runs.
const seededRandom = () => {
  let s = 7;
  Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};

const browser = await chromium.launch();
const boxes = {};

async function desktop() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(seededRandom);
  return ctx.newPage();
}

async function settle(page) {
  await page.waitForLoadState('networkidle');
  // the site uses scroll-behavior: smooth; make scripted scrolls instant so shots are never mid-scroll
  await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
}

const shadow = (page, js) => page.evaluate(js);

// 1. Landing page hero + popular games
{
  const page = await desktop();
  await page.goto(`${BASE}/index.html`);
  await settle(page);
  console.log('Nunito available:', await page.evaluate(() => document.fonts.check('16px Nunito')));
  await page.screenshot({ path: out('home-hero.png') });
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#games').offsetTop - 72));
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('home-games.png') });
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#team').offsetTop - 72));
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('home-team.png') });
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#about').offsetTop - 72));
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('home-about.png') });
  await page.context().close();
}

// 2. All games catalog + one card cut-out
{
  const page = await desktop();
  await page.goto(`${BASE}/games.html`);
  await settle(page);
  await page.screenshot({ path: out('games-list.png') });
  await page.evaluate(() => window.scrollTo(0, 560));
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('games-list-scrolled.png') });
  const card = page.locator('.game-card', { has: page.locator('.game-title', { hasText: 'Card Battle' }) });
  await card.scrollIntoViewIfNeeded();
  await card.hover();
  await page.waitForTimeout(500);
  await card.screenshot({ path: out('game-card.png') });
  const stats = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.game-card')];
    const subjects = {};
    cards.forEach((c) => { const s = c.querySelector('.game-subject').textContent; subjects[s] = (subjects[s] || 0) + 1; });
    return { count: cards.length, subjects };
  });
  console.log('Catalog:', JSON.stringify(stats));
  await page.context().close();
}

// 3. Card Battle mid-battle
{
  const page = await desktop();
  await page.goto(`${BASE}/game.html?slug=card-battle`);
  await settle(page);
  const g = page.locator('game-component');
  await g.locator('#start-battle-btn').click();
  await page.waitForTimeout(800);
  const hand = g.locator('#hand-container > *');
  await hand.nth(0).click();
  await hand.nth(2).click();
  await page.waitForTimeout(300);
  await g.locator('#attack-btn').click();
  // wait for the enemy turn to finish, then select two cards so the hand shows a selection
  await g.locator('#battle-turn-indicator', { hasText: "Player's Turn" }).waitFor();
  await page.waitForTimeout(1200);
  const hand2 = g.locator('#hand-container > *');
  await hand2.nth(1).click(); await page.waitForTimeout(200);
  await hand2.nth(4).click(); await page.waitForTimeout(400);
  console.log('Card Battle selected:', await g.locator('#selected-count').textContent());
  await page.mouse.move(5, 895);
  await page.evaluate(() => window.scrollTo(0, 60));
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('play-card-battle.png') });
  // lower half: log, hand with selection, action buttons
  await page.evaluate(() => {
    const el = document.querySelector('game-component').shadowRoot.getElementById('battle-turn-indicator');
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('play-card-battle-hand.png') });
  await g.locator('#battle-screen').screenshot({ path: out('card-battle-cutout.png') });
  await page.context().close();
}

// 4. Memory Match: a few pairs found, one card turned
{
  const page = await desktop();
  await page.goto(`${BASE}/game.html?slug=memory-match`);
  await settle(page);
  const g = page.locator('game-component');
  await g.locator('#medium-btn').click();
  await g.locator('#start-btn').click();
  await page.waitForTimeout(600);
  const values = await shadow(page, () =>
    [...document.querySelector('game-component').shadowRoot.querySelectorAll('[data-value]')].map((c) => c.dataset.value));
  const cards = g.locator('[data-value]');
  const done = new Set();
  let pairs = 0;
  for (let i = 0; i < values.length && pairs < 3; i++) {
    if (done.has(values[i])) continue;
    const j = values.indexOf(values[i], i + 1);
    await cards.nth(i).click(); await page.waitForTimeout(250);
    await cards.nth(j).click(); await page.waitForTimeout(900);
    done.add(values[i]); pairs++;
  }
  // one extra card face-up
  const k = values.findIndex((v) => !done.has(v));
  await cards.nth(k).click();
  await page.waitForTimeout(700);
  await page.mouse.move(5, 895);
  await page.screenshot({ path: out('play-memory.png') });
  await page.context().close();
}

// 5. Math Game: answered correctly, with element boxes for the architecture image
{
  const page = await desktop();
  await page.goto(`${BASE}/game.html?slug=math-game`);
  await settle(page);
  const g = page.locator('game-component');
  await g.locator('#start-btn').click();
  for (let n = 0; n < 3; n++) {
    await page.waitForTimeout(400);
    const ans = await shadow(page, () => String(document.querySelector('game-component').correctAnswer));
    await g.locator('#user-input').fill(ans);
    await g.locator('#submit-btn').click();
    await page.waitForTimeout(500);
    if (n < 2) await g.locator('#next-btn').click();
  }
  await page.mouse.move(5, 895);
  await page.screenshot({ path: out('play-math.png') });
  boxes.playMath = await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    return {
      navbar: r(document.querySelector('navbar-component')),
      game: r(document.querySelector('game-component')),
      footer: r(document.querySelector('footer-component')),
      script: document.getElementById('game-script')?.src,
      shadowMode: document.querySelector('game-component').shadowRoot ? 'open' : 'closed',
    };
  });
  await page.context().close();
}

// 6. Mobile: menu open on the landing page, and a game on a phone
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(seededRandom);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/index.html`);
  await settle(page);
  await page.screenshot({ path: out('mobile-home.png') });
  await page.locator('#mobileMenuToggle').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: out('mobile-menu.png') });
  await page.goto(`${BASE}/games.html`);
  await settle(page);
  await page.screenshot({ path: out('mobile-games.png') });
  await page.goto(`${BASE}/game.html?slug=memory-match`);
  await settle(page);
  const g = page.locator('game-component');
  await g.locator('#start-btn').click();
  await page.waitForTimeout(600);
  const values = await page.evaluate(() =>
    [...document.querySelector('game-component').shadowRoot.querySelectorAll('[data-value]')].map((c) => c.dataset.value));
  const cards = g.locator('[data-value]');
  const j = values.indexOf(values[0], 1);
  await cards.nth(0).tap(); await page.waitForTimeout(250);
  await cards.nth(j).tap(); await page.waitForTimeout(900);
  await page.evaluate(() => window.scrollTo(0, 40));
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('mobile-game.png') });
  await ctx.close();
}

await writeFile(out('boxes.json'), JSON.stringify(boxes, null, 2));
await browser.close();
console.log('Shots saved to', out(''));
