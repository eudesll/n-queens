import type { RunSummary, SolverConfig, Step } from '../core/types';
import type { WorkerRequest, WorkerResponse } from './workerProtocol';

export interface RunHandlers {
  onBatch(steps: Step[]): void;
  onDone(summary: RunSummary): void;
  onError(message: string): void;
}

export class SolverWorkerClient {
  private worker: Worker;
  private requestId = 0;
  private active: { requestId: number; handlers: RunHandlers } | null = null;

  constructor() {
    this.worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (!this.active || message.requestId !== this.active.requestId) return;

      switch (message.type) {
        case 'batch':
          this.active.handlers.onBatch(message.steps);
          break;
        case 'done':
          this.active.handlers.onDone(message.summary);
          this.active = null;
          break;
        case 'error':
          this.active.handlers.onError(message.message);
          this.active = null;
          break;
      }
    };
    this.worker.onerror = (event) => {
      this.active?.handlers.onError(event.message || 'Erro no Web Worker.');
      this.active = null;
    };
  }

  /** Inicia uma resolução e devolve uma função para cancelá-la. */
  run(config: SolverConfig, handlers: RunHandlers): () => void {
    const requestId = ++this.requestId;
    this.active = { requestId, handlers };
    const request: WorkerRequest = { type: 'start', requestId, config };
    this.worker.postMessage(request);
    return () => {
      if (this.active?.requestId === requestId) {
        this.active = null;
        const cancel: WorkerRequest = { type: 'cancel', requestId };
        this.worker.postMessage(cancel);
      }
    };
  }

  dispose(): void {
    this.worker.terminate();
    this.active = null;
  }
}
