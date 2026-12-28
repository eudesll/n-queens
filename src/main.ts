import './styles.css';
import { normalizeConfig } from './core/solver';
import { SOLVERS, type RunSummary, type SolverConfig, type SolverId, type Step } from './core/types';
import { Player } from './engine/player';
import { SolverWorkerClient } from './engine/workerClient';
import { CanvasRenderer } from './render/canvasRenderer';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemento #${id} não encontrado.`);
  return node as T;
}

const ui = {
  canvas: el<HTMLCanvasElement>('board'),
  canvasWrap: el<HTMLDivElement>('canvas-wrap'),
  status: el<HTMLDivElement>('status'),
  badge: el<HTMLDivElement>('stage-badge'),
  algorithm: el<HTMLSelectElement>('algorithm'),
  algorithmHint: el<HTMLParagraphElement>('algorithm-hint'),
  n: el<HTMLInputElement>('n'),
  nValue: el<HTMLOutputElement>('n-value'),
  presets: el<HTMLDivElement>('presets'),
  mode: el<HTMLDivElement>('mode'),
  run: el<HTMLButtonElement>('run'),
  runLabel: el<HTMLSpanElement>('run-label'),
  limitNote: el<HTMLParagraphElement>('limit-note'),
  play: el<HTMLButtonElement>('play'),
  playLabel: el<HTMLSpanElement>('play-label'),
  prev: el<HTMLButtonElement>('prev'),
  next: el<HTMLButtonElement>('next'),
  reset: el<HTMLButtonElement>('reset'),
  speed: el<HTMLInputElement>('speed'),
  speedValue: el<HTMLOutputElement>('speed-value'),
  timeline: el<HTMLInputElement>('timeline'),
  stepCurrent: el<HTMLSpanElement>('step-current'),
  stepTotal: el<HTMLSpanElement>('step-total'),
  stepMessage: el<HTMLParagraphElement>('step-message'),
  mSteps: el<HTMLElement>('m-steps'),
  mNodes: el<HTMLElement>('m-nodes'),
  mConflicts: el<HTMLElement>('m-conflicts'),
  mBacktracks: el<HTMLElement>('m-backtracks'),
  mSolutions: el<HTMLElement>('m-solutions'),
  mTime: el<HTMLElement>('m-time'),
  solutions: el<HTMLDivElement>('solutions'),
  solutionsCount: el<HTMLSpanElement>('solutions-count'),
};

const numberFormat = new Intl.NumberFormat('pt-BR');
const fmt = (value: number): string => numberFormat.format(value);
const fmtTime = (ms: number): string => ms < 1000 ? `${ms.toFixed(1)} ms` : `${(ms / 1000).toFixed(2)} s`;
const stepsPerSecond = (): number => Math.round(Math.exp((Number(ui.speed.value) / 100) * Math.log(1200)));

const renderer = new CanvasRenderer(ui.canvas);
const worker = new SolverWorkerClient();
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let player = new Player(Number(ui.n.value));
let cancelRun: (() => void) | null = null;
let config: SolverConfig | null = null;
let playing = false;
let summaryReceived = false;
let accumulator = 0;
let lastFrame = 0;
let dirty = true;
let renderedSolutionCount = -1;
let selectedMode: 'first' | 'all' = 'first';

function setStatus(state: 'idle' | 'running' | 'ready' | 'limit' | 'error', text: string): void {
  ui.status.dataset.state = state;
  ui.status.textContent = text;
}

function currentSolver(): SolverId {
  return ui.algorithm.value as SolverId;
}

function syncConfigUI(): void {
  const info = SOLVERS[currentSolver()];
  ui.algorithmHint.textContent = info.description;
  ui.n.max = String(info.maxN);
  if (Number(ui.n.value) > info.maxN) ui.n.value = String(info.maxN);
  const n = Number(ui.n.value);
  ui.nValue.value = String(n);
  ui.badge.textContent = `${info.label} · N = ${n}`;

  for (const button of ui.presets.querySelectorAll<HTMLButtonElement>('button[data-n]')) {
    const preset = Number(button.dataset.n);
    button.disabled = preset > info.maxN;
    button.classList.toggle('is-active', preset === n);
  }
  for (const button of ui.mode.querySelectorAll<HTMLButtonElement>('button[data-mode]')) {
    const mode = button.dataset.mode as 'first' | 'all';
    button.disabled = mode === 'all' && !info.supportsAllSolutions;
    button.classList.toggle('is-active', mode === selectedMode);
  }
  if (!info.supportsAllSolutions) selectedMode = 'first';
  ui.limitNote.textContent = `Limite deste algoritmo: N ≤ ${info.maxN}. Máximo de 400.000 passos por execução.`;
}

function syncControls(): void {
  const computing = cancelRun !== null;
  const hasSteps = player.total > 0;
  ui.run.dataset.cancel = String(computing);
  ui.runLabel.textContent = computing ? 'Cancelar' : 'Resolver';
  ui.run.querySelector('.btn-icon')!.innerHTML = computing
    ? '<path d="M7 7h10v10H7z" fill="currentColor" />'
    : '<path d="M8 5.5v13l10-6.5z" fill="currentColor" />';
  ui.play.disabled = !hasSteps;
  ui.playLabel.textContent = playing ? 'Pausar' : 'Reproduzir';
  ui.play.querySelector('.btn-icon')!.innerHTML = playing
    ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />'
    : '<path d="M8 5.5v13l10-6.5z" fill="currentColor" />';
  ui.prev.disabled = !hasSteps || player.position === 0;
  ui.next.disabled = !hasSteps || player.position >= player.total;
  ui.reset.disabled = !hasSteps || player.position === 0;
  ui.timeline.max = String(player.total);
  ui.timeline.value = String(player.position);
  ui.stepCurrent.textContent = fmt(player.position);
  ui.stepTotal.textContent = fmt(player.total);
  ui.speedValue.value = `${fmt(stepsPerSecond())} passos/s`;
}

function syncMetrics(): void {
  const m = player.metrics;
  ui.mSteps.textContent = fmt(player.position);
  ui.mNodes.textContent = fmt(m.nodes);
  ui.mConflicts.textContent = fmt(m.conflicts);
  ui.mBacktracks.textContent = fmt(m.backtracks);
  ui.mSolutions.textContent = fmt(m.solutions);
  ui.mTime.textContent = fmtTime(m.elapsedMs);
  const step = player.current;
  ui.stepMessage.textContent = step?.message ?? 'Estado inicial. Clique em Reproduzir ou avance passo a passo.';
  ui.stepMessage.dataset.kind = step?.kind ?? 'idle';
}

function syncSolutions(): void {
  const solutions = player.solutions;
  if (solutions.length === renderedSolutionCount) return;
  renderedSolutionCount = solutions.length;
  ui.solutionsCount.textContent = String(solutions.length);
  ui.solutions.textContent = '';
  if (solutions.length === 0) {
    ui.solutions.textContent = 'Nenhuma solução ainda.';
    return;
  }
  for (const solution of solutions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'solution-item';
    const label = document.createElement('span');
    label.textContent = `Solução #${solution.index}`;
    const position = document.createElement('span');
    position.textContent = `passo ${fmt(solution.stepIndex + 1)}`;
    button.append(label, position);
    button.addEventListener('click', () => {
      playing = false;
      accumulator = 0;
      player.seek(solution.stepIndex + 1);
      syncControls();
      syncMetrics();
      dirty = true;
    });
    ui.solutions.append(button);
  }
}

function syncAll(): void {
  syncControls();
  syncMetrics();
  syncSolutions();
  dirty = true;
}

function applySummary(summary: RunSummary): void {
  if (summary.status === 'unsolvable') {
    setStatus('ready', 'Sem solução para este N');
  } else if (summary.status === 'limit') {
    setStatus('limit', 'Limite de passos atingido');
  } else {
    const count = summary.metrics.solutions;
    setStatus('ready', `${fmt(count)} ${count === 1 ? 'solução' : 'soluções'} · ${fmtTime(summary.metrics.elapsedMs)}`);
  }
  ui.limitNote.textContent =
    summary.status === 'limit'
      ? 'Limite de 400.000 passos atingido. Use "Primeira solução", diminua N ou escolha outro algoritmo.'
      : `Concluído em ${fmt(summary.stepCount)} passos (${fmtTime(summary.metrics.elapsedMs)} de cálculo no worker).`;
}

function stopCurrentRun(message: string): void {
  if (cancelRun) {
    cancelRun();
    cancelRun = null;
    playing = false;
    accumulator = 0;
    setStatus('idle', message);
  }
}

function startOrCancel(): void {
  if (cancelRun) {
    stopCurrentRun('Execução interrompida');
    syncControls();
    dirty = true;
    return;
  }

  const nextConfig = normalizeConfig({
    n: Number(ui.n.value),
    solver: currentSolver(),
    mode: selectedMode,
    seed: 12345,
  });
  config = nextConfig;
  player = new Player(nextConfig.n);
  renderedSolutionCount = -1;
  playing = false;
  summaryReceived = false;
  accumulator = 0;
  lastFrame = 0;
  renderer.resize();

  setStatus('running', 'Resolvendo no worker...');
  cancelRun = worker.run(nextConfig, {
    onBatch(steps: Step[]) {
      player.append(steps);
      if (!playing && !summaryReceived) {
        playing = true;
        accumulator = 0;
      }
      syncAll();
    },
    onDone(summary: RunSummary) {
      summaryReceived = true;
      cancelRun = null;
      player.finish(summary);
      applySummary(summary);
      syncAll();
    },
    onError(message: string) {
      cancelRun = null;
      playing = false;
      setStatus('error', `Erro: ${message}`);
      syncControls();
    },
  });
  syncAll();
}

function togglePlay(): void {
  if (player.total === 0) return;
  if (playing) {
    playing = false;
  } else {
    if (player.position >= player.total) player.seek(0);
    playing = true;
    accumulator = 0;
  }
  syncControls();
}

function seekRelative(delta: number): void {
  playing = false;
  accumulator = 0;
  player.seek(player.position + delta);
  syncControls();
  syncMetrics();
  dirty = true;
}

function frame(now: number): void {
  const dt = lastFrame === 0 ? 0 : Math.min(now - lastFrame, 100);
  lastFrame = now;
  const duration = 1000 / stepsPerSecond();

  if (playing) {
    accumulator += dt;
    let budget = Math.max(16, Math.min(200, Math.round(stepsPerSecond() / 8)));
    while (accumulator >= duration && budget > 0 && player.position < player.total) {
      player.stepForward();
      accumulator -= duration;
      budget--;
    }
    if (player.position < player.total) {
      accumulator = Math.min(accumulator, duration * 2);
    } else if (summaryReceived) {
      playing = false;
      accumulator = 0;
    } else {
      accumulator = Math.min(accumulator, duration);
    }
    syncControls();
    syncMetrics();
    syncSolutions();
    dirty = true;
  }

  if (dirty) {
    renderer.render({
      n: config?.n ?? Number(ui.n.value),
      board: player.board,
      step: player.current,
      candidates: player.currentCandidates,
      // Passos por teclado/scrub são instantâneos; a interpolação existe só na reprodução.
      alpha: playing && !reducedMotionQuery.matches ? Math.min(1, accumulator / duration) : 1,
      reducedMotion: reducedMotionQuery.matches,
    });
    dirty = false;
  }
  requestAnimationFrame(frame);
}

ui.run.addEventListener('click', startOrCancel);
ui.play.addEventListener('click', togglePlay);
ui.prev.addEventListener('click', () => seekRelative(-1));
ui.next.addEventListener('click', () => seekRelative(1));
ui.reset.addEventListener('click', () => seekRelative(-player.position));
ui.timeline.addEventListener('input', () => {
  playing = false;
  accumulator = 0;
  player.seek(Number(ui.timeline.value));
  syncControls();
  syncMetrics();
  dirty = true;
});
ui.algorithm.addEventListener('change', () => {
  stopCurrentRun('Pronto');
  player.reset(Number(ui.n.value));
  renderedSolutionCount = -1;
  syncConfigUI();
  syncAll();
});
ui.n.addEventListener('input', () => {
  stopCurrentRun('Pronto');
  player.reset(Number(ui.n.value));
  renderedSolutionCount = -1;
  syncConfigUI();
  syncAll();
});
ui.presets.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-n]');
  if (!button || button.disabled) return;
  ui.n.value = button.dataset.n!;
  ui.n.dispatchEvent(new Event('input', { bubbles: true }));
});
ui.mode.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
  if (!button || button.disabled) return;
  selectedMode = button.dataset.mode as 'first' | 'all';
  stopCurrentRun('Pronto');
  player.reset(Number(ui.n.value));
  renderedSolutionCount = -1;
  syncConfigUI();
  syncAll();
});
ui.speed.addEventListener('input', syncControls);
new ResizeObserver(() => {
  renderer.resize();
  dirty = true;
}).observe(ui.canvasWrap);
reducedMotionQuery.addEventListener('change', () => { dirty = true; });

document.addEventListener('keydown', (event) => {
  const tag = (event.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (event.code === 'Space') {
    event.preventDefault();
    togglePlay();
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    seekRelative(1);
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    seekRelative(-1);
  } else if (event.key.toLowerCase() === 'r') {
    event.preventDefault();
    seekRelative(-player.position);
  }
});

syncConfigUI();
syncAll();
requestAnimationFrame(frame);
