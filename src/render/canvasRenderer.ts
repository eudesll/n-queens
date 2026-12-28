import { conflictRows, setColumns } from '../core/board';
import type { Step } from '../core/types';

export interface RenderView {
  n: number;
  board: Int16Array;
  step: Step | null;
  candidates?: bigint[];
  /** Progresso (0..1) dentro do passo atual, usado para interpolar movimentos. */
  alpha: number;
  reducedMotion: boolean;
}

const COLORS = {
  background: '#11161e',
  light: '#eef2f7',
  dark: '#c9d4e3',
  grid: 'rgba(31, 41, 59, 0.25)',
  queen: '#1f6feb',
  queenStroke: '#0d3c8c',
  active: '#e3a008',
  conflict: '#e5484d',
  candidate: '#8957e5',
  solution: '#2ea043',
};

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
    const eased = view.reducedMotion ? 1 : 1 - Math.pow(1 - Math.min(1, Math.max(0, alpha)), 3);
    const kind = step?.kind;
    const solved = kind === 'solution';

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);

    this.drawTiles(ox, oy, size, cell, n);
    if (view.candidates && n <= 16) this.drawCandidates(view.candidates, board, ox, oy, cell, n);
    if (step && step.row >= 0 && (kind === 'place' || kind === 'conflict' || kind === 'move')) {
      this.drawRays(ox, oy, size, cell, n, step.row, step.col, kind === 'conflict');
    }
    if (kind === 'conflict' && step && step.row >= 0) {
      this.highlightConflictCell(ox, oy, cell, step.row, step.col);
    }

    const badRows = solved ? null : conflictRows(board);
    const animatedRow = (kind === 'place' || kind === 'move' || kind === 'remove' || kind === 'conflict') ? step?.row ?? -1 : -1;

    for (let row = 0; row < n; row++) {
      const col = board[row];
      if (col < 0 || row === animatedRow) continue;
      const cx = ox + (col + 0.5) * cell;
      const cy = oy + (row + 0.5) * cell;
      const color = solved ? COLORS.solution : badRows?.[row] ? COLORS.conflict : COLORS.queen;
      this.drawQueen(cx, cy, cell, color, 1, 1);
    }

    if (step && animatedRow >= 0) {
      this.drawAnimatedPiece(step, step.kind, eased, ox, oy, cell, solved);
    }

    if (solved) {
      ctx.strokeStyle = COLORS.solution;
      ctx.lineWidth = 3;
      ctx.strokeRect(ox + 1.5, oy + 1.5, size - 3, size - 3);
    }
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
    ctx.fillStyle = COLORS.candidate;
    const radius = Math.max(2, cell * 0.11);
    for (let row = 0; row < n; row++) {
      if (board[row] >= 0) continue;
      for (const col of setColumns(domains[row] ?? 0n)) {
        ctx.beginPath();
        ctx.arc(ox + (col + 0.5) * cell, oy + (row + 0.5) * cell, radius, 0, Math.PI * 2);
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
  ): void {
    if (col < 0) return;
    const { ctx } = this;
    const centerX = ox + (col + 0.5) * cell;
    const centerY = oy + (row + 0.5) * cell;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, size, size);
    ctx.clip();
    ctx.strokeStyle = isConflict ? 'rgba(229, 72, 77, 0.55)' : 'rgba(31, 111, 235, 0.38)';
    ctx.lineWidth = Math.max(1, cell * 0.06);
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

  private highlightConflictCell(ox: number, oy: number, cell: number, row: number, col: number): void {
    if (col < 0) return;
    const { ctx } = this;
    ctx.fillStyle = 'rgba(229, 72, 77, 0.32)';
    ctx.fillRect(ox + col * cell, oy + row * cell, cell, cell);
    if (cell >= 14) {
      ctx.strokeStyle = COLORS.conflict;
      ctx.lineWidth = Math.max(2, cell * 0.08);
      const pad = cell * 0.26;
      const x = ox + col * cell;
      const y = oy + row * cell;
      ctx.beginPath();
      ctx.moveTo(x + pad, y + pad);
      ctx.lineTo(x + cell - pad, y + cell - pad);
      ctx.moveTo(x + cell - pad, y + pad);
      ctx.lineTo(x + pad, y + cell - pad);
      ctx.stroke();
    }
  }

  private drawAnimatedPiece(
    step: Step,
    kind: Step['kind'],
    eased: number,
    ox: number,
    oy: number,
    cell: number,
    solved: boolean,
  ): void {
    const row = step.row;
    if (kind === 'remove') {
      this.drawQueen(
        ox + (step.col + 0.5) * cell,
        oy + (row + 0.5) * cell,
        cell,
        COLORS.conflict,
        1 - 0.4 * eased,
        1 - eased,
      );
      return;
    }
    if (kind === 'conflict') {
      if (step.col >= 0) {
        this.drawQueen(
          ox + (step.col + 0.5) * cell,
          oy + (row + 0.5) * cell,
          cell,
          COLORS.conflict,
          0.85,
          0.75,
        );
      }
      return;
    }
    const fromCol = kind === 'move' ? step.prevCol : step.col;
    const col = fromCol + (step.col - fromCol) * eased;
    const color = solved ? COLORS.solution : kind === 'place' || kind === 'move' ? COLORS.active : COLORS.queen;
    const scale = kind === 'place' ? 0.55 + 0.45 * eased : 1;
    const opacity = kind === 'place' ? 0.35 + 0.65 * eased : 1;
    this.drawQueen(ox + (col + 0.5) * cell, oy + (row + 0.5) * cell, cell, color, scale, opacity);
  }

  private drawQueen(
    cx: number,
    cy: number,
    cell: number,
    color: string,
    scale: number,
    opacity: number,
  ): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity));

    if (cell < 16) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.4, cell * 0.34 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const s = cell * 0.82 * scale;
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = COLORS.queenStroke;
    ctx.lineWidth = Math.max(0.8, s * 0.035);
    ctx.beginPath();
    ctx.moveTo(-0.34 * s, 0.24 * s);
    ctx.lineTo(0.34 * s, 0.24 * s);
    ctx.lineTo(0.40 * s, -0.18 * s);
    ctx.lineTo(0.20 * s, -0.02 * s);
    ctx.lineTo(0, -0.30 * s);
    ctx.lineTo(-0.20 * s, -0.02 * s);
    ctx.lineTo(-0.40 * s, -0.18 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillRect(-0.36 * s, 0.26 * s, 0.72 * s, 0.09 * s);
    for (const [bx, by] of [[-0.40, -0.22], [0, -0.34], [0.40, -0.22]]) {
      ctx.beginPath();
      ctx.arc(bx * s, by * s, 0.055 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
