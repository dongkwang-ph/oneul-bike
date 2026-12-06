// 각도를 미리 알고 있는 가상의 페달링 프레임 생성기 (테스트·데모용)
import { angleAt } from '../js/analysis.js';

function circleIntersect(p0, r0, p1, r1, fwd) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y;
  const d = Math.hypot(dx, dy);
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r0 * r0 - a * a));
  const mx = p0.x + (a * dx) / d, my = p0.y + (a * dy) / d;
  const c1 = { x: mx + (h * dy) / d, y: my - (h * dx) / d };
  const c2 = { x: mx - (h * dy) / d, y: my + (h * dx) / d };
  return (c1.x - c2.x) * fwd > 0 ? c1 : c2;
}

/**
 * @param {object} o
 *  seconds, fps, rpm, pxPerCm, heightCm, bbDropCm(엉덩이~BB 세로), noisePx, bounceCm, torsoDeg, fwd(+1/-1)
 */
export function makeFrames(o = {}) {
  const {
    seconds = 25, fps = 20, rpm = 90, pxPerCm = 5, heightCm = 175,
    bbDropCm = 72.5, noisePx = 1.5, bounceCm = 1, torsoDeg = 40, fwd = 1,
    W = 1280, H = 720, seed = 1, hipDxCm = 0, t0 = 0,
  } = o;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const thigh = 0.245 * heightCm * pxPerCm;
  const shank = 0.246 * heightCm * pxPerCm;
  const crank = 17.25 * pxPerCm;
  const hip0 = { x: W / 2 - fwd * 100 + fwd * hipDxCm * pxPerCm, y: 230 };
  const bb = { x: hip0.x + fwd * 8 * pxPerCm, y: hip0.y + bbDropCm * pxPerCm };
  const frames = [];
  const truth = { knee: [], hip: [] };
  for (let i = 0; i < seconds * fps; i++) {
    const t = t0 + (i * 1000) / fps + rnd() * 5;
    const th = (2 * Math.PI * rpm * t) / 60000; // 크랭크 각
    const pedal = { x: bb.x + fwd * crank * Math.sin(th), y: bb.y + crank * Math.cos(th) };
    const ankle = { x: pedal.x - fwd * 4 * pxPerCm, y: pedal.y - 8 * pxPerCm };
    const hip = { x: hip0.x, y: hip0.y + (bounceCm * pxPerCm / 2) * Math.cos(2 * th) };
    const knee = circleIntersect(hip, thigh, ankle, shank, fwd);
    const tr = (torsoDeg * Math.PI) / 180;
    const torsoLen = 0.3 * heightCm * pxPerCm;
    const shoulder = { x: hip.x + fwd * torsoLen * Math.cos(tr), y: hip.y - torsoLen * Math.sin(tr) };
    const elbow = { x: shoulder.x + fwd * 0.14 * heightCm * pxPerCm * 0.45, y: shoulder.y + 0.14 * heightCm * pxPerCm * 0.9 };
    const wrist = { x: elbow.x + fwd * 0.13 * heightCm * pxPerCm * 0.85, y: elbow.y + 0.13 * heightCm * pxPerCm * 0.5 };
    const ear = { x: shoulder.x + fwd * 6 * pxPerCm, y: shoulder.y - 10 * pxPerCm };
    const heel = { x: ankle.x - fwd * 5 * pxPerCm, y: ankle.y + 3 * pxPerCm };
    const toe = { x: ankle.x + fwd * 20 * pxPerCm, y: ankle.y + 6 * pxPerCm };
    truth.knee.push(angleAt(hip, knee, ankle));
    truth.hip.push(angleAt(shoulder, hip, knee));
    const near = { ear, shoulder, elbow, wrist, hip, knee, ankle, heel, toe };
    const lm = Array.from({ length: 33 }, () => ({ x: W / 2, y: H / 2, v: 0.2 }));
    const idx = fwd > 0
      ? { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 }
      : { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 };
    for (const [k, p] of Object.entries(near)) {
      lm[idx[k]] = { x: p.x + rnd() * noisePx, y: p.y + rnd() * noisePx, v: 0.9 };
    }
    lm[0] = { x: ear.x + fwd * 10, y: ear.y + 5, v: 0.9 };
    frames.push({ t, lm });
  }
  return { frames, truth, W, H };
}
