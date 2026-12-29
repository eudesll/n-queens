import { copyBoard, emptyBoard, isSafePlacement } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/** First conflicting pair (r1 < r2); used only to highlight a failed final validation. */
function firstConflict(queens: Int16Array): [number, number] | null {
  for (let row = 0; row < queens.length; row++) {
    if (!isSafePlacement(queens, row, queens[row])) return [row, queens[row]];
  }
  return null;
}

/**
 * Pure brute force: generates every column permutation without pruning and
 * validates the full board only at the leaves. Shows the cost of N!.
 */
export function* solveBruteForce(ctx: SolverContext): Generator<Step, void, void> {
  const { n, mode, maxSolutions } = ctx.config;
  const target = mode === 'first' ? 1 : maxSolutions;
  const queens = emptyBoard(n);
  const used = new Uint8Array(n);

  function* permute(row: number): Generator<Step, void, void> {
    if (ctx.metrics.solutions >= target) return;

    if (row === n) {
      ctx.metrics.nodes++;
      const conflict = firstConflict(queens);
      if (conflict) {
        ctx.metrics.conflicts++;
        yield ctx.emit({
          kind: 'conflict',
          row: conflict[0],
          col: conflict[1],
          prevCol: -1,
          message: `Permutation ${ctx.metrics.nodes} invalid: queens in conflict.`,
        });
        return;
      }
      ctx.metrics.solutions++;
      const snapshot = copyBoard(queens);
      ctx.solutions.push(snapshot);
      yield ctx.emit({
        kind: 'solution',
        row: -1,
        col: -1,
        prevCol: -1,
        solution: snapshot,
        message: `Solution #${ctx.metrics.solutions} after testing ${ctx.metrics.nodes} permutations.`,
      });
      return;
    }

    for (let col = 0; col < n; col++) {
      if (used[col]) continue;
      used[col] = 1;
      queens[row] = col;
      yield ctx.emit({
        kind: 'place',
        row,
        col,
        prevCol: -1,
        message: `Partial permutation: row ${row + 1} ← column ${col + 1}.`,
      });

      yield* permute(row + 1);

      queens[row] = -1;
      used[col] = 0;
      ctx.metrics.backtracks++;
      yield ctx.emit({
        kind: 'remove',
        row,
        col,
        prevCol: -1,
        message: `Release column ${col + 1} of row ${row + 1}.`,
      });

      if (ctx.metrics.solutions >= target) return;
    }
  }

  yield* permute(0);
  if (ctx.metrics.solutions === 0) ctx.status = 'unsolvable';
  else ctx.status = 'complete';
  yield ctx.emit({
    kind: 'done',
    row: -1,
    col: -1,
    prevCol: -1,
    message: ctx.status === 'unsolvable' ? 'No valid permutation found.' : 'Search complete.',
  });
}
