import { columnBit, copyBoard, diagDownBit, diagUpBit, emptyBoard } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/** Row-by-row backtracking with O(1) pruning using bitmasks. */
export function* solveBacktracking(ctx: SolverContext): Generator<Step, void, void> {
  const { n, mode, maxSolutions } = ctx.config;
  const target = mode === 'first' ? 1 : maxSolutions;
  const queens = emptyBoard(n);
  let columns = 0n;
  let diagDown = 0n;
  let diagUp = 0n;

  function* search(row: number): Generator<Step, void, void> {
    if (ctx.metrics.solutions >= target) return;

    if (row === n) {
      ctx.metrics.solutions++;
      const snapshot = copyBoard(queens);
      ctx.solutions.push(snapshot);
      yield ctx.emit({
        kind: 'solution',
        row: -1,
        col: -1,
        prevCol: -1,
        solution: snapshot,
        message: `Solution #${ctx.metrics.solutions} found after ${ctx.metrics.backtracks} backtracks.`,
      });
      return;
    }

    for (let col = 0; col < n; col++) {
      const bitCol = columnBit(col);
      const bitDown = diagDownBit(row, col);
      const bitUp = diagUpBit(row, col, n);
      ctx.metrics.nodes++;

      if ((columns & bitCol) !== 0n || (diagDown & bitDown) !== 0n || (diagUp & bitUp) !== 0n) {
        ctx.metrics.conflicts++;
        yield ctx.emit({
          kind: 'conflict',
          row,
          col,
          prevCol: -1,
          message: `Row ${row + 1}, column ${col + 1}: attacked by an already placed queen.`,
        });
        continue;
      }

      columns |= bitCol;
      diagDown |= bitDown;
      diagUp |= bitUp;
      queens[row] = col;
      yield ctx.emit({
        kind: 'place',
        row,
        col,
        prevCol: -1,
        message: `Place queen at (${row + 1}, ${col + 1}) and move to row ${row + 2}.`,
      });

      yield* search(row + 1);

      queens[row] = -1;
      columns &= ~bitCol;
      diagDown &= ~bitDown;
      diagUp &= ~bitUp;
      ctx.metrics.backtracks++;
      yield ctx.emit({
        kind: 'remove',
        row,
        col,
        prevCol: -1,
        message: `Undo (${row + 1}, ${col + 1}): no valid continuations.`,
      });

      if (ctx.metrics.solutions >= target) return;
    }
  }

  yield* search(0);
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
