// 관절 뼈대·각도선 그리기 (실시간 화면 + 결과 이미지)
import { SIDE_IDX, angleAt } from './analysis.js';
import { STATUS_COLOR } from './references.js';

const CHAIN = [['ear', 'shoulder'], ['shoulder', 'elbow'], ['elbow', 'wrist'], ['shoulder', 'hip'], ['hip', 'knee'], ['knee', 'ankle'], ['ankle', 'heel'], ['heel', 'toe'], ['ankle', 'toe']];

function P(lm, side, name, s = 1) {
  const p = lm[SIDE_IDX[side][name]];
  return p ? { x: p.x * s, y: p.y * s, v: p.v } : null;
}

export function drawSkeleton(ctx, lm, side, { s = 1, color = '#38bdf8', width = 6, faint = true } = {}) {
  const other = side === 'right' ? 'left' : 'right';
  ctx.lineCap = 'round';
  if (faint) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = width * 0.5;
    for (const [a, b] of CHAIN) line(ctx, P(lm, other, a, s), P(lm, other, b, s));
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (const [a, b] of CHAIN) line(ctx, P(lm, side, a, s), P(lm, side, b, s), 0.3);
  ctx.fillStyle = '#fff';
  for (const n of Object.keys(SIDE_IDX[side])) {
    const p = P(lm, side, n, s);
    if (p && p.v > 0.3) { ctx.beginPath(); ctx.arc(p.x, p.y, width * 0.9, 0, Math.PI * 2); ctx.fill(); }
  }
}

function line(ctx, a, b, minV = 0) {
  if (!a || !b || a.v < minV || b.v < minV) return;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}

// 꼭짓점 b에 각도 호와 숫자 표시
export function drawAngle(ctx, a, b, c, { color = '#facc15', label, r = 60, font = 34 } = {}) {
  const value = angleAt(a, b, c);
  if (Number.isNaN(value)) return;
  const a1 = Math.atan2(a.y - b.y, a.x - b.x), a2 = Math.atan2(c.y - b.y, c.x - b.x);
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, r / 12);
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.moveTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  ctx.fillStyle = color + '40';
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.arc(b.x, b.y, r, a1, a1 + d, d < 0); ctx.closePath(); ctx.fill();
  const mid = a1 + d / 2;
  const tx = b.x - Math.cos(mid) * (r * 0.6) , ty = b.y - Math.sin(mid) * (r * 0.6);
  tag(ctx, label ?? `${Math.round(value)}°`, tx, ty, color, font);
}

export function tag(ctx, text, x, y, color, font = 30) {
  ctx.font = `700 ${font}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + font * 0.6, h = font * 1.35;
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  roundRect(ctx, x - w / 2, y - h / 2, w, h, h / 4); ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function title(ctx, text, W) {
  const f = Math.round(W / 30);
  ctx.font = `800 ${f}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(0, 0, W, f * 1.8);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, f * 0.6, f * 0.9);
}

async function base(blob) {
  const img = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return { c, ctx, W: img.width };
}

const toBlob = (c) => new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));

/**
 * 결과용 이미지: 관절 뼈대 + 지정한 각도들
 * angles: [{ a, b, c, status }] (관절 이름)
 */
export async function renderKeyframe(blob, lm, side, s, angles, heading, extra) {
  const { c, ctx, W } = await base(blob);
  const u = W / 960;
  drawSkeleton(ctx, lm, side, { s, width: 5 * u, color: 'rgba(56,189,248,0.85)' });
  for (const g of angles) {
    const a = P(lm, side, g.a, s), b = P(lm, side, g.b, s), cc = P(lm, side, g.c, s);
    if (a && b && cc) drawAngle(ctx, a, b, cc, { color: STATUS_COLOR[g.status] || '#facc15', r: 55 * u, font: 28 * u, label: g.label });
  }
  extra?.(ctx, (name) => P(lm, side, name, s), u);
  title(ctx, heading, W);
  return toBlob(c);
}

// 발 궤적 + 골반 궤적
export async function renderTrajectory(blob, lm, side, s, traj, hipPath, heading) {
  const { c, ctx, W } = await base(blob);
  const u = W / 960;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, c.width, c.height);
  drawSkeleton(ctx, lm, side, { s, width: 3 * u, color: 'rgba(56,189,248,0.5)', faint: false });
  ctx.lineWidth = 2.5 * u; ctx.strokeStyle = 'rgba(250,204,21,0.55)';
  ctx.beginPath();
  traj.forEach((p, i) => (i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s)));
  ctx.stroke();
  // 골반 궤적은 세로 움직임이 잘 보이도록 3배 확대해 옆에 표시
  if (hipPath.length) {
    const cx = hipPath.reduce((t, p) => t + p.x, 0) / hipPath.length * s;
    const cy = hipPath.reduce((t, p) => t + p.y, 0) / hipPath.length * s;
    ctx.strokeStyle = '#f472b6'; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    hipPath.forEach((p, i) => {
      const x = cx + (p.x * s - cx) * 3, y = cy + (p.y * s - cy) * 3;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
    tag(ctx, '골반 움직임 (3배 확대)', cx, cy - 50 * u, '#f472b6', 20 * u);
  }
  tag(ctx, '발 궤적', traj[0] ? traj[0].x * s : W / 2, traj[0] ? traj[0].y * s + 40 * u : 40, '#facc15', 22 * u);
  title(ctx, heading, W);
  return toBlob(c);
}

// 썸네일
export async function thumb(blob, w = 320) {
  const img = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = w; c.height = Math.round((img.height / img.width) * w);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return toBlob(c);
}
