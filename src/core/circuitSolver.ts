/**
 * CircuitSolver — Bộ giải mạch xung năng lượng trên lưới 5×5 cho Game 3 (Balo Nối Mạch Thủ Thành).
 * Tách hoàn toàn khỏi UI để kiểm thử xác định bằng node:test.
 */

import { ElementKind, ItemLevel } from './combatEngine';

export type CardinalDir = 0 | 1 | 2 | 3; // 0: Lên, 1: Phải, 2: Xuống, 3: Trái

export const DIR_DELTAS: Record<CardinalDir, { dc: number; dr: number }> = {
  0: { dc: 0, dr: -1 },
  1: { dc: 1, dr: 0 },
  2: { dc: 0, dr: 1 },
  3: { dc: -1, dr: 0 },
};

export type CircuitTileKind =
  | 'core'
  | 'conduit'
  | 'prism'
  | 'lightning_gem'
  | 'fire_gem'
  | 'cannon'
  | 'bow'
  | 'hammer';

export interface CircuitTile {
  id: string;
  kind: CircuitTileKind;
  level: ItemLevel;
  dir: CardinalDir; // Hướng xuất xung chính
}

export interface CircuitPulseResult {
  /** Các bước di chuyển của xung để vẽ hoạt ảnh tia điện */
  edges: Array<{
    fromCol: number;
    fromRow: number;
    toCol: number;
    toRow: number;
    element: ElementKind;
    step: number;
  }>;
  /** Danh sách vũ khí được kích hoạt kèm thông số buff đã tích lũy dọc đường đi */
  weaponTriggers: Array<{
    col: number;
    row: number;
    weaponKind: 'cannon' | 'bow' | 'hammer';
    level: ItemLevel;
    element: ElementKind;
    damageMultiplier: number;
    chainBonus: number;
    step: number;
  }>;
}

export function rotateDirClockwise(dir: CardinalDir): CardinalDir {
  return ((dir + 1) % 4) as CardinalDir;
}

export function isWeaponTile(kind: CircuitTileKind): kind is 'cannon' | 'bow' | 'hammer' {
  return kind === 'cannon' || kind === 'bow' || kind === 'hammer';
}

/**
 * Mô phỏng 1 đợt phát xung năng lượng từ Lõi (Core) đi qua toàn bộ mạch balo.
 * Có giới hạn hop (maxHops = 14) và chống lặp vô hạn theo (ô + hướng) để luôn an toàn trên WebGL.
 */
export function solveCircuitPulse(
  grid: Array<Array<CircuitTile | null>>,
  maxHops = 14
): CircuitPulseResult {
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;

  interface QueueNode {
    col: number;
    row: number;
    incomingDir: CardinalDir;
    element: ElementKind;
    mult: number;
    chainBonus: number;
    step: number;
  }

  const queue: QueueNode[] = [];
  const edges: CircuitPulseResult['edges'] = [];
  const weaponTriggers: CircuitPulseResult['weaponTriggers'] = [];
  const visitedState = new Set<string>();

  // Tìm tất cả Lõi (Core) trên bảng và phát xung ra 4 hướng kề
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = grid[r][c];
      if (tile?.kind === 'core') {
        const dirs: CardinalDir[] = [0, 1, 2, 3];
        for (const d of dirs) {
          const nc = c + DIR_DELTAS[d].dc;
          const nr = r + DIR_DELTAS[d].dr;
          if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && grid[nr][nc]) {
            edges.push({ fromCol: c, fromRow: r, toCol: nc, toRow: nr, element: 'arcane', step: 0 });
            queue.push({
              col: nc,
              row: nr,
              incomingDir: d,
              element: 'arcane',
              mult: 1.0,
              chainBonus: 0,
              step: 1,
            });
          }
        }
      }
    }
  }

  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node.step > maxHops) continue;

    const tile = grid[node.row]?.[node.col];
    if (!tile || tile.kind === 'core') continue;

    const stateKey = `${node.col},${node.row},${node.incomingDir},${node.element}`;
    if (visitedState.has(stateKey)) continue;
    visitedState.add(stateKey);

    let nextElement: ElementKind = node.element;
    let nextMult = node.mult;
    let nextChain = node.chainBonus;
    let outDirs: CardinalDir[] = [];

    if (tile.kind === 'conduit') {
      // Bánh răng / Dây dẫn: truyền theo hướng đặt + buff nhẹ theo cấp sao
      nextMult *= 1 + 0.15 * tile.level;
      outDirs = [tile.dir];
    } else if (tile.kind === 'prism') {
      // Lăng kính: tách 1 tia thành 2 tia vuông góc (trái + phải so với hướng chính của Lăng Kính)
      nextMult *= 1 + 0.1 * (tile.level - 1);
      const d1 = tile.dir;
      const d2 = rotateDirClockwise(tile.dir);
      outDirs = tile.level >= 3 ? [d1, d2, rotateDirClockwise(d2)] : [d1, d2];
    } else if (tile.kind === 'lightning_gem') {
      // Ngọc Sét: truyền tiếp theo hướng đặt, đổi sang Lôi và cộng số mục tiêu giật lan
      nextElement = 'lightning';
      nextMult *= 1.18 + (tile.level - 1) * 0.2;
      nextChain += tile.level;
      outDirs = [tile.dir];
    } else if (tile.kind === 'fire_gem') {
      // Ngọc Lửa: truyền tiếp theo hướng đặt, đổi sang Hỏa và nhân mạnh sát thương Crit
      nextElement = 'fire';
      nextMult *= 1.35 + (tile.level - 1) * 0.35;
      outDirs = [tile.dir];
    } else if (isWeaponTile(tile.kind)) {
      // Vũ khí nhận xung -> khai hỏa lên chiến trường!
      weaponTriggers.push({
        col: node.col,
        row: node.row,
        weaponKind: tile.kind,
        level: tile.level,
        element: nextElement,
        damageMultiplier: Number(nextMult.toFixed(2)),
        chainBonus: nextChain,
        step: node.step,
      });
      // Vũ khí Lv3 còn truyền dư chấn sang ô phía trước hướng của nó
      if (tile.level === 3) {
        outDirs = [tile.dir];
        nextMult *= 0.65;
      }
    }

    for (const outDir of outDirs) {
      const nc = node.col + DIR_DELTAS[outDir].dc;
      const nr = node.row + DIR_DELTAS[outDir].dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && grid[nr][nc]) {
        edges.push({
          fromCol: node.col,
          fromRow: node.row,
          toCol: nc,
          toRow: nr,
          element: nextElement,
          step: node.step,
        });
        queue.push({
          col: nc,
          row: nr,
          incomingDir: outDir,
          element: nextElement,
          mult: nextMult,
          chainBonus: nextChain,
          step: node.step + 1,
        });
      }
    }
  }

  return { edges, weaponTriggers };
}
