/**
 * PixelSprites — Bộ đồ họa Pixel Art 16-bit hoàn chỉnh cho Pinball Đánh Boss:
 * - 3 ảnh nền Pixel Art độ phân giải cao (Arena Lò Rèn, Key Art Sảnh, Tường Hầm Boss)
 * - 10 Boss Pixel 20x16 (mỗi Boss có 2 frame hoạt ảnh Idle + bảng màu riêng)
 * - 12 loại Chốt & Chướng ngại 11x11 (Chốt Sắt, Sét, Hỏa, Giáp, Nhân Bi, Vàng, Hồi Máu, Đá, Dung Nham, Băng, Tơ Nhện, Tinh Thể Khiên)
 * - 5 loại Bi Pixel 9x9 + Pháo bắn xoay + Đuốc lửa 2 frame
 * Cache sẵn ra offscreen canvas để đạt 60 FPS siêu mượt chuẩn YouTube Playables.
 */

export type PixelMatrix = readonly string[];

export const PIXEL_ASSET_URLS = {
  arenaForge: '/src/assets/images/pixel_arena_forge_1797244498575.jpg',
  arenaStorm: '/src/assets/images/pixel_arena_storm_1797265174043.jpg',
  arenaMagma: '/src/assets/images/pixel_arena_magma_1797265173991.jpg',
  titleArt: '/src/assets/images/pixel_title_art_1797244500220.jpg',
  bossVault: '/src/assets/images/pixel_boss_vault_1797244502499.jpg',
  dungeonMap: '/src/assets/images/pixel_dungeon_map_1797266298974.jpg',
} as const;

const matrixIds = new WeakMap<PixelMatrix, number>();
let nextMatrixId = 1;
const spriteCache = new Map<string, HTMLCanvasElement>();

function getMatrixId(matrix: PixelMatrix): number {
  let id = matrixIds.get(matrix);
  if (!id) {
    id = nextMatrixId++;
    matrixIds.set(matrix, id);
  }
  return id;
}

/** Vẽ ma trận pixel sắc nét căn giữa tại (cx, cy) có cache offscreen */
export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  matrix: PixelMatrix,
  palette: Record<string, string>,
  cx: number,
  cy: number,
  scale = 3,
  overrideColor?: string
): void {
  const rows = matrix.length;
  const cols = rows > 0 ? matrix[0].length : 0;
  const w = Math.ceil(cols * scale);
  const h = Math.ceil(rows * scale);
  const startX = Math.round(cx - w / 2);
  const startY = Math.round(cy - h / 2);

  if (typeof document !== 'undefined') {
    const cacheKey = `${getMatrixId(matrix)}|${scale}|${overrideColor ?? Object.values(palette).join(',')}`;
    let off = spriteCache.get(cacheKey);
    if (!off) {
      off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const octx = off.getContext('2d');
      if (octx) {
        octx.imageSmoothingEnabled = false;
        for (let r = 0; r < rows; r++) {
          const line = matrix[r];
          for (let c = 0; c < cols; c++) {
            const ch = line[c];
            if (ch === '.' || ch === ' ') continue;
            const color = overrideColor ?? palette[ch];
            if (!color) continue;
            octx.fillStyle = color;
            octx.fillRect(Math.floor(c * scale), Math.floor(r * scale), Math.ceil(scale), Math.ceil(scale));
          }
        }
      }
      spriteCache.set(cacheKey, off);
    }
    ctx.drawImage(off, startX, startY);
    return;
  }

  for (let r = 0; r < rows; r++) {
    const line = matrix[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === '.' || ch === ' ') continue;
      const color = overrideColor ?? palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(startX + c * scale, startY + r * scale, scale, scale);
    }
  }
}

/** Vẽ tia sét kiểu bậc thang pixel (staircase pixel bolt) */
export function drawPixelLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  px = 3
): void {
  const steps = 6;
  ctx.fillStyle = color;
  let prevX = Math.round(x1 / px) * px;
  let prevY = Math.round(y1 / px) * px;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const jitter = i === steps ? 0 : (i % 2 === 0 ? 1 : -1) * px * 3;
    const tx = Math.round((x1 + (x2 - x1) * t + jitter) / px) * px;
    const ty = Math.round((y1 + (y2 - y1) * t) / px) * px;

    const minX = Math.min(prevX, tx);
    const maxX = Math.max(prevX, tx);
    for (let x = minX; x <= maxX; x += px) {
      ctx.fillRect(x, prevY, px, px);
    }
    const minY = Math.min(prevY, ty);
    const maxY = Math.max(prevY, ty);
    for (let y = minY; y <= maxY; y += px) {
      ctx.fillRect(tx, y, px, px);
    }
    prevX = tx;
    prevY = ty;
  }
}

/** Vẽ hạt vuông pixel (snap theo lưới px) */
export function drawPixelSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  const s = Math.max(2, Math.round(size));
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
}

/** Vẽ pháo bắn bi Pixel Art xoay theo góc ngắm */
export function drawPixelCannon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  aimAngle: number,
  accentColor: string,
  recoil = 0
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Bệ pháo cố định gắn trần lò rèn
  ctx.fillStyle = '#090C12';
  ctx.fillRect(-18, -12, 36, 16);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-16, -10, 32, 12);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(-14, -10, 28, 3);
  // Đinh tán đồng hai bên
  ctx.fillStyle = '#F5B700';
  ctx.fillRect(-13, -5, 3, 3);
  ctx.fillRect(10, -5, 3, 3);

  // Nòng pháo xoay theo hướng ngắm
  ctx.rotate(aimAngle - Math.PI / 2);
  const kick = Math.round(recoil * 6);
  ctx.fillStyle = '#090C12';
  ctx.fillRect(-10, -4 - kick, 20, 26);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-8, -2 - kick, 16, 22);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(-6, -2 - kick, 4, 20);
  // Vòng sáng nguyên tố quanh nòng pháo
  ctx.fillStyle = accentColor;
  ctx.fillRect(-8, 12 - kick, 16, 4);
  // Miệng pháo loe
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-10, 18 - kick, 20, 4);
  ctx.fillStyle = '#F5B700';
  ctx.fillRect(-10, 17 - kick, 20, 2);

  ctx.restore();
}

// === ĐUỐC LỬA 2 FRAME (6x10) ===
export const TORCH_FRAMES: [PixelMatrix, PixelMatrix] = [
  [
    '..H...',
    '.HGH..',
    '.GBG..',
    'oGBGo.',
    '.oBo..',
    '..oo..',
    '.oDDo.',
    '..DD..',
    '..DD..',
    '..oo..',
  ],
  [
    '...H..',
    '..HGH.',
    '.HGB..',
    'oGBGo.',
    '.oBo..',
    '..oo..',
    '.oDDo.',
    '..DD..',
    '..DD..',
    '..oo..',
  ],
];

export const TORCH_PALETTE = {
  o: '#090C12',
  H: '#FEF08A',
  G: '#F59E0B',
  B: '#EA580C',
  D: '#78350F',
} as const;

// =========================================================================
// BỘ 10 BOSS PIXEL ART 20x16 (MỖI BOSS CÓ 2 FRAME HOẠT ẢNH + BẢNG MÀU RIÊNG)
// =========================================================================

export type BossSpriteId =
  | 'slime'
  | 'bat'
  | 'golem'
  | 'storm'
  | 'spider'
  | 'knight'
  | 'dragon'
  | 'frost_lich'
  | 'mech'
  | 'forge_god';

export interface BossSpriteBundle {
  frames: [PixelMatrix, PixelMatrix];
  palette: Record<string, string>;
}

const SLIME_F0: PixelMatrix = [
  '......oooooooo......',
  '....ooHHHHHHHHoo....',
  '...oHHBBBBBBBBHHo...',
  '..oHBBGGBBBBGGBBHo..',
  '.oHBBBBBBBBBBBBBBHo.',
  '.oBBBooBBBBBBooBBBo.',
  'oBBBoEEoBBBBoEEoBBBo',
  'oBBBoEEoBBBBoEEoBBBo',
  'oBBBBooBBBBBBooBBBBo',
  'oBBBBBBbMMMMbBBBBBBo',
  'oBBBBBBbMMMMbBBBBBBo',
  'oBBDDDDDDDDDDDDDDBBo',
  '.oBDDDDGDDDDGDDDDBo.',
  '.ooDDDDDDDDDDDDDDoo.',
  '...oooooooooooooo...',
  '....................',
];

const SLIME_F1: PixelMatrix = [
  '....................',
  '.....oooooooooo.....',
  '...ooHHHHHHHHHHoo...',
  '..oHHBBBBBBBBBBHHo..',
  '.oHBBGGBBBBBBGGBBHo.',
  '.oBBBBBBBBBBBBBBBBo.',
  'oBBBoEEoBBBBoEEoBBBo',
  'oBBBoEEoBBBBoEEoBBBo',
  'oBBBBooBBBBBBooBBBBo',
  'oBBBBBbMMMMMMbBBBBBo',
  'oBBDDDDDDDDDDDDDDBBo',
  'oBDDDDDGDDDDGDDDDDBo',
  'ooDDDDDDDDDDDDDDDDoo',
  '.oooooooooooooooooo.',
  '....................',
  '....................',
];

const BAT_F0: PixelMatrix = [
  'oo................oo',
  'oDoo....oooo....ooDo',
  'oBDoo..oBBBBoo.ooDBo',
  'oBBDoooBHHHHBoooDBBo',
  'oBBBDDDBBBBBBBDDDBBo',
  '.oBBBDBBoEEoBBDBBBo.',
  '..oBBDBBoEEoBBDBBo..',
  '...ooBBBMMMMBBBoo...',
  '....oBBBoWWoBBBo....',
  '.....oBBDDDDDBo.....',
  '......oDDDDDDo......',
  '......oDooooDo......',
  '.......oo..oo.......',
  '....................',
  '....................',
  '....................',
];

const BAT_F1: PixelMatrix = [
  '....................',
  '.......oooooo.......',
  '......oBBBBBBoo.....',
  '....ooBHHHHHHBoo....',
  '...oBBBBBBBBBBBBo...',
  '..oBBDBBoEEoBBDBBo..',
  '.oBBBDBBoEEoBBDBBBo.',
  'oBBDDBBBMMMMBBBDDBBo',
  'oBDooBBBoWWoBBBooDBo',
  'oDoo.ooBDDDDBoo..oDo',
  'oo.....oDDDDo.....oo',
  '......oDooooDo......',
  '.......oo..oo.......',
  '....................',
  '....................',
  '....................',
];

const GOLEM_F0: PixelMatrix = [
  '.....oooooooooo.....',
  '....oHHHHHHHHHHo....',
  '...oHBBBBBBBBBBHo...',
  '.ooDBBBoEEEEoBBBDo..',
  'oHHDBBBoEEEEoBBBDHHo',
  'oBBDBBBBBBBBBBBBDBBo',
  'oBBDDDBBGGGGBBDDDBBo',
  'oBBDDDBGGHHGGBDDDBBo',
  'oBBDDDBBGGGGBBDDDBBo',
  'oDDooDDBBBBBBDDoDDDo',
  '.oo..oDDDDDDDDDo.oo.',
  '.....oDDDDDDDDDo....',
  '.....oDDDooDDDDo....',
  '....oDDDDo.oDDDDo...',
  '....oooooo.oooooo...',
  '....................',
];

const GOLEM_F1: PixelMatrix = [
  '....................',
  '.....oooooooooo.....',
  '....oHHHHHHHHHHo....',
  '..ooHBBBBBBBBBBHoo..',
  'oHHDBBBoEEEEoBBBDHHo',
  'oBBDBBBoEEEEoBBBDBBo',
  'oBBDBBBBBBBBBBBBDBBo',
  'oBBDDDBBGGGGBBDDDBBo',
  'oBBDDDBGGHHGGBDDDBBo',
  'oDDooDDBGGGGBDDoDDDo',
  '.oo..oDDDDDDDDDo.oo.',
  '.....oDDDDDDDDDo....',
  '....oDDDDooDDDDo....',
  '....oDDDDo.oDDDDo...',
  '....oooooo.oooooo...',
  '....................',
];

const STORM_F0: PixelMatrix = [
  '........oooo........',
  '.......oGGGGo.......',
  '......oGBBBBGo......',
  '.....oBBBBBBBBo.....',
  '...ooGGGGGGGGGGoo...',
  '..oGGGGDDDDDDGGGGo..',
  '....oDDooDDooDDo....',
  '.oGo.oDoEDDEoDo.oGo.',
  'oGHGooDBBBBBBDooGHGo',
  '.oGo.oBBGGGGBBo.oGo.',
  '....oBBBGGGGBBBo....',
  '....oBBDDGGDDBBo....',
  '...oBDDDDGGDDDDBo...',
  '...oDDDDo..oDDDDo...',
  '....oooo....oooo....',
  '....................',
];

const STORM_F1: PixelMatrix = [
  '.......oooooo.......',
  '......oGGGGGGoo.....',
  '.....oGBBBBBBGoo....',
  '....oBBBBBBBBBBoo...',
  '..ooGGGGGGGGGGGGoo..',
  '..oGGGDDDDDDDDGGGo..',
  '.oGo.oDDooDDooDo.oGo',
  'oGHGooDoEDDEoDooGHGo',
  '.oGo.oDBBBBBBDoo.oGo',
  '....oBBBGGGGBBBo....',
  '....oBBGGGGGGGBo....',
  '...oBBBDDGGDDBBBo...',
  '...oDDDDDGGDDDDDo...',
  '....oooGo..oGooo....',
  '.......oo..oo.......',
  '....................',
];

const SPIDER_F0: PixelMatrix = [
  '..oo............oo..',
  '.oDDo..oooooo..oDDo.',
  'oDDo.ooHHHHHHoo.oDDo',
  'oDo.oHBBBBBBBBHo.oDo',
  '.oo.oBBGGBBGGBBo.oo.',
  'oDoo.oBBEBBBEBo.ooDo',
  'oDo.oBBEEBBEEBBo.oDo',
  '.oo.oBBBMMMMBBBo.oo.',
  'oDo.oBBDDDDDDBBo.oDo',
  'oDDo.ooDDDDDDoo.oDDo',
  '.oDDo..oDGGDo..oDDo.',
  '..oDo...oooo...oDo..',
  '..oo............oo..',
  '....................',
  '....................',
  '....................',
];

const SPIDER_F1: PixelMatrix = [
  '....................',
  '.oo....oooooo....oo.',
  'oDDo.ooHHHHHHoo.oDDo',
  '.oDo.oHBBBBBBBBHo.oDo',
  'oDoo.oBBGGBBGGBBo.ooD',
  'oDo..oBBEBBBEBo..oDo',
  '.oo.oBBEEBBEEBBo.oo.',
  'oDo.oBBBMMMMBBBo.oDo',
  'oDDo.oBBDDDDDDBo.oDD',
  '.oDDo.ooDDDDoo.oDDo.',
  '..oDo..oDGGDo..oDo..',
  '...oo...oooo...oo...',
  '....................',
  '....................',
  '....................',
  '....................',
];

const KNIGHT_F0: PixelMatrix = [
  '...oo..oooooo..oo...',
  '..oHHooBBBBBBooHHo..',
  '...ooBBBBBBBBBBoo...',
  '....oBHHHHHHHHBo....',
  '....oBBoEEEEoBBo....',
  '..oooBBoDDDDooBooo..',
  '.oGGGoBBBBBBBBBBGGo.',
  '.oGHGoBBGGGGGBBBHGo.',
  '.oGGGoBBBBBBBBBBGGo.',
  '.oGDGoBBDDDDDBBBGGo.',
  '.oDDGoBDDDDDDDBoDDo.',
  '..ooo.oDDDooDDo.oo..',
  '......oDDDoDDDo.....',
  '.....oDDDD.DDDDo....',
  '.....ooooo.ooooo....',
  '....................',
];

const KNIGHT_F1: PixelMatrix = [
  '....................',
  '...oo..oooooo..oo...',
  '..oHHooBBBBBBooHHo..',
  '...ooBBBBBBBBBBoo...',
  '....oBHHHHHHHHBo....',
  '..oooBBoEEEEoBBooo..',
  '.oGGGoBBoDDooBBBGGo.',
  '.oGHGoBBGGGGGBBBHGo.',
  '.oGGGoBBBBBBBBBBGGo.',
  '.oGDGoBBDDDDDBBBGGo.',
  '.oDDGoBDDDDDDDBoDDo.',
  '..ooo.oDDDooDDo.oo..',
  '.....oDDDDoDDDDo....',
  '.....ooooo.ooooo....',
  '....................',
  '....................',
];

const DRAGON_F0: PixelMatrix = [
  'oo...oo......oo...oo',
  'oDoooGGo....oGGoooDo',
  'oBBDooBBBBBBBBooDBBo',
  'oBBBDooBHHHHBooDBBBo',
  'oBBDDBBBoEEoBBBDBBBo',
  '.oBBDDBBBBBBBBDBBBo.',
  '..oBBDDBMMMMBBDBBo..',
  '...ooBBGHHHHGBBoo...',
  '....oBBGGHHGGBBo....',
  '....oBBDGGGGDBBo....',
  '.....oBDDDDDDBo.....',
  '.....oDDGooGDDo.....',
  '....oDDDo..oDDDo....',
  '....oooo....oooo....',
  '....................',
  '....................',
];

const DRAGON_F1: PixelMatrix = [
  '.....oo......oo.....',
  '...ooGGo....oGGoo...',
  '.ooBBoBBBBBBBBoBBoo.',
  'oBBDooBBHHHHBBooDBBo',
  'oBBDBBBBoEEoBBBBDBBo',
  'oBBDDBBBBBBBBBBDBBBo',
  'oBDooBBMMMMMMBBooDBo',
  'oo..oBBGHHHHGBBo..oo',
  '....oBBGGHHGGBBo....',
  '....oBBDGGGGDBBo....',
  '.....oBDDDDDDBo.....',
  '....oDDDGooGDDDo....',
  '....oooo....oooo....',
  '....................',
  '....................',
  '....................',
];

const FROST_LICH_F0: PixelMatrix = [
  '....oo..oooo..oo....',
  '...oHHooHHHHooHHo...',
  '....oHGGGGGGGGHo....',
  '....oGHHHHHHHHGo....',
  '...oHHBoEEEEoBHHo...',
  '...oHHBBoEEoBBHHo...',
  '....oHHBMMMMBHHo....',
  '.oHo.ooHBBBBHoo.oHo.',
  'oHGHo.oBBGGBBo.oGHGo',
  '.oHo.oBBBHHBBBo.oHo.',
  '....oBBDDGGDDBBo....',
  '...oBDDDDGGDDDDBo...',
  '...oDDDDo..oDDDDo...',
  '....oooo....oooo....',
  '....................',
  '....................',
];

const FROST_LICH_F1: PixelMatrix = [
  '....................',
  '....oo..oooo..oo....',
  '...oHHooHHHHooHHo...',
  '....oHGGGGGGGGHo....',
  '...oHGHHHHHHHHGHo...',
  '...oHHBoEEEEoBHHo...',
  '.oHo.oHBMMMMBHo.oHo.',
  'oHGHo.oHBBBBHo.oGHGo',
  '.oHo.oBBBHHBBBo.oHo.',
  '....oBBGGGGGGGBo....',
  '...oBBBDDGGDDBBBo...',
  '...oDDDDDGGDDDDDo...',
  '....oooo....oooo....',
  '....................',
  '....................',
  '....................',
];

const MECH_F0: PixelMatrix = [
  '...oo..........oo...',
  '..oHHo.oooooo.oHHo..',
  '..oDDoBBBBBBBBoDDo..',
  '..oDDBHHHHHHHHBDDo..',
  '.oDDDBBGGGGGGGBDDDo.',
  'oBBDBBGoEEEEoGBBDBBo',
  'oBBDBBGoEEEEoGBBDBBo',
  'oBBDBBBGGGGGGGBBDBBo',
  'oDDDBBDDDDDDDDBBDDDo',
  '.ooDBBDGHHHHGDBBDoo.',
  '...oBBDGGGGGGDBBo...',
  '...oBBDDDDDDDDBBo...',
  '...oDDDDo..oDDDDo...',
  '..oDDDDDo..oDDDDDo..',
  '..ooooooo..ooooooo..',
  '....................',
];

const MECH_F1: PixelMatrix = [
  '..oHo..........oHo..',
  '..oHHo.oooooo.oHHo..',
  '..oDDoBBBBBBBBoDDo..',
  '.oDDDBHHHHHHHHBDDDo.',
  'oBBDBBBGGGGGGGBBDBBo',
  'oBBDBBGoEEEEoGBBDBBo',
  'oBBDBBGoEEEEoGBBDBBo',
  'oDDDBBBGGGGGGGBBDDDo',
  '.ooDBBDDDDDDDDBBDoo.',
  '...oBBDGHHHHGDBBo...',
  '...oBBDGGGGGGDBBo...',
  '...oBBDDDDDDDDBBo...',
  '..oDDDDDo..oDDDDDo..',
  '..ooooooo..ooooooo..',
  '....................',
  '....................',
];

const FORGE_GOD_F0: PixelMatrix = [
  '..oo..oo.oo.oo..oo..',
  '.oHHooGGooooGGooHHo.',
  '..oGGGGHHHHHHGGGGo..',
  '..oBBBBGGGGGGGBBBo..',
  '.oBBHBBBBBBBBBBHBBo.',
  'oBBBoEEoBBBBooEEoBBo',
  'oBBBBooBBBBBBooBBBBo',
  'oBBDDGGGGGGGGGGDDBBo',
  'oBBDGGHHHHHHHHGGDBBo',
  'oBBDGGHGGGGGGHGGDBBo',
  '.oBBDDGGGGGGGGDDBBo.',
  '.oBBBDDDDDDDDDDBBBo.',
  '..oBDDDDooooDDDDBo..',
  '..oDDDDDo..oDDDDDo..',
  '..ooooooo..ooooooo..',
  '....................',
];

const FORGE_GOD_F1: PixelMatrix = [
  '...oo.oo.oo.oo.oo...',
  '..oHHoGGHGGHGGooHHo.',
  '.oGGGGHHHHHHHHGGGGo.',
  '..oBBBBGGGGGGGBBBo..',
  'oBBBHBBBBBBBBBBHBBBo',
  'oBBBoEEoBBBBooEEoBBo',
  'oBBBBooBBBBBBooBBBBo',
  'oBBDDGGGGGGGGGGDDBBo',
  'oBBDGGHHHHHHHHGGDBBo',
  '.oBDGGHGGGGGGHGGDBo.',
  '.oBBDDGGGGGGGGDDBBo.',
  '..oBBDDDDDDDDDDBBo..',
  '..oDDDDDooooDDDDDo..',
  '..ooooooo..ooooooo..',
  '....................',
  '....................',
];

export const BOSS_SPRITE_ATLAS: Record<BossSpriteId, BossSpriteBundle> = {
  slime: {
    frames: [SLIME_F0, SLIME_F1],
    palette: { o: '#090C12', H: '#E2E8F0', B: '#64748B', b: '#475569', D: '#334155', G: '#94A3B8', E: '#FDE047', M: '#0F172A' },
  },
  bat: {
    frames: [BAT_F0, BAT_F1],
    palette: { o: '#090C12', H: '#A78BFA', B: '#5B21B6', D: '#2E1065', E: '#F43F5E', M: '#1E1B4B', W: '#F8FAFC' },
  },
  golem: {
    frames: [GOLEM_F0, GOLEM_F1],
    palette: { o: '#090C12', H: '#D6D3D1', B: '#78716C', D: '#44403C', G: '#F5B700', E: '#38BDF8' },
  },
  storm: {
    frames: [STORM_F0, STORM_F1],
    palette: { o: '#090C12', H: '#ECFEFF', B: '#1D4ED8', D: '#0F172A', G: '#22D3EE', E: '#FEF08A' },
  },
  spider: {
    frames: [SPIDER_F0, SPIDER_F1],
    palette: { o: '#090C12', H: '#C084FC', B: '#6B21A8', D: '#3B0764', G: '#22D3EE', E: '#F43F5E', M: '#1E1B4B' },
  },
  knight: {
    frames: [KNIGHT_F0, KNIGHT_F1],
    palette: { o: '#090C12', H: '#CBD5E1', B: '#475569', D: '#1E293B', G: '#F59E0B', E: '#EF4444' },
  },
  dragon: {
    frames: [DRAGON_F0, DRAGON_F1],
    palette: { o: '#090C12', H: '#FEF08A', B: '#DC2626', D: '#7F1D1D', G: '#F97316', E: '#FEF08A', M: '#450A0A' },
  },
  frost_lich: {
    frames: [FROST_LICH_F0, FROST_LICH_F1],
    palette: { o: '#090C12', H: '#E0F2FE', B: '#0284C7', D: '#0C4A6E', G: '#38BDF8', E: '#FDE047', M: '#082F49' },
  },
  mech: {
    frames: [MECH_F0, MECH_F1],
    palette: { o: '#090C12', H: '#FEF3C7', B: '#B45309', D: '#451A03', G: '#F59E0B', E: '#EF4444' },
  },
  forge_god: {
    frames: [FORGE_GOD_F0, FORGE_GOD_F1],
    palette: { o: '#090C12', H: '#FEF9C3', B: '#B91C1C', D: '#450A0A', G: '#F5B700', E: '#22D3EE' },
  },
};

// =========================================================================
// BỘ 12 CHỐT & CHƯỚNG NGẠI PIXEL 11x11 SẮC NÉT
// =========================================================================

export const PEG_SPRITE_BASIC: PixelMatrix = [
  '...ooooo...',
  '.ooHHHHHoo.',
  '.oHBBBBbHo.',
  'oHBBHHHBBHo',
  'oHBBHBBbBBo',
  'oBBBBBBbBBo',
  'oBBDDDDDBBo',
  'oBDDDDDDDBo',
  '.oBDDDDDBo.',
  '.ooDDDDDoo.',
  '...ooooo...',
];

export const PEG_SPRITE_LIGHTNING: PixelMatrix = [
  '...ooooo...',
  '.ooDDDDDoo.',
  '.oDDGGGgDo.',
  'oDDGHHGGBDo',
  'oDGGHHGGGBo',
  'oDGGGGGGGDo',
  'oDDGGHHGDDo',
  'oDDDGHGGDDo',
  '.oDDGGBDDo.',
  '.ooDDDDDoo.',
  '...ooooo...',
];

export const PEG_SPRITE_FIRE: PixelMatrix = [
  '...ooooo...',
  '.ooDDGDDoo.',
  '.oDDGGGgDo.',
  'oDGBGGGBGDo',
  'oGBGHHHGBGo',
  'oGBHHHHHBGo',
  'oGBGHHHGBGo',
  'oDGBBBBBGDo',
  '.oDDGBGDDo.',
  '.ooDDDDDoo.',
  '...ooooo...',
];

export const PEG_SPRITE_SHIELD: PixelMatrix = [
  '..ooooooo..',
  '.oGGGGGGGo.',
  'oGHHGGGHHGo',
  'oGHHGHGHHGo',
  'oGGGGHGGGGo',
  'oGGGGHGGGGo',
  'oDGGGHGGGDo',
  '.oDGGHGGDo.',
  '..oDGGGDo..',
  '...oDGDo...',
  '....ooo....',
];

export const PEG_SPRITE_SPLIT: PixelMatrix = [
  '...ooooo...',
  '.ooDDDDDoo.',
  '.oDDBHHBDo.',
  'oDDBHHHHBBo',
  'oDGBBHHBBDo',
  'oGHHGBBGGDo',
  'oGHHHGGGDDo',
  'oGHHGGDDDDo',
  '.oDGGDDDDo.',
  '.ooDDDDDoo.',
  '...ooooo...',
];

export const PEG_SPRITE_GOLD: PixelMatrix = [
  '...ooooo...',
  '.ooGGGGGoo.',
  '.oGHHHHHGo.',
  'oGHGGHGGHGo',
  'oGHGGHGGHGo',
  'oGHGGHGGHGo',
  'oGHGGHGGHGo',
  'oGGBBBBBGGo',
  '.oGBBBBBGo.',
  '.ooDDDDDoo.',
  '...ooooo...',
];

export const PEG_SPRITE_HEAL: PixelMatrix = [
  '...ooooo...',
  '.ooDDDDDoo.',
  '.oDGGDGGDo.',
  'oDGHGGGGGDo',
  'oDGGGGGGGDo',
  'oDGGGGGGGDo',
  'oDDGGGGGDD.',
  'oDDDGGGDDDo',
  '.oDDDGDDDo.',
  '.ooDDDDDoo.',
  '...ooooo...',
];

export const PEG_SPRITE_STONE: PixelMatrix = [
  'ooooooooooo',
  'oHHHHHHHHDo',
  'oHBBBBBBBDo',
  'oHBBDBBBBDo',
  'oHBBDDDBBDo',
  'oHBBBBDBBDo',
  'oHBBBBBBDDo',
  'oHDDDDDDDDo',
  'oDDDDDDDDDo',
  'oDDDDDDDDDo',
  'ooooooooooo',
];

export const PEG_SPRITE_MAGMA: PixelMatrix = [
  'ooooooooooo',
  'oDDDGGGDDDo',
  'oDGBBBBBGDo',
  'oGBGHHHGBGo',
  'oGBHHGHHBGo',
  'oGBHGHHHBGo',
  'oGBGHHHGBGo',
  'oDGBBBBBGDo',
  'oDDGGBGGDDo',
  'oDDDDDDDDDo',
  'ooooooooooo',
];

export const PEG_SPRITE_ICE: PixelMatrix = [
  'ooooooooooo',
  'oHHHHHHHHHo',
  'oHGGGGGHHBo',
  'oHGHHHGGBBo',
  'oHGHGGHGBBo',
  'oHGHHHGGBBo',
  'oHGGGGGGBBo',
  'oHBBBBBBBDo',
  'oBDDDDDDDDo',
  'oDDDDDDDDDo',
  'ooooooooooo',
];

export const PEG_SPRITE_WEB: PixelMatrix = [
  '..ooooooo..',
  '.oDBBBBBDoo',
  'oDBHBDBHBDo',
  'oBBHBBBHBB.',
  'oBBDHHHDDBo',
  'oBBHHHHHBBo',
  'oBBDHHHDDBo',
  'oBBHBBBHBB.',
  'oDBHBDBHBDo',
  '.oDDDDDDDo.',
  '..ooooooo..',
];

export const PEG_SPRITE_CRYSTAL: PixelMatrix = [
  '....ooo....',
  '...oHHHo...',
  '..oHGGGHo..',
  '.oHGGHGGHo.',
  'oHGGHHHGGHo',
  'oBGGHHHGGDo',
  '.oBGGHGGDo.',
  '..oBGGGDo..',
  '...oBBDo...',
  '....ooo....',
  '...........',
];

export const PEG_PALETTES = {
  basic: { o: '#090C12', H: '#E2E8F0', B: '#94A3B8', b: '#64748B', D: '#334155' },
  lightning: { o: '#090C12', D: '#0B1F33', B: '#0284C7', G: '#22D3EE', g: '#67E8F9', H: '#ECFEFF' },
  fire: { o: '#090C12', D: '#3B1106', B: '#DC2626', G: '#F97316', g: '#FB923C', H: '#FEF08A' },
  shield: { o: '#090C12', D: '#14532D', G: '#22C55E', H: '#BBF7D0' },
  split: { o: '#090C12', D: '#332208', G: '#F59E0B', B: '#FBBF24', H: '#FEF9C3' },
  gold_peg: { o: '#090C12', D: '#713F12', B: '#CA8A04', G: '#FACC15', H: '#FEF9C3' },
  heal_peg: { o: '#090C12', D: '#4C0519', G: '#F43F5E', H: '#FECDD3' },
  stone: { o: '#090C12', H: '#CBD5E1', B: '#64748B', D: '#334155' },
  magma: { o: '#090C12', D: '#450A0A', B: '#DC2626', G: '#F97316', H: '#FDE047' },
  ice: { o: '#090C12', H: '#F0F9FF', G: '#7DD3FC', B: '#0284C7', D: '#0C4A6E' },
  web: { o: '#090C12', H: '#F8FAFC', B: '#94A3B8', D: '#334155' },
  crystal: { o: '#090C12', H: '#FAF5FF', G: '#C084FC', B: '#7E22CE', D: '#3B0764' },
} as const;

// === BALL PIXEL SPRITE (9x9) ===

export const BALL_SPRITE_9X9: PixelMatrix = [
  '..ooooo..',
  '.oHHBBBo.',
  'oHHBBBBBo',
  'oHBBBBBB.',
  'oBBBBBBDo',
  'oBBBBDDDo',
  'oBBDDDDDo',
  '.oDDDDDo.',
  '..ooooo..',
];

export const BALL_PALETTES = {
  basic: { o: '#090C12', H: '#FFFFFF', B: '#CBD5E1', D: '#475569' },
  lightning: { o: '#090C12', H: '#ECFEFF', B: '#22D3EE', D: '#0369A1' },
  fire: { o: '#090C12', H: '#FEF08A', B: '#F97316', D: '#B91C1C' },
  bastion: { o: '#090C12', H: '#DCFCE7', B: '#22C55E', D: '#15803D' },
} as const;

// =========================================================================
// BỘ ĐỒ HỌA PIXEL ART 14x14 CHO 4 LÕI ĐỘT BIẾN (HOẠT ẢNH 2 FRAME)
// =========================================================================

export type CoreSpriteId = 'storm_core' | 'inferno_core' | 'prism_core' | 'bastion_core';

const CORE_STORM_F0: PixelMatrix = [
  '.....oooo.....',
  '....oHGGHo....',
  '..ooGHHHHGoo..',
  '.oDDGHHGGGDDo.',
  'oDDGGBHHBGGDDo',
  'oDGGBBHHBBGGDo',
  'oGGGBHHHHBGGGo',
  'oGGGBBHHBBGGGo',
  'oDGGGBHHBGGGDo',
  'oDDGGGBBGGGDDo',
  '.oDDGGGGGGDDo.',
  '..ooDDDDDDoo..',
  '....oGHHGo....',
  '.....oooo.....',
];

const CORE_STORM_F1: PixelMatrix = [
  '....oHooHo....',
  '...oHGGGGHo...',
  '..ooGHHHHGoo..',
  '.oDGGHHGGGDDo.',
  'oDGGGBHHBGGGDo',
  'oGGGBHHHHBGGGo',
  'oGGGBHHHHBGGGo',
  'oGGGBBHHBBGGGo',
  'oDGGBBHHBBGGDo',
  'oDDGGGBBGGGDDo',
  '.oDDGGGGGGDDo.',
  '..ooDGGGGDoo..',
  '....oHGGHo....',
  '.....oooo.....',
];

const CORE_INFERNO_F0: PixelMatrix = [
  '......oo......',
  '.....oHHo.....',
  '....oHGGHo....',
  '...oGHHHHGo...',
  '..oGBGHHGBGo..',
  '.oDGBHHHHBGDo.',
  'oDGBBHHHHBBGDo',
  'oGBBHHHHHHBBGo',
  'oGBBHGGGGHBBGo',
  'oDGBBGGGGbbGDo',
  '.oDGBBBBBBGDo.',
  '..oDDBBBBDDoo.',
  '...ooDDDDoo...',
  '.....oooo.....',
];

const CORE_INFERNO_F1: PixelMatrix = [
  '.....oooo.....',
  '....oHGGHo....',
  '...oHGGGGHo...',
  '..oGGHHHHGGo..',
  '.oGBGHHHHGBGo.',
  '.oDGBHHHHBGDo.',
  'oDGBHHHHHHBGDo',
  'oGBBHHHHHHBBGo',
  'oGBBHGGGGHBBGo',
  'oDGBBGGGGBBGDo',
  '.oDGBBBBBBGDo.',
  '..ooDBBBBDoo..',
  '...ooDDDDoo...',
  '.....oooo.....',
];

const CORE_PRISM_F0: PixelMatrix = [
  '.....oooo.....',
  '....oHHHHo....',
  '...oHGGGGHo...',
  '..oHGHHHHGHo..',
  '.oHGGHBBHGGHo.',
  'oHGGHBHHBHGGHo',
  'oBGGHBHHBHGGBo',
  'oBGGGHBBHGGGBo',
  'oDBGGHHHHGGBDo',
  '.oDBGGGGGGbDo.',
  '..oDDBBBBDDoo.',
  '...oDDBBDDoo..',
  '....ooDDoo....',
  '......oo......',
];

const CORE_PRISM_F1: PixelMatrix = [
  '.....oooo.....',
  '....oHGGHo....',
  '...oGHHHHGo...',
  '..oGHHHHHHGo..',
  '.oHGGHBBHGGHo.',
  'oHGGHBHHBHGGHo',
  'oHGGHBHHBHGGHo',
  'oBGGGHBBHGGGBo',
  'oDBGGHHHHGGBDo',
  '.oDBGGGGGGbDo.',
  '..oDDBBBBDDoo.',
  '...oDDBBDDoo..',
  '....ooHHoo....',
  '......oo......',
];

const CORE_BASTION_F0: PixelMatrix = [
  '..oo.oooo.oo..',
  '.oHHoGGGGooHo.',
  'oGHHGGGGGGHHGo',
  'oGGHHHHHHHHGGo',
  'oGGHGBBBBGHHGo',
  'oGGGBHHHHBGGGo',
  'oDGGBHHHHBGGDo',
  'oDGGGBHHBGGGDo',
  '.oDGGGBBGGGDo.',
  '.oDDGGGGGGDDo.',
  '..oDDGGGGDDo..',
  '...oDDGGDDo...',
  '....oDDDDoo...',
  '.....oooo.....',
];

const CORE_BASTION_F1: PixelMatrix = [
  '.oHo.oooo.oHo.',
  '.oHHoGGGGooHo.',
  'oGHHGGGGGGHHGo',
  'oGGHHHHHHHHGGo',
  'oGGGBHHHHBGGGo',
  'oGGGBHHHHBGGGo',
  'oDGGBBHHBBGGDo',
  'oDGGGBHHBGGGDo',
  '.oDGGGGGGGGDo.',
  '.oDDGGGGGGDDo.',
  '..oDDGGGGDDo..',
  '...oDDGGDDo...',
  '....oDDDDoo...',
  '.....oooo.....',
];

export const CORE_SPRITE_ATLAS: Record<CoreSpriteId, BossSpriteBundle> = {
  storm_core: {
    frames: [CORE_STORM_F0, CORE_STORM_F1],
    palette: { o: '#090C12', D: '#0B1F33', B: '#0284C7', G: '#22D3EE', H: '#ECFEFF' },
  },
  inferno_core: {
    frames: [CORE_INFERNO_F0, CORE_INFERNO_F1],
    palette: { o: '#090C12', D: '#450A0A', B: '#DC2626', b: '#B91C1C', G: '#F97316', H: '#FEF08A' },
  },
  prism_core: {
    frames: [CORE_PRISM_F0, CORE_PRISM_F1],
    palette: { o: '#090C12', D: '#422006', B: '#D97706', b: '#B45309', G: '#FACC15', H: '#FEFCE8' },
  },
  bastion_core: {
    frames: [CORE_BASTION_F0, CORE_BASTION_F1],
    palette: { o: '#090C12', D: '#052E16', B: '#15803D', G: '#22C55E', H: '#DCFCE7' },
  },
};

// =========================================================================
// BỘ ĐỒ HỌA PIXEL ART 11x11 CHO 8 TRANG BỊ / CỔ VẬT LÒ RÈN
// =========================================================================

export type EquipSpriteId =
  | 'magnet_glove'
  | 'forge_hammer'
  | 'dragon_scale'
  | 'rune_scope'
  | 'copper_coil'
  | 'blood_flask'
  | 'clock_gear'
  | 'ember_idol';

const EQ_MAGNET: PixelMatrix = [
  '.ooo...ooo.',
  'oHHo...oHHo',
  'oHBo...oBHo',
  'oBBo...oBBo',
  'oBBo...oBBo',
  'oBGo...oGBo',
  'oGGoo.ooGGo',
  'oGGGGGGGGG.',
  '.oGGGGGGGo.',
  '..ooDDDoo..',
  '....ooo....',
];

const EQ_HAMMER: PixelMatrix = [
  '..ooooooo..',
  '.oHHHHHHHo.',
  'oHHBBBBBHHo',
  'oBBGGGGGGBo',
  '.ooDDDDDoo.',
  '....oDo....',
  '....oDo....',
  '....oGo....',
  '....oDo....',
  '...oDDDo...',
  '....ooo....',
];

const EQ_SCALE: PixelMatrix = [
  '...ooooo...',
  '..oGGGGGo..',
  '.oGHGGGHGo.',
  'oGGHHHHHGGo',
  'oGGHGBGHGG.',
  'oDGGHHHGGDo',
  'oDGGGBGGGDo',
  '.oDGGGGGDDo',
  '..oDGGGDo..',
  '...oDGDo...',
  '....ooo....',
];

const EQ_SCOPE: PixelMatrix = [
  '...ooooo...',
  '..oDDGDDoo.',
  '.oDGGHHGDo.',
  'oDGHBHHBGDo',
  'oGGHHHHHGGo',
  'oGGHGBGHGGo',
  'oDGHBHHBGDo',
  '.oDGGHHGDo.',
  '..oDDGDDoo.',
  '...ooooo...',
  '...........',
];

const EQ_COIL: PixelMatrix = [
  '....ooo....',
  '...oHHHo...',
  '..ooGGGoo..',
  '.oDDGGGDDoo',
  'oGGGGGGGGGo',
  '.oDDGGGDDoo',
  'oGGGGGGGGGo',
  '.oDDGGGDDoo',
  '..oDDDDDo..',
  '.oDDDDDDDo.',
  '.ooooooooo.',
];

const EQ_FLASK: PixelMatrix = [
  '...ooooo...',
  '...oDDDo...',
  '....oDo....',
  '...oHBHo...',
  '..oHGGGHo..',
  '.oHGGGGGGo.',
  'oHGGGGGGGGo',
  'oBGGGGGGGDo',
  'oBGGGGGGGDo',
  '.oDDDDDDDo.',
  '..ooooooo..',
];

const EQ_GEAR: PixelMatrix = [
  '...oo.oo...',
  '.ooGGGGGoo.',
  '.oGHHHHHGo.',
  'oGHBo.oBHGo',
  'oGHo...oHGo',
  'oGBo...oBGo',
  'oGHBo.oBHGo',
  '.oGDDDDDGo.',
  '.ooDDDDDoo.',
  '...oo.oo...',
  '...........',
];

const EQ_IDOL: PixelMatrix = [
  '....ooo....',
  '...oHHHo...',
  '..oHGGGHo..',
  '.oDGGHGGDo.',
  'oDGBHHHBGDo',
  'oDGBHHHBGDo',
  '.oDGBBBGDo.',
  '..oDBBBDo..',
  '.oDDDDDDDo.',
  'oDDDDDDDDDo',
  'ooooooooooo',
];

export const EQUIP_SPRITE_ATLAS: Record<EquipSpriteId, { matrix: PixelMatrix; palette: Record<string, string> }> = {
  magnet_glove: {
    matrix: EQ_MAGNET,
    palette: { o: '#090C12', H: '#F8FAFC', B: '#94A3B8', G: '#EF4444', D: '#991B1B' },
  },
  forge_hammer: {
    matrix: EQ_HAMMER,
    palette: { o: '#090C12', H: '#E2E8F0', B: '#64748B', G: '#F5B700', D: '#78350F' },
  },
  dragon_scale: {
    matrix: EQ_SCALE,
    palette: { o: '#090C12', H: '#DCFCE7', G: '#22C55E', B: '#15803D', D: '#14532D' },
  },
  rune_scope: {
    matrix: EQ_SCOPE,
    palette: { o: '#090C12', H: '#ECFEFF', G: '#22D3EE', B: '#0284C7', D: '#1E293B' },
  },
  copper_coil: {
    matrix: EQ_COIL,
    palette: { o: '#090C12', H: '#FEF08A', G: '#F59E0B', D: '#78350F' },
  },
  blood_flask: {
    matrix: EQ_FLASK,
    palette: { o: '#090C12', H: '#FECDD3', B: '#94A3B8', G: '#F43F5E', D: '#4C0519' },
  },
  clock_gear: {
    matrix: EQ_GEAR,
    palette: { o: '#090C12', H: '#FEF3C7', G: '#F5B700', B: '#D97706', D: '#78350F' },
  },
  ember_idol: {
    matrix: EQ_IDOL,
    palette: { o: '#090C12', H: '#FEF08A', G: '#F97316', B: '#DC2626', D: '#3B1106' },
  },
};

// =========================================================================
// CHÂN DUNG PIXEL 16x16 — THỢ RÈN GIÀ BÁCH HỎA (CỐT TRUYỆN)
// =========================================================================

const BLACKSMITH_F0: PixelMatrix = [
  '....oooooooo....',
  '...oDDDDDDDDo...',
  '..oDDGGGGGDDDo..',
  '..oDDDDDDDDDDo..',
  '.oDSSSSSSSSSSDo.',
  '.oSSooSSSSooSSo.',
  '.oSSEEoSSoEESSo.',
  '.oSSSSSSSSSSSSo.',
  '.oSSHHHHHHHHSSo.',
  '..oHHHHHHHHHHo..',
  '..oHHBBBBBBHHo..',
  '.oDDHHHHHHHHDDoo',
  'oDDDBBGGGGBBDDDo',
  'oDDDBBBBBBBBDDDo',
  'oDDDDDDDDDDDDDDo',
  '.oooooooooooooo.',
];

const BLACKSMITH_F1: PixelMatrix = [
  '....oooooooo....',
  '...oDDDDDDDDo...',
  '..oDDGGGGGDDDo..',
  '..oDDDDDDDDDDo..',
  '.oDSSSSSSSSSSDo.',
  '.oSSooSSSSooSSo.',
  '.oSSoESSSSoESSo.',
  '.oSSSSSSSSSSSSo.',
  '.oSSHHHHHHHHSSo.',
  '..oHHHHHHHHHHo..',
  '..oHHBBBBBBHHo..',
  '.oDDHHHHHHHHDDoo',
  'oDDDBBGGGGBBDDDo',
  'oDDDBBBBBBBBDDDo',
  'oDDDDDDDDDDDDDDo',
  '.oooooooooooooo.',
];

export const NPC_PORTRAIT_BLACKSMITH: BossSpriteBundle = {
  frames: [BLACKSMITH_F0, BLACKSMITH_F1],
  palette: {
    o: '#090C12',
    D: '#27272A',
    G: '#F59E0B',
    S: '#FDBA74',
    E: '#FEF08A',
    H: '#CBD5E1',
    B: '#78350F',
  },
};

/** Vẽ thanh đệm nghiêng 16-bit Pixel Art cho các Khung Pinball có đường ray vật lý */
export function drawPixelPinballRail(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  accentColor: string,
  highlightColor: string
): void {
  ctx.save();
  ctx.lineCap = 'square';
  // Viền đen pixel dày
  ctx.strokeStyle = '#090C12';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(Math.round(x1), Math.round(y1));
  ctx.lineTo(Math.round(x2), Math.round(y2));
  ctx.stroke();

  // Thân thanh thép màu khung
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(Math.round(x1), Math.round(y1));
  ctx.lineTo(Math.round(x2), Math.round(y2));
  ctx.stroke();

  // Viền sáng cạnh trên
  ctx.strokeStyle = highlightColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(Math.round(x1), Math.round(y1 - 1));
  ctx.lineTo(Math.round(x2), Math.round(y2 - 1));
  ctx.stroke();

  // 2 chốt đinh tán vuông hai đầu
  drawPixelSquare(ctx, x1, y1, 8, '#090C12');
  drawPixelSquare(ctx, x1, y1, 4, highlightColor);
  drawPixelSquare(ctx, x2, y2, 8, '#090C12');
  drawPixelSquare(ctx, x2, y2, 4, highlightColor);
  ctx.restore();
}
