import { describe, expect, it } from 'vitest';
import { countConflicts, emptyBoard, isSafePlacement, isSolution } from '../src/core/board';
import { normalizeConfig, runSolver } from '../src/core/solver';
import type { SolverId } from '../src/core/types';
import { Player } from '../src/engine/player';

// OEIS A000170: número de soluções para N = 1..8
const KNOWN_COUNTS = [1, 0, 0, 2, 10, 4, 40, 92];

describe('regras do tabuleiro', () => {
  it('valida posições e conta conflitos', () => {
    const solved = Int16Array.from([0, 4, 7, 5, 2, 6, 1, 3]);
    expect(isSolution(solved)).toBe(true);
    expect(countConflicts(solved)).toBe(0);

    const invalid = Int16Array.from([0, 0, 2, 3, 4, 5, 6, 7]);
    expect(isSafePlacement(invalid, 1, 0)).toBe(false);
    expect(isSolution(invalid)).toBe(false);
    expect(countConflicts(invalid)).toBeGreaterThan(0);
  });
});

describe('solvers exatos', () => {
  for (const solver of ['backtracking', 'forward-checking'] as SolverId[]) {
    it(`${solver} encontra a quantidade correta de soluções para N = 1..8`, () => {
      for (let n = 1; n <= 8; n++) {
        const { summary, steps } = runSolver(
          normalizeConfig({ n, solver, mode: 'all', maxSolutions: 100, maxSteps: 500_000 }),
        );
        expect(summary.status).toBe(KNOWN_COUNTS[n - 1] === 0 ? 'unsolvable' : 'complete');
        expect(summary.solutions.length).toBe(KNOWN_COUNTS[n - 1]);
        expect(steps.at(-1)?.kind).toBe('done');
        for (const board of summary.solutions) expect(isSolution(board)).toBe(true);
      }
    });
  }

  it('força bruta encontra as soluções corretas para N = 4..7', () => {
    for (let n = 4; n <= 7; n++) {
      const { summary } = runSolver(
        normalizeConfig({ n, solver: 'brute-force', mode: 'all', maxSolutions: 100 }),
      );
      expect(summary.status).toBe('complete');
      expect(summary.solutions.length).toBe(KNOWN_COUNTS[n - 1]);
      for (const board of summary.solutions) expect(isSolution(board)).toBe(true);
    }
  });
});

describe('min-conflicts', () => {
  it('resolve tabuleiros grandes de forma determinística', () => {
    for (const n of [8, 12, 20, 40, 80, 120]) {
      const { summary } = runSolver(normalizeConfig({ n, solver: 'min-conflicts', seed: 42 }));
      expect(summary.status).toBe('complete');
      expect(summary.solutions.length).toBe(1);
      expect(isSolution(summary.solutions[0])).toBe(true);
      expect(summary.solutions[0].length).toBe(n);
    }
  });
});

describe('reversibilidade do log de passos', () => {
  const cases: Array<Partial<Parameters<typeof normalizeConfig>[0]>> = [
    { n: 6, solver: 'backtracking', mode: 'all' },
    { n: 6, solver: 'forward-checking', mode: 'all' },
    { n: 5, solver: 'brute-force', mode: 'first' },
    { n: 30, solver: 'min-conflicts' },
  ];

  for (const partial of cases) {
    it(`player reconstrói o estado corretamente para ${partial.solver ?? 'min-conflicts'}`, () => {
      const config = normalizeConfig(partial);
      const { steps, summary } = runSolver(config);
      const player = new Player(config.n);
      player.append(steps);
      player.finish(summary);
      expect(player.total).toBe(steps.length);

      // Navegação por checkpoints (saltos grandes) e depois de volta ao início.
      const positions = [0, Math.floor(steps.length / 2), steps.length, Math.floor(steps.length / 3), 0];
      for (const position of positions) {
        player.seek(position);
        if (position === 0) {
          expect([...player.board]).toEqual([...emptyBoard(config.n)]);
        } else if (player.current?.kind === 'solution') {
          expect(isSolution(player.board)).toBe(true);
        }
      }
      for (let position = 1; position <= Math.min(600, steps.length); position++) {
        player.seek(position);
        expect(player.position).toBe(position);
      }
      for (let position = Math.min(600, steps.length); position >= 0; position--) {
        player.seek(position);
        expect(player.position).toBe(position);
      }
      expect([...player.board]).toEqual([...emptyBoard(config.n)]);
    });
  }

  it('avança e retrocede um passo por vez', () => {
    const config = normalizeConfig({ n: 8, solver: 'backtracking' });
    const { steps } = runSolver(config);
    const player = new Player(config.n);
    player.append(steps);
    expect(player.position).toBe(0);
    for (let i = 1; i <= 20; i++) {
      expect(player.stepForward()).toBe(true);
      expect(player.position).toBe(i);
      expect(player.current).toBe(steps[i - 1]);
    }
    for (let i = 19; i >= 0; i--) {
      expect(player.stepBackward()).toBe(true);
      expect(player.position).toBe(i);
    }
    expect([...player.board]).toEqual([...emptyBoard(config.n)]);
  });
});

describe('normalização de configuração', () => {
  it('limita N e desativa "todas as soluções" para min-conflicts', () => {
    expect(normalizeConfig({ n: 100, solver: 'backtracking' }).n).toBe(30);
    const local = normalizeConfig({ n: 60, solver: 'min-conflicts', mode: 'all' });
    expect(local.mode).toBe('first');
    expect(local.n).toBe(60);
  });
});
