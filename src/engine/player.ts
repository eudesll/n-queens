import { copyBoard, emptyBoard } from '../core/board';
import { createMetrics, type Metrics, type RunSummary, type Step } from '../core/types';

const CHECKPOINT_INTERVAL = 512;

interface Checkpoint {
  index: number;
  state: Int16Array;
}

/**
 * Log de passos reversível. Mantém o estado atual do tabuleiro e checkpoints
 * periódicos para permitir navegação livre na timeline sem guardar um
 * snapshot completo a cada passo.
 */
export class Player {
  private steps: Step[] = [];
  private state: Int16Array;
  private cursor = -1;
  private checkpoints: Checkpoint[] = [];
  private solutionSteps: number[] = [];
  private candidatesAtStep: Array<bigint[] | undefined> = [];
  private summary: RunSummary | null = null;

  constructor(n: number) {
    this.state = emptyBoard(n);
  }

  reset(n: number = this.state.length): void {
    this.steps = [];
    this.state = emptyBoard(n);
    this.cursor = -1;
    this.checkpoints = [];
    this.solutionSteps = [];
    this.candidatesAtStep = [];
    this.summary = null;
  }

  append(batch: Step[]): void {
    for (const step of batch) {
      const index = this.steps.length;
      this.steps.push(step);
      if (step.kind === 'solution') this.solutionSteps.push(index);
      const previous = index > 0 ? this.candidatesAtStep[index - 1] : undefined;
      this.candidatesAtStep.push(
        step.kind === 'candidates'
          ? step.candidates
          : step.kind === 'restart' || step.kind === 'solution'
            ? undefined
            : previous,
      );
      if ((index + 1) % CHECKPOINT_INTERVAL === 0) {
        this.checkpoints.push({ index, state: copyBoard(this.state) });
      }
    }
  }

  finish(summary: RunSummary): void {
    this.summary = summary;
  }

  get total(): number {
    return this.steps.length;
  }

  get position(): number {
    return this.cursor + 1;
  }

  get current(): Step | null {
    return this.cursor >= 0 ? this.steps[this.cursor] : null;
  }

  get board(): Int16Array {
    return this.state;
  }

  get currentCandidates(): bigint[] | undefined {
    return this.cursor >= 0 ? this.candidatesAtStep[this.cursor] : undefined;
  }

  get metrics(): Metrics {
    return this.cursor >= 0 ? this.steps[this.cursor].metrics : createMetrics();
  }

  get solutions(): ReadonlyArray<{ index: number; stepIndex: number; board: Int16Array }> {
    return this.solutionSteps.map((stepIndex, index) => ({
      index: index + 1,
      stepIndex,
      board: this.steps[stepIndex].solution ?? emptyBoard(this.state.length),
    }));
  }

  get runSummary(): RunSummary | null {
    return this.summary;
  }

  /** `position` é 0..total, enquanto `cursor` é -1..total-1. */
  stepForward(): boolean {
    return this.seek(this.cursor + 2);
  }

  stepBackward(): boolean {
    return this.seek(this.cursor);
  }

  /** Posiciona o cursor no passo `target` (0 = estado inicial, total = último passo). */
  seek(target: number): boolean {
    const clamped = Math.max(-1, Math.min(this.steps.length - 1, target - 1));
    if (clamped === this.cursor) return false;

    if (clamped === this.cursor - 1) {
      this.revertStep(this.steps[this.cursor]);
      this.cursor--;
      return true;
    }
    if (clamped === this.cursor + 1) {
      this.cursor++;
      this.applyStep(this.steps[this.cursor]);
      return true;
    }

    const checkpoint = this.findCheckpoint(clamped);
    this.state = checkpoint ? copyBoard(checkpoint.state) : emptyBoard(this.state.length);
    this.cursor = checkpoint ? checkpoint.index : -1;
    while (this.cursor < clamped) {
      this.cursor++;
      this.applyStep(this.steps[this.cursor]);
    }
    return true;
  }

  private findCheckpoint(target: number): Checkpoint | null {
    let low = 0;
    let high = this.checkpoints.length - 1;
    let best: Checkpoint | null = null;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const cp = this.checkpoints[mid];
      if (cp.index <= target) {
        best = cp;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return best;
  }

  private applyStep(step: Step): void {
    switch (step.kind) {
      case 'place':
      case 'move':
        this.state[step.row] = step.col;
        break;
      case 'remove':
        this.state[step.row] = -1;
        break;
      case 'restart':
        if (step.board) this.state = copyBoard(step.board);
        break;
    }
  }

  private revertStep(step: Step): void {
    switch (step.kind) {
      case 'place':
        this.state[step.row] = -1;
        break;
      case 'move':
        this.state[step.row] = step.prevCol;
        break;
      case 'remove':
        this.state[step.row] = step.col;
        break;
      case 'restart':
        if (step.prevBoard) this.state = copyBoard(step.prevBoard);
        break;
    }
  }

}
