export type SolverId = 'backtracking' | 'forward-checking' | 'brute-force' | 'min-conflicts';

export type StepKind =
  | 'place'
  | 'remove'
  | 'conflict'
  | 'candidates'
  | 'move'
  | 'restart'
  | 'solution'
  | 'done';

export interface Metrics {
  /** Accumulated decisions, attempts, or iterations. */
  nodes: number;
  backtracks: number;
  conflicts: number;
  solutions: number;
  restarts: number;
  /** Elapsed time inside the worker, in milliseconds. */
  elapsedMs: number;
}

export interface Step {
  kind: StepKind;
  /** Affected row; -1 when not applicable. */
  row: number;
  /** Destination column (or removed column, in 'remove'); -1 when not applicable. */
  col: number;
  /** Origin column in 'move'; -1 in all other steps. */
  prevCol: number;
  metrics: Metrics;
  message: string;
  /** Domains per row (bit i = column i allowed); only in 'candidates' and small N. */
  candidates?: bigint[];
  /** Solution snapshot; only in 'solution'. */
  solution?: Int16Array;
  /** Full board for steps that replace the entire state (e.g. 'restart'). */
  board?: Int16Array;
  prevBoard?: Int16Array;
}

export interface SolverConfig {
  n: number;
  solver: SolverId;
  mode: 'first' | 'all';
  maxSolutions: number;
  maxSteps: number;
  seed: number;
}

export interface RunSummary {
  config: SolverConfig;
  status: 'complete' | 'limit' | 'unsolvable';
  stepCount: number;
  metrics: Metrics;
  solutions: Int16Array[];
}

export interface SolverInfo {
  id: SolverId;
  label: string;
  description: string;
  maxN: number;
  supportsAllSolutions: boolean;
}

export const SOLVERS: Record<SolverId, SolverInfo> = {
  backtracking: {
    id: 'backtracking',
    label: 'Backtracking (bitmask)',
    description:
      'Goes row by row, trying open columns and undoing the choice on a conflict. Prunes aggressively with bitmasks.',
    maxN: 30,
    supportsAllSolutions: true,
  },
  'forward-checking': {
    id: 'forward-checking',
    label: 'Forward checking + MRV',
    description:
      'After each queen, narrows the candidate columns of remaining rows and picks the most constrained row (MRV).',
    maxN: 24,
    supportsAllSolutions: true,
  },
  'min-conflicts': {
    id: 'min-conflicts',
    label: 'Min-conflicts (large N)',
    description:
      'Local search: keeps one queen per row and moves a queen from a conflicting row to the lowest-cost column, with random restarts.',
    maxN: 150,
    supportsAllSolutions: false,
  },
  'brute-force': {
    id: 'brute-force',
    label: 'Brute force (permutations)',
    description:
      'Tests column permutations (N!) and rejects those with diagonal conflicts. Great for seeing why it grows so fast.',
    maxN: 9,
    supportsAllSolutions: true,
  },
};

export const DEFAULT_MAX_STEPS = 400_000;

export function createMetrics(): Metrics {
  return { nodes: 0, backtracks: 0, conflicts: 0, solutions: 0, restarts: 0, elapsedMs: 0 };
}
