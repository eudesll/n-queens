import { copyBoard, emptyBoard, isSafePlacement } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/** Primeiro conflito em pares (r1 < r2); usado apenas para destacar a falha na validação final. */
function firstConflict(queens: Int16Array): [number, number] | null {
  for (let row = 0; row < queens.length; row++) {
    if (!isSafePlacement(queens, row, queens[row])) return [row, queens[row]];
  }
  return null;
}

/**
 * Força bruta "pura": gera todas as permutações de colunas sem poda e
 * valida o tabuleiro completo apenas nas folhas. Mostra o custo de N!.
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
          message: `Permutação ${ctx.metrics.nodes} inválida: rainhas em conflito.`,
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
        message: `Solução #${ctx.metrics.solutions} após testar ${ctx.metrics.nodes} permutações.`,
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
        message: `Permutação parcial: linha ${row + 1} ← coluna ${col + 1}.`,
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
        message: `Liberar coluna ${col + 1} da linha ${row + 1}.`,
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
    message: ctx.status === 'unsolvable' ? 'Nenhuma permutação válida.' : 'Busca concluída.',
  });
}
