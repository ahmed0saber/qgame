# Portfolio images

Five 16:10 images (1200×750 CSS px, rendered at 2x = 2400×1500) that present QGame on a portfolio:

| File | Feature | Screenshots used |
|---|---|---|
| `01-overview` | Overview | `home-games`, `home-hero` |
| `02-catalog` | Games catalog | `games-list`, `game-card` (cut-out) |
| `03-play` | Play in the browser | `play-memory`, `play-card-battle-hand` |
| `04-mobile` | Works on any screen | `mobile-menu`, `mobile-games`, `mobile-game` |
| `05-architecture` | How it's built | `play-math` + `boxes.json` (component outlines), real `game.js` code |

## How to rebuild

```sh
npm install                      # Playwright, once
npx playwright install chromium-headless-shell   # if the browser is missing

# 1. serve the repo root (any static server; fetch() needs http, not file://)
cd .. && python -m http.server 8765 --bind 127.0.0.1

# 2. capture screenshots into shots/ (1440×900 at 2x; mobile shots 390×844 at 2x)
node capture.mjs                 # BASE=http://host:port to use another server

# 3. render every NN-name.html to NN-name.png and run the layout checks
node render.mjs                  # or: node render.mjs 03
```

Games load from `https://qgame-studio.github.io/{slug}/script.js`, so capture needs internet access.
`capture.mjs` seeds `Math.random` so the home page's 4 random games stay the same between runs.
It also turns off the site's smooth scrolling so scrolled shots never land mid-scroll.

## Conventions

- One HTML page per image, `NN-name.html`; shared layout in `shared.css`, icons in `icons.js` (`<i data-icon="name">`).
- Left column: logo + name, gradient label with feature name and `NN / 05`, headline (3–7 words, one `<em>` highlighted word),
  one-sentence lead, four points (icon, bold title, one line), site URL `qgame.pages.dev` at the bottom.
- Right column (`.stage`): screenshots in `.frame` browser windows (list page behind, detail in front), `.phone` frames,
  or `.cutout` component shots. At most three numbered `.callout`s, placed beside (not on top of) what they point at.
- Brand: Nunito, colours from `../style.css` (`--primary #4361ee`, `--accent #7209b7`, `--secondary #ff5c8d`), light theme,
  logo from `../images/logo/original.png`.
- Every name, count and claim comes from the code, `data/games.json` or the running app. Check before changing copy.
- `render.mjs` fails on: a line that wraps (points, callouts, label), a headline or lead with a single word on its last line,
  anything outside the canvas, overlapping callouts, more than 3 callouts, missing Nunito, failed image loads.
  It does not judge whether a callout covers its target: open every PNG and look.
