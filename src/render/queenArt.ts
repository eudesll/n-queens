/**
 * Geometria da rainha Staunton adaptada de "Chess qlt45.svg", de Cburnett
 * (CC BY-SA 3.0, via Wikimedia Commons). As formas são desenhadas como Path2D
 * para permitir recolorir a peça por estado sem carregar arquivos externos.
 */

const VIEWBOX = 45;
const CROWN = new Path2D(
  'M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z',
);
const BASE = new Path2D(
  'M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 11,36 11,36 C 9.5,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z',
);
const RIM_UPPER = new Path2D('M 11.5,30 C 15,29 30,29 33.5,30');
const RIM_LOWER = new Path2D('M 12,33.5 C 18,32.5 27,32.5 33,33.5');
const BALLS: ReadonlyArray<readonly [number, number]> = [
  [6, 12],
  [14, 9],
  [22.5, 8],
  [31, 9],
  [39, 12],
];

export interface QueenStyle {
  fill: string;
  stroke: string;
  /** 0..1 */
  opacity: number;
  /** Escala relativa ao tamanho da casa; nunca 0. */
  scale: number;
}

export function drawStauntonQueen(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  style: QueenStyle,
  grounded = true,
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, style.opacity));

  if (grounded && size >= 24) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.38, size * 0.3, size * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const s = (size * style.scale) / VIEWBOX;
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.translate(-VIEWBOX / 2, -VIEWBOX / 2);
  ctx.fillStyle = style.fill;
  ctx.strokeStyle = style.stroke;
  ctx.lineWidth = 1.45;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fill(CROWN);
  ctx.stroke(CROWN);
  ctx.fill(BASE);
  ctx.stroke(BASE);

  for (const [x, y] of BALLS) {
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.stroke(RIM_UPPER);
  ctx.stroke(RIM_LOWER);
  ctx.restore();
}
