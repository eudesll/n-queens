import type { RunSummary, SolverConfig, Step } from '../core/types';

export type WorkerRequest =
  | { type: 'start'; requestId: number; config: SolverConfig }
  | { type: 'cancel'; requestId: number };

export type WorkerResponse =
  | { type: 'batch'; requestId: number; steps: Step[] }
  | { type: 'done'; requestId: number; summary: RunSummary }
  | { type: 'error'; requestId: number; message: string };
