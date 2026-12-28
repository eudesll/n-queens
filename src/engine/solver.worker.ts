/// <reference lib="webworker" />
import { createSolver } from '../core/solver';
import type { SolverConfig } from '../core/types';
import type { WorkerRequest, WorkerResponse } from './workerProtocol';

const BATCH_SIZE = 256;

let currentRequest = -1;
let cancelled = false;

function post(response: WorkerResponse): void {
  self.postMessage(response);
}

const yieldToEventLoop = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

self.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const message = event.data;
  if (message.type === 'cancel') {
    if (message.requestId === currentRequest) cancelled = true;
    return;
  }
  if (message.type === 'start') {
    void run(message.requestId, message.config);
  }
};

async function run(requestId: number, config: SolverConfig): Promise<void> {
  currentRequest = requestId;
  cancelled = false;

  try {
    const solver = createSolver(config);
    let batch = [];

    for (const step of solver.steps()) {
      if (cancelled || currentRequest !== requestId) return;
      batch.push(step);
      if (batch.length >= BATCH_SIZE) {
        post({ type: 'batch', requestId, steps: batch });
        batch = [];
        // Devolve o controle ao event loop para aceitar mensagens de cancelamento.
        await yieldToEventLoop();
      }
    }

    if (batch.length > 0) post({ type: 'batch', requestId, steps: batch });
    if (!cancelled && currentRequest === requestId) {
      post({ type: 'done', requestId, summary: solver.summary() });
    }
  } catch (error) {
    if (!cancelled && currentRequest === requestId) {
      post({
        type: 'error',
        requestId,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
