// 안장 높이 조정 시뮬레이션 (코사인 법칙 기반 단순 모델)
// 가정: 안장을 Δ만큼 올리면 엉덩이~발목 거리도 거의 Δ만큼 늘어나고, 발목 각도는 그대로다.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function hipAnkleDist(a, b, kneeDeg) {
  return Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(rad(kneeDeg)));
}

function kneeFromDist(a, b, d) {
  const dd = Math.min(d, a + b - 1e-6);
  const cos = (a * a + b * b - dd * dd) / (2 * a * b);
  return deg(Math.acos(Math.max(-1, Math.min(1, cos))));
}

/**
 * @param {{thighCm:number, shankCm:number, kneeExt:number, kneeFlex:number}} base
 * @param {number} deltaMm 안장 높이 변화 (+ 올림)
 */
export function simulateSaddle(base, deltaMm) {
  const { thighCm: a, shankCm: b } = base;
  const dCm = deltaMm / 10;
  const dBot = hipAnkleDist(a, b, base.kneeExt) + dCm;
  const dTop = hipAnkleDist(a, b, base.kneeFlex) + dCm * 0.95;
  return { kneeExt: kneeFromDist(a, b, dBot), kneeFlex: kneeFromDist(a, b, dTop) };
}

// 무릎 최대 폄 각도를 목표값으로 맞추기 위한 안장 높이 변화(mm)
export function recommendSaddle(base, targetKneeExt) {
  const { thighCm: a, shankCm: b } = base;
  const diff = hipAnkleDist(a, b, targetKneeExt) - hipAnkleDist(a, b, base.kneeExt);
  return Math.round(Math.max(-30, Math.min(30, diff * 10)));
}

// LeMond 공식: 비비(크랭크 중심)~안장 윗면 ≈ 인심 × 0.883
export function lemondSaddleHeightMm(inseamCm) {
  return inseamCm ? Math.round(inseamCm * 8.83) : null;
}
