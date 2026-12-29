import { columnBit, copyBoard, emptyBoard, popcount, setColumns } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/**
 * Forward checking with MRV (Minimum Remaining Values):
 * after each placement, removes attacked columns and diagonals from the domains
 * of unplaced rows and picks the row with the fewest options.
 */
export function* solveForwardChecking(ctx: SolverContext): Generator<Step, void, void> {
  const { n, mode, maxSolutions } = ctx.config;
  const target = mode === 'first' ? 1 : maxSolutions;
  const queens = emptyBoard(n);
  const allCols = (1n << BigInt(n)) - 1n;
  const domains = Array<bigint>(n).fill(allCols);
  const showCandidates = n <= 16;

  function* search(placed: number, currentDomains: bigint[]): Generator<Step, void, void> {
    if (ctx.metrics.solutions >= target) return;

    if (placed === n) {
      ctx.metrics.solutions++;
      const snapshot = copyBoard(queens);
      ctx.solutions.push(snapshot);
      yield ctx.emit({
        kind: 'solution',
        row: -1,
        col: -1,
        prevCol: -1,
        solution: snapshot,
        message: `Solution #${ctx.metrics.solutions} found by constraint propagation.`,
      });
      return;
    }

    let bestRow = -1;
    let bestSize = Infinity;
    for (let row = 0; row < n; row++) {
      if (queens[row] !== -1) continue;
      const size = popcount(currentDomains[row]);
      if (size < bestSize) {
        bestSize = size;
        bestRow = row;
      }
    }

    if (bestSize === 0) {
      ctx.metrics.conflicts++;
      yield ctx.emit({
        kind: 'conflict',
        row: bestRow,
        col: -1,
        prevCol: -1,
        message: `Row ${bestRow + 1} has no candidate columns: pruning this branch.`,
      });
      return;
    }

    if (showCandidates) {
      yield ctx.emit({
        kind: 'candidates',
        row: bestRow,
        col: -1,
        prevCol: -1,
        candidates: [...currentDomains],
        message: `MRV picks row ${bestRow + 1} with ${bestSize} candidate column(s).`,
      });
    }

    for (const col of setColumns(currentDomains[bestRow])) {
      ctx.metrics.nodes++;
      const nextDomains = currentDomains.slice();
      for (let row = 0; row < n; row++) {
        if (queens[row] !== -1) continue;
        let mask = nextDomains[row] & ~columnBit(col);
        const distance = Math.abs(row - bestRow);
        if (col - distance >= 0) mask &= ~columnBit(col - distance);
        if (col + distance < n) mask &= ~columnBit(col + distance);
        nextDomains[row] = mask;
      }

      queens[bestRow] = col;
      yield ctx.emit({
        kind: 'place',
        row: bestRow,
        col,
        prevCol: -1,
        message: `Place (${bestRow + 1}, ${col + 1}) and propagate constraints to the remaining rows.`,
      });

      yield* search(placed + 1, nextDomains);

      queens[bestRow] = -1;
      ctx.metrics.backtracks++;
      yield ctx.emit({
        kind: 'remove',
        row: bestRow,
        col,
        prevCol: -1,
        message: `Remove (${bestRow + 1}, ${col + 1}) and try the next candidate.`,
      });

      if (ctx.metrics.solutions >= target) return;
    }
  }

  yield* search(0, domains);
  if (ctx.metrics.solutions === 0) ctx.status = 'unsolvable';
  else ctx.status = 'complete';
  yield ctx.emit({
    kind: 'done',
    row: -1,
    col: -1,
    prevCol: -1,
    message: ctx.status === 'unsolvable' ? 'No solution exists for this N.' : 'Search complete.',
  });
}
