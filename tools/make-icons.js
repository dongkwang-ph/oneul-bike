// 앱 아이콘(PNG) 생성: 남색 배경 + 하늘색 자전거 바퀴 두 개와 프레임
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x / size, y / size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const BG = [11, 18, 32], FG = [56, 189, 248], Y = [250, 204, 21];
const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
// 0~1 좌표, 아이콘 중앙 영역(마스크 안전 영역) 안에 그림
const rear = [0.32, 0.6], front = [0.68, 0.6], R = 0.13, W = 0.028;
const bb = [0.47, 0.6], seat = [0.42, 0.38], head = [0.63, 0.38];
const lines = [[rear, bb], [bb, seat], [seat, rear], [seat, head], [head, bb], [head, front], [[0.38, 0.35], [0.47, 0.35]], [head, [0.66, 0.32]]];

function pixel(x, y) {
  for (const c of [rear, front]) {
    const d = Math.hypot(x - c[0], y - c[1]);
    if (Math.abs(d - R) < W / 2) return FG;
  }
  for (const [a, b] of lines) if (segDist(x, y, a[0], a[1], b[0], b[1]) < W / 2.2) return Y;
  return BG;
}

mkdirSync(new URL('../icons/', import.meta.url), { recursive: true });
for (const s of [192, 512]) writeFileSync(new URL(`../icons/icon-${s}.png`, import.meta.url), png(s, pixel));
console.log('icons done');
