import { columnBit, copyBoard, diagDownBit, diagUpBit, emptyBoard } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/** Backtracking linha a linha com poda O(1) usando máscaras de bits. */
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
        message: `Solução #${ctx.metrics.solutions} encontrada após ${ctx.metrics.backtracks} backtracks.`,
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
          message: `Linha ${row + 1}, coluna ${col + 1}: atacada por uma rainha já posicionada.`,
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
        message: `Colocar rainha em (${row + 1}, ${col + 1}) e avançar para a linha ${row + 2}.`,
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
        message: `Desfazer (${row + 1}, ${col + 1}): não há continuações válidas.`,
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
    message: ctx.status === 'unsolvable' ? 'Não existe solução para este N.' : 'Busca concluída.',
  });
}
