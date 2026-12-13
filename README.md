# SpickiPuzzles · Zápalkové hlavolamy

SpickiPuzzles is a matchstick puzzle game for WEBTE1. It uses React, TypeScript, and Vite. The game has 15 puzzles in three categories, and players can resume their attempts after closing the browser. The player interface and puzzle text are in Slovak.

Start with the [developer guide](docs/game-core-pwa.md) for a walkthrough, source map, board contract, and branch status. The [project requirements](AGENTS.md) describe the course rubric and team responsibilities.

## Run locally

Install Node.js 24 or newer. From the repository root, run:

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Select a category and drag a match toward a marked slot. Each press of Shift turns the match 90° clockwise. Left Arrow or A turns it 45° counterclockwise. Right Arrow, D, or Space turns it 45° clockwise. Hold a 45° rotation key to repeat the turn. A free position accepts either head direction. On a touchscreen, tap a match to select it and use the rotation buttons before dragging. **Presun pomocou zoznamu** opens the keyboard-accessible slot selectors. The screen also provides hints, solution previews, and attempt reset.

Switching categories clears unfinished moves in the category you leave. **Predchádzajúca úloha** opens the previous visited puzzle in that category. **Ďalšia úloha** becomes available after solving the puzzle once and stays available after resetting it.

**Návod** opens the Slovak instructions for mouse, keyboard, touch, and phone gestures. **Vytlačiť návod** prints the instructions.

After the first accepted move, **Pozrieť video** renders a replay of the current attempt. Use the video player to watch it and **Stiahnuť video** to download the MP4 or WebM file. Reset starts a new recording. Revisiting a puzzle in the same category restores its saved attempt.

## Check and build

```sh
npm test
npm run build
npm run preview
```

`build` checks TypeScript, builds the site into `dist/`, and generates its service worker. `preview` serves the production build locally. For deployment, upload the contents of `dist/` to the school web server. The first successful visit over HTTPS or localhost prepares the offline cache.

## Browser tests

```sh
npx playwright install chromium
npm run test:browser
```

Install Chromium once for the pinned Playwright version. The browser suite builds and serves the production app locally. It checks mouse, keyboard, and emulated touch input. To use an installed Google Chrome, run `PLAYWRIGHT_CHROME_CHANNEL=chrome npm run test:browser`.

`npm test` runs the unit and catalog checks, including the logical layouts and one-move equations in the original 15 puzzles.

## AI use

OpenAI Codex assisted with planning, implementation, and verification. See the [prompt log](AI_PROMPTS.md).
