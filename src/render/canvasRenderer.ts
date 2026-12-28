import { conflictRows, setColumns } from '../core/board';
import type { Step } from '../core/types';
import { drawStauntonQueen } from './queenArt';

export interface RenderView {
  n: number;
  board: Int16Array;
  step: Step | null;
  candidates?: bigint[];
  /** Progresso (0..1) dentro do passo atual; 1 = estado final sem interpolação. */
  alpha: number;
  reducedMotion: boolean;
}

const COLORS = {
  background: '#0d1117',
  light: '#f2efe8',
  dark: '#b9c8bf',
  grid: 'rgba(30, 41, 59, 0.16)',
  queen: '#ffffff',
  queenStroke: '#1e293b',
  active: '#fbbf24',
  activeStroke: '#78350f',
  conflict: '#f87171',
  conflictStroke: '#7f1d1d',
  candidate: '#7c3aed',
  solution: '#4ade80',
  solutionStroke: '#14532d',
  ray: 'rgba(37, 99, 235, 0.34)',
  rayConflict: 'rgba(239, 68, 68, 0.52)',
};

/** Mesma curva do token CSS --ease-out: cubic-bezier(0.23, 1, 0.32, 1). */
function easeOutUI(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  const sampleX = (u: number) =>
    3 * (1 - u) * (1 - u) * u * 0.23 + 3 * (1 - u) * u * u * 0.32 + u * u * u;
  const sampleY = (u: number) =>
    3 * (1 - u) * (1 - u) * u + 3 * (1 - u) * u * u + u * u * u;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2;
    if (sampleX(mid) < x) low = mid;
    else high = mid;
  }
  return sampleY((low + high) / 2);
}

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D indisponível.');
    this.ctx = context;
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(view: RenderView): void {
    const { ctx, width, height } = this;
    const { n, board, step, alpha } = view;
    const size = Math.min(width, height);
    const ox = (width - size) / 2;
    const oy = (height - size) / 2;
    const cell = size / n;
    const eased = view.reducedMotion ? 1 : easeOutUI(alpha);
    const kind = step?.kind;
    const solved = kind === 'solution';

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);

    this.drawTiles(ox, oy, size, cell, n);
    if (view.candidates && n <= 16) this.drawCandidates(view.candidates, board, ox, oy, cell, n);
    if (step && step.row >= 0 && (kind === 'place' || kind === 'conflict' || kind === 'move')) {
      this.drawRays(ox, oy, size, cell, n, step.row, step.col, kind === 'conflict', eased);
    }
    if (kind === 'move' && step && step.col >= 0 && step.prevCol >= 0) {
      this.drawMoveTrail(ox, oy, cell, step.row, step.prevCol, step.col, eased);
    }
    if (kind === 'conflict' && step && step.row >= 0) {
      this.highlightConflictCell(ox, oy, cell, step.row, step.col, eased);
    }

    const badRows = solved ? null : conflictRows(board);
    const animatedRow = kind === 'place' || kind === 'move' || kind === 'remove' || kind === 'conflict'
      ? step?.row ?? -1
      : -1;

    for (let row = 0; row < n; row++) {
      const col = board[row];
      if (col < 0 || row === animatedRow) continue;
      const cx = ox + (col + 0.5) * cell;
      const cy = oy + (row + 0.5) * cell;
      const settled = solved
        ? this.solutionSettle(row, n, alpha, view.reducedMotion)
        : { scale: 1, opacity: 1 };
      const color = solved
        ? COLORS.solution
        : badRows?.[row]
          ? COLORS.conflict
          : COLORS.queen;
      const stroke = solved
        ? COLORS.solutionStroke
        : badRows?.[row]
          ? COLORS.conflictStroke
          : COLORS.queenStroke;
      this.drawPiece(cx, cy, cell, {
        fill: color,
        stroke,
        opacity: settled.opacity,
        scale: settled.scale,
      }, badRows?.[row] === 1 && !view.reducedMotion ? 0.35 + 0.25 * (1 - eased) : 0);
    }

    if (step && animatedRow >= 0) {
      this.drawAnimatedPiece(step, step.kind, eased, ox, oy, cell, view.reducedMotion);
    }

    if (solved) {
      ctx.save();
      ctx.strokeStyle = COLORS.solution;
      ctx.globalAlpha = 0.4 + 0.6 * eased;
      ctx.lineWidth = Math.max(2, cell * 0.06);
      ctx.strokeRect(ox + 1.5, oy + 1.5, size - 3, size - 3);
      ctx.restore();
    }
  }

  /** Onda curta e não uniforme quando uma solução é encontrada (momento raro). */
  private solutionSettle(row: number, n: number, alpha: number, reducedMotion: boolean): { scale: number; opacity: number } {
    if (reducedMotion || alpha >= 1) return { scale: 1, opacity: 1 };
    const delay = (row / Math.max(1, n - 1)) * 0.18;
    const progress = Math.min(1, Math.max(0, (alpha - delay) / (1 - delay)));
    const eased = easeOutUI(progress);
    return { scale: 0.92 + 0.08 * eased, opacity: 0.35 + 0.65 * eased };
  }

  private drawTiles(ox: number, oy: number, size: number, cell: number, n: number): void {
    const { ctx } = this;
    if (cell < 6) {
      ctx.fillStyle = COLORS.light;
      ctx.fillRect(ox, oy, size, size);
      return;
    }
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? COLORS.light : COLORS.dark;
        ctx.fillRect(ox + col * cell, oy + row * cell, cell + 0.5, cell + 0.5);
      }
    }
    if (cell >= 14) {
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const x = ox + i * cell;
        const y = oy + i * cell;
        ctx.moveTo(x, oy);
        ctx.lineTo(x, oy + size);
        ctx.moveTo(ox, y);
        ctx.lineTo(ox + size, y);
      }
      ctx.stroke();
    }
  }

  private drawCandidates(
    domains: bigint[],
    board: Int16Array,
    ox: number,
    oy: number,
    cell: number,
    n: number,
  ): void {
    const { ctx } = this;
    if (cell < 10) return;
    const radius = Math.max(2, cell * 0.1);
    for (let row = 0; row < n; row++) {
      if (board[row] >= 0) continue;
      for (const col of setColumns(domains[row] ?? 0n)) {
        const cx = ox + (col + 0.5) * cell;
        const cy = oy + (row + 0.5) * cell;
        ctx.fillStyle = 'rgba(124, 58, 237, 0.14)';
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.candidate;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawRays(
    ox: number,
    oy: number,
    size: number,
    cell: number,
    n: number,
    row: number,
    col: number,
    isConflict: boolean,
    eased: number,
  ): void {
    if (col < 0) return;
    const { ctx } = this;
    const centerX = ox + (col + 0.5) * cell;
    const centerY = oy + (row + 0.5) * cell;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, size, size);
    ctx.clip();
    ctx.globalAlpha = 0.45 + 0.55 * eased;
    ctx.strokeStyle = isConflict ? COLORS.rayConflict : COLORS.ray;
    ctx.lineWidth = Math.max(1, cell * 0.055);
    ctx.beginPath();
    ctx.moveTo(ox, centerY);
    ctx.lineTo(ox + size, centerY);
    ctx.moveTo(centerX, oy);
    ctx.lineTo(centerX, oy + size);

    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      let r = row;
      let c = col;
      let startX = centerX;
      let startY = centerY;
      let endX = centerX;
      let endY = centerY;
      while (r + dr >= 0 && r + dr < n && c + dc >= 0 && c + dc < n) {
        r += dr;
        c += dc;
        endX = ox + (c + 0.5) * cell;
        endY = oy + (r + 0.5) * cell;
      }
      r = row;
      c = col;
      while (r - dr >= 0 && r - dr < n && c - dc >= 0 && c - dc < n) {
        r -= dr;
        c -= dc;
        startX = ox + (c + 0.5) * cell;
        startY = oy + (r + 0.5) * cell;
      }
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawMoveTrail(
    ox: number,
    oy: number,
    cell: number,
    row: number,
    prevCol: number,
    col: number,
    eased: number,
  ): void {
    const { ctx } = this;
    const y = oy + (row + 0.5) * cell;
    const from = ox + (prevCol + 0.5) * cell;
    const to = ox + (col + 0.5) * cell;
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = Math.max(1.5, cell * 0.07);
    ctx.lineCap = 'round';
    ctx.setLineDash([Math.max(3, cell * 0.14), Math.max(3, cell * 0.12)]);
    ctx.globalAlpha = 1 - 0.4 * eased;
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.lineTo(to, y);
    ctx.stroke();
    ctx.restore();
  }

  private highlightConflictCell(
    ox: number,
    oy: number,
    cell: number,
    row: number,
    col: number,
    eased: number,
  ): void {
    if (col < 0) return;
    const { ctx } = this;
    const x = ox + col * cell;
    const y = oy + row * cell;
    ctx.save();
    ctx.fillStyle = `rgba(248, 113, 113, ${0.24 + 0.14 * (1 - eased)})`;
    ctx.fillRect(x, y, cell, cell);
    if (cell >= 14) {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(2, cell * 0.075);
      ctx.lineCap = 'round';
      const pad = cell * 0.28;
      ctx.beginPath();
      ctx.moveTo(x + pad, y + pad);
      ctx.lineTo(x + cell - pad, y + cell - pad);
      ctx.moveTo(x + cell - pad, y + pad);
      ctx.lineTo(x + pad, y + cell - pad);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAnimatedPiece(
    step: Step,
    kind: Step['kind'],
    eased: number,
    ox: number,
    oy: number,
    cell: number,
    reducedMotion: boolean,
  ): void {
    const row = step.row;
    if (kind === 'remove') {
      this.drawPiece(ox + (step.col + 0.5) * cell, oy + (row + 0.5) * cell, cell, {
        fill: COLORS.conflict,
        stroke: COLORS.conflictStroke,
        opacity: 1 - eased,
        scale: 1 - 0.08 * eased,
      });
      return;
    }
    if (kind === 'conflict') {
      if (step.col >= 0) {
        this.drawPiece(ox + (step.col + 0.5) * cell, oy + (row + 0.5) * cell, cell, {
          fill: COLORS.conflict,
          stroke: COLORS.conflictStroke,
          opacity: 0.5 + 0.35 * (1 - eased),
          scale: 0.94,
        });
      }
      return;
    }
    const fromCol = kind === 'move' ? step.prevCol : step.col;
    const col = fromCol + (step.col - fromCol) * eased;
    const lift = !reducedMotion && kind === 'move' ? -Math.sin(Math.PI * eased) * cell * 0.06 : 0;
    const isPlace = kind === 'place';
    this.drawPiece(
      ox + (col + 0.5) * cell,
      oy + (row + 0.5) * cell + lift,
      cell,
      {
        fill: isPlace || kind === 'move' ? COLORS.active : COLORS.queen,
        stroke: isPlace || kind === 'move' ? COLORS.activeStroke : COLORS.queenStroke,
        opacity: isPlace ? 0.15 + 0.85 * eased : 1,
        scale: isPlace ? 0.92 + 0.08 * eased : 1 + (kind === 'move' ? 0.03 * Math.sin(Math.PI * eased) : 0),
      },
    );
  }

  private drawPiece(
    cx: number,
    cy: number,
    cell: number,
    style: { fill: string; stroke: string; opacity: number; scale: number },
    conflictRingAlpha = 0,
  ): void {
    if (cell >= 17) {
      drawStauntonQueen(this.ctx, cx, cy, cell * 0.88, style, true);
      if (conflictRingAlpha > 0) {
        const { ctx } = this;
        ctx.save();
        ctx.globalAlpha = conflictRingAlpha;
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(1.5, cell * 0.055);
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, style.opacity));
    ctx.fillStyle = style.fill;
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = Math.max(0.8, cell * 0.1);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.4, cell * 0.36 * style.scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
