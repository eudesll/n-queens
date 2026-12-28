import { conflictRows, copyBoard, countConflicts, emptyBoard } from '../board';
import type { SolverContext } from '../solver';
import type { Step } from '../types';

/** PRNG determinístico (mulberry32) para reproduzir execuções e testar. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Busca local para N grande: uma rainha por linha, movendo sempre uma rainha
 * conflitante para a coluna de menor custo, com reinícios aleatórios.
 */
export function* solveMinConflicts(ctx: SolverContext): Generator<Step, void, void> {
  const { n, seed } = ctx.config;
  const rng = mulberry32(seed);
  const queens = emptyBoard(n);
  const colCount = new Int16Array(n);
  const downCount = new Int16Array(2 * n - 1);
  const upCount = new Int16Array(2 * n - 1);
  const maxIterationsPerRestart = Math.max(400, n * 60);
  const maxRestarts = n <= 6 ? 20 : 30;

  function add(row: number, col: number): void {
    queens[row] = col;
    colCount[col]++;
    downCount[row + col]++;
    upCount[row - col + n - 1]++;
  }

  function remove(row: number): void {
    const col = queens[row];
    colCount[col]--;
    downCount[row + col]--;
    upCount[row - col + n - 1]--;
    queens[row] = -1;
  }

  /** Quantas outras rainhas atacam a casa (row, col). */
  function cost(row: number, col: number): number {
    const own = queens[row];
    const ownHere = col === own ? 1 : 0;
    return (
      colCount[col] - ownHere +
      downCount[row + col] - ownHere +
      upCount[row - col + n - 1] - ownHere
    );
  }

  function randomize(): void {
    queens.fill(-1);
    colCount.fill(0);
    downCount.fill(0);
    upCount.fill(0);
    for (let row = 0; row < n; row++) {
      add(row, Math.floor(rng() * n));
    }
  }

  for (let restart = 0; restart < maxRestarts; restart++) {
    const previousBoard = restart === 0 ? emptyBoard(n) : copyBoard(queens);
    randomize();
    let conflicts = countConflicts(queens);
    ctx.metrics.restarts = restart;

    if (restart === 0) {
      yield ctx.emit({
        kind: 'restart',
        row: -1,
        col: -1,
        prevCol: -1,
        board: copyBoard(queens),
        prevBoard: previousBoard,
        message: `Estado inicial aleatório com ${conflicts} conflito(s).`,
      });
    } else {
      yield ctx.emit({
        kind: 'restart',
        row: -1,
        col: -1,
        prevCol: -1,
        board: copyBoard(queens),
        prevBoard: previousBoard,
        message: `Reinício #${restart}: novo tabuleiro com ${conflicts} conflito(s).`,
      });
    }

    for (let iteration = 0; iteration < maxIterationsPerRestart; iteration++) {
      if (conflicts === 0) {
        ctx.metrics.solutions++;
        const snapshot = copyBoard(queens);
        ctx.solutions.push(snapshot);
        ctx.status = 'complete';
        yield ctx.emit({
          kind: 'solution',
          row: -1,
          col: -1,
          prevCol: -1,
          solution: snapshot,
          message: `Solução encontrada após ${ctx.metrics.nodes} movimentos e ${restart} reinício(s).`,
        });
        yield ctx.emit({
          kind: 'done',
          row: -1,
          col: -1,
          prevCol: -1,
          message: 'Busca concluída.',
        });
        return;
      }

      const bad = conflictRows(queens);
      const conflicted: number[] = [];
      for (let row = 0; row < n; row++) if (bad[row]) conflicted.push(row);
      const row = conflicted[Math.floor(rng() * conflicted.length)];

      let bestCost = Infinity;
      let bestCols: number[] = [];
      for (let col = 0; col < n; col++) {
        const value = cost(row, col);
        if (value < bestCost) {
          bestCost = value;
          bestCols = [col];
        } else if (value === bestCost) {
          bestCols.push(col);
        }
      }
      const newCol = bestCols[Math.floor(rng() * bestCols.length)];
      const prevCol = queens[row];
      const previousCost = cost(row, prevCol);

      ctx.metrics.nodes++;
      if (bestCost > previousCost) ctx.metrics.conflicts++;
      remove(row);
      add(row, newCol);
      conflicts = countConflicts(queens);

      yield ctx.emit({
        kind: 'move',
        row,
        col: newCol,
        prevCol,
        message: `Mover rainha da linha ${row + 1}: coluna ${prevCol + 1} → ${newCol + 1} (${conflicts} conflito(s) restantes).`,
      });
    }
  }

  ctx.status = 'unsolvable';
  yield ctx.emit({
    kind: 'done',
    row: -1,
    col: -1,
    prevCol: -1,
    message: 'Limite de reinícios atingido sem solução.',
  });
}
