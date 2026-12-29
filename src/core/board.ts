/**
 * Canonical representation: `queens[row] = column` (or -1 if the row is empty).
 * BigInt masks allow diagonal indices up to 2*N-1 without overflowing 32 bits.
 */

export function emptyBoard(n: number): Int16Array {
  return new Int16Array(n).fill(-1);
}

export function copyBoard(queens: Int16Array): Int16Array {
  return new Int16Array(queens);
}

export function allColumns(n: number): bigint {
  return (1n << BigInt(n)) - 1n;
}

export function columnBit(col: number): bigint {
  return 1n << BigInt(col);
}

export function diagDownBit(row: number, col: number): bigint {
  return 1n << BigInt(row + col);
}

export function diagUpBit(row: number, col: number, n: number): bigint {
  return 1n << BigInt(row - col + n - 1);
}

export function popcount(mask: bigint): number {
  let count = 0;
  let rest = mask;
  while (rest !== 0n) {
    rest &= rest - 1n;
    count++;
  }
  return count;
}

/** Iterates over the columns present in the mask, from lowest to highest. */
export function* setColumns(mask: bigint): Generator<number> {
  let rest = mask;
  while (rest !== 0n) {
    const bit = rest & -rest;
    let col = 0;
    let tmp = bit >> 1n;
    while (tmp !== 0n) {
      col++;
      tmp >>= 1n;
    }
    yield col;
    rest ^= bit;
  }
}

/** Checks whether (row, col) is attacked by any already placed queen. */
export function isSafePlacement(queens: Int16Array, row: number, col: number): boolean {
  for (let r = 0; r < row; r++) {
    const c = queens[r];
    if (c === col || Math.abs(c - col) === row - r) return false;
  }
  return true;
}

export function isSolution(queens: Int16Array): boolean {
  const n = queens.length;
  for (let row = 0; row < n; row++) {
    const col = queens[row];
    if (col < 0 || col >= n || !isSafePlacement(queens, row, col)) return false;
  }
  return true;
}

/** Number of pairs of queens that attack each other. */
export function countConflicts(queens: Int16Array): number {
  const cols = new Map<number, number>();
  const d1 = new Map<number, number>();
  const d2 = new Map<number, number>();
  for (let row = 0; row < queens.length; row++) {
    const col = queens[row];
    if (col < 0) continue;
    cols.set(col, (cols.get(col) ?? 0) + 1);
    d1.set(row - col, (d1.get(row - col) ?? 0) + 1);
    d2.set(row + col, (d2.get(row + col) ?? 0) + 1);
  }
  let total = 0;
  for (const counts of [cols.values(), d1.values(), d2.values()]) {
    for (const k of counts) total += (k * (k - 1)) / 2;
  }
  return total;
}

/** Flags with 1 each row whose queen conflicts with another. */
export function conflictRows(queens: Int16Array): Uint8Array {
  const n = queens.length;
  const flags = new Uint8Array(n);
  const cols = new Map<number, number[]>();
  const d1 = new Map<number, number[]>();
  const d2 = new Map<number, number[]>();
  for (let row = 0; row < n; row++) {
    const col = queens[row];
    if (col < 0) continue;
    pushGroup(cols, col, row);
    pushGroup(d1, row - col, row);
    pushGroup(d2, row + col, row);
  }
  for (const group of [...cols.values(), ...d1.values(), ...d2.values()]) {
    if (group.length > 1) for (const row of group) flags[row] = 1;
  }
  return flags;
}

function pushGroup(map: Map<number, number[]>, key: number, row: number): void {
  const group = map.get(key);
  if (group) group.push(row);
  else map.set(key, [row]);
}
