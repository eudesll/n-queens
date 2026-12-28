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
  /** Decisões, tentativas ou iterações acumuladas. */
  nodes: number;
  backtracks: number;
  conflicts: number;
  solutions: number;
  restarts: number;
  /** Tempo decorrido dentro do worker, em milissegundos. */
  elapsedMs: number;
}

export interface Step {
  kind: StepKind;
  /** Linha afetada; -1 quando não se aplica. */
  row: number;
  /** Coluna de destino (ou a coluna removida, em 'remove'); -1 quando não se aplica. */
  col: number;
  /** Coluna de origem em 'move'; -1 nos demais passos. */
  prevCol: number;
  metrics: Metrics;
  message: string;
  /** Domínios por linha (bit i = coluna i permitida); apenas em 'candidates' e N pequeno. */
  candidates?: bigint[];
  /** Snapshot da solução; apenas em 'solution'. */
  solution?: Int16Array;
  /** Tabuleiro completo para passos que substituem todo o estado (ex.: 'restart'). */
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
      'Percorre linha por linha, testando colunas livres e desfazendo a escolha quando encontra um conflito. Poda agressiva com máscaras de bits.',
    maxN: 30,
    supportsAllSolutions: true,
  },
  'forward-checking': {
    id: 'forward-checking',
    label: 'Forward checking + MRV',
    description:
      'A cada rainha, reduz o conjunto de colunas candidatas das linhas restantes e escolhe sempre a linha mais restrita (MRV).',
    maxN: 24,
    supportsAllSolutions: true,
  },
  'min-conflicts': {
    id: 'min-conflicts',
    label: 'Min-conflicts (N grande)',
    description:
      'Busca local: mantém uma rainha por linha e move a rainha de uma linha conflitante para a coluna com menos conflitos, com reinícios aleatórios.',
    maxN: 150,
    supportsAllSolutions: false,
  },
  'brute-force': {
    id: 'brute-force',
    label: 'Força bruta (permutações)',
    description:
      'Testa permutações de colunas (N!) e descarta as que têm diagonais em conflito. Ótimo para ver por que cresce tão rápido.',
    maxN: 9,
    supportsAllSolutions: true,
  },
};

export const DEFAULT_MAX_STEPS = 400_000;

export function createMetrics(): Metrics {
  return { nodes: 0, backtracks: 0, conflicts: 0, solutions: 0, restarts: 0, elapsedMs: 0 };
}
