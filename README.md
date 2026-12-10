# SpickiPuzzles · Zápalkové hlavolamy

SpickiPuzzles is a matchstick puzzle game for WEBTE1. It uses React, TypeScript, and Vite. The game has 15 puzzles in three categories, and players can resume their attempts after closing the browser. The player interface and puzzle text are in Slovak.

Start with the [developer guide](docs/game-core-pwa.md) for a walkthrough, source map, board contract, and branch status. The [project requirements](AGENTS.md) describe the course rubric and team responsibilities.

## Run locally

Install Node.js 24 or newer. From the repository root, run:

```sh
npm ci
npm run dev
```

Open the address printed by Vite. The integration screen lets you select a category, move a match by selecting two slots, view a hint or solution, and reset the attempt.

## Check and build

```sh
npm test
npm run build
npm run preview
```

`build` checks TypeScript, builds the site into `dist/`, and generates its service worker. `preview` serves the production build locally. For deployment, upload the contents of `dist/` to the school web server. The first successful visit over HTTPS or localhost prepares the offline cache.

## AI use

OpenAI Codex assisted with planning, implementation, and verification. See the [prompt log](AI_PROMPTS.md).
