import { createMetrics, DEFAULT_MAX_STEPS, SOLVERS, type Metrics, type RunSummary, type SolverConfig, type SolverId, type Step } from './types';
import { solveBacktracking } from './solvers/backtracking';
import { solveForwardChecking } from './solvers/forward-checking';
import { solveBruteForce } from './solvers/brute-force';
import { solveMinConflicts } from './solvers/min-conflicts';

export type StepDraft = Omit<Step, 'metrics'>;

export interface SolverContext {
  config: SolverConfig;
  metrics: Metrics;
  solutions: Int16Array[];
  status: 'running' | 'complete' | 'unsolvable';
  stepCount: number;
  emit(draft: StepDraft): Step;
}

class StepLimitReached extends Error {}

export function createContext(config: SolverConfig): SolverContext {
  const startTime = performance.now();

  const context: SolverContext = {
    config,
    metrics: createMetrics(),
    solutions: [],
    status: 'running',
    stepCount: 0,
    emit(draft) {
      if (context.stepCount >= config.maxSteps) throw new StepLimitReached();
      context.stepCount++;
      context.metrics.elapsedMs = performance.now() - startTime;
      return { ...draft, metrics: { ...context.metrics } };
    },
  };
  return context;
}

export interface SolverRun {
  steps(): Generator<Step, void, void>;
  summary(): RunSummary;
}

/**
 * Creates a solver as a step generator. The same code runs in the Web Worker
 * (streaming in batches) and in tests (synchronous collection), without touching the DOM.
 */
export function createSolver(config: SolverConfig): SolverRun {
  const ctx = createContext(config);
  const generator = selectSolver(config.solver)(ctx);
  let limited = false;
  let completed = false;

  function* steps(): Generator<Step, void, void> {
    try {
      for (const step of generator) yield step;
      completed = true;
    } catch (error) {
      if (error instanceof StepLimitReached) {
        limited = true;
        completed = true;
      } else {
        throw error;
      }
    }
  }

  return {
    steps,
    summary(): RunSummary {
      const status = limited
        ? 'limit'
        : !completed
          ? 'limit'
          : ctx.status === 'unsolvable'
            ? 'unsolvable'
            : 'complete';
      return {
        config,
        status,
        stepCount: ctx.stepCount,
        metrics: { ...ctx.metrics },
        solutions: ctx.solutions,
      };
    },
  };
}

/** Helper for tests and synchronous execution. */
export function runSolver(config: SolverConfig): { steps: Step[]; summary: RunSummary } {
  const run = createSolver(config);
  const collected: Step[] = [];
  for (const step of run.steps()) collected.push(step);
  return { steps: collected, summary: run.summary() };
}

export function normalizeConfig(partial: Partial<SolverConfig>): SolverConfig {
  const solver: SolverId = partial.solver ?? 'min-conflicts';
  const info = SOLVERS[solver];
  const mode = info.supportsAllSolutions && partial.mode === 'all' ? 'all' : 'first';
  const n = Math.max(1, Math.min(info.maxN, Math.round(partial.n ?? 8)));
  return {
    n,
    solver,
    mode,
    maxSolutions: mode === 'all' ? (partial.maxSolutions ?? 20) : 1,
    maxSteps: partial.maxSteps ?? DEFAULT_MAX_STEPS,
    seed: partial.seed ?? 12345,
  };
}

function selectSolver(id: SolverId): (ctx: SolverContext) => Generator<Step, void, void> {
  switch (id) {
    case 'backtracking':
      return solveBacktracking;
    case 'forward-checking':
      return solveForwardChecking;
    case 'brute-force':
      return solveBruteForce;
    case 'min-conflicts':
      return solveMinConflicts;
  }
}
