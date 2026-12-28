import { columnBit, copyBoard, emptyBoard, popcount, setColumns } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/**
 * Forward checking com heurística MRV (Minimum Remaining Values):
 * após cada posicionamento, remove colunas e diagonais atacadas dos domínios
 * das linhas ainda livres e escolhe a linha com menos opções.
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
        message: `Solução #${ctx.metrics.solutions} encontrada por propagação de restrições.`,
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
        message: `Linha ${bestRow + 1} ficou sem colunas candidatas: poda da ramificação.`,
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
        message: `MRV escolhe a linha ${bestRow + 1}, com ${bestSize} coluna(s) candidata(s).`,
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
        message: `Fixar (${bestRow + 1}, ${col + 1}) e propagar restrições às demais linhas.`,
      });

      yield* search(placed + 1, nextDomains);

      queens[bestRow] = -1;
      ctx.metrics.backtracks++;
      yield ctx.emit({
        kind: 'remove',
        row: bestRow,
        col,
        prevCol: -1,
        message: `Retirar (${bestRow + 1}, ${col + 1}) e tentar a próxima candidata.`,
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
    message: ctx.status === 'unsolvable' ? 'Não existe solução para este N.' : 'Busca concluída.',
  });
}
