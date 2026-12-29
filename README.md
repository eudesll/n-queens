# N-Queens

Step-by-step visualization of algorithms for the N-Queens problem, with multiple solving strategies. The default is the standard 8×8 chessboard solved with backtracking; for large boards, min-conflicts handles up to N = 150. Runs entirely in the browser and is published on GitHub Pages.

## Algorithms

| Algorithm | Idea | Recommended range |
| --- | --- | --- |
| Backtracking (bitmask) | Tries columns row by row and undoes choices on conflict; prunes in O(1) with bitmasks | N ≤ 30 |
| Forward checking + MRV | Narrows candidate columns of remaining rows after each placement and picks the most constrained row | N ≤ 24 |
| Min-conflicts | Local search: moves a queen from a conflicting row to the lowest-cost column, with random restarts | N ≤ 150 |
| Brute force | Generates column permutations and validates only at the leaf — illustrates the cost of N! | N ≤ 9 |

## How it works

- Each solver in `src/core/solvers/` is a pure generator of **immutable steps** (`place`, `remove`, `conflict`, `candidates`, `move`, `restart`, `solution`, `done`), with no DOM dependency.
- `src/engine/solver.worker.ts` runs the solver in a Web Worker and streams step batches to the page, keeping the UI responsive even for large N.
- `src/engine/player.ts` maintains a reversible log with periodic checkpoints, allowing play/pause, stepping, timeline scrubbing, and jumping directly to any solution.
- `src/render/canvasRenderer.ts` draws to a high-DPI Canvas with attack rays, candidate dots, conflict highlights, and smooth movement interpolation via `requestAnimationFrame` (honors `prefers-reduced-motion`).
- `vite.config.ts` uses `base: './'`, so the build works at `https://<user>.github.io/n-queens/` with no path configuration.

## Development

```bash
npm install
npm run dev       # local dev server
npm test          # solver and step-reversibility tests
npm run build     # typecheck + production build into dist/
npm run preview   # preview the production build
```

Publishing to GitHub Pages is automated by `.github/workflows/deploy.yml`: every push to `main`/`master` runs the tests, builds `dist/`, and publishes it to the `gh-pages` branch (the Pages source in **Settings → Pages → Source: gh-pages branch**). The site is available at `https://<user>.github.io/n-queens/`.

## Shortcuts

`Space` play/pause · `←` / `→` previous/next step · `R` back to start.

## Credits

The Staunton queen geometry is adapted from [Chess qlt45.svg](https://commons.wikimedia.org/wiki/File:Chess_qlt45.svg) by Cburnett, licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
