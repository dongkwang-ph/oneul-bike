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

// ---- 핸들바 위치 (프레임 지오메트리 + 스페이서 + 스템) ----
// 좌표: x 앞쪽(+), y 위쪽(+), 원점 = BB 중심, 단위 mm
// 가정: 헤드셋 탑캡 10mm, 스템 클램프 높이 40mm (스티어러 중심은 그 절반)
export const BAR_ASSUME = { capMm: 10, stemClampMm: 40, stemAngleDeg: -6 };

export function barPosition(geo, setup) {
  const stack = Number(geo?.stack), reach = Number(geo?.reach), ha = Number(geo?.headAngle);
  const stem = Number(setup?.stem);
  if (!stack || !reach || !ha || !stem) return null;
  const spacer = Number(setup?.spacer) || 0;
  const stemAngle = setup?.stemAngle === '' || setup?.stemAngle == null ? BAR_ASSUME.stemAngleDeg : Number(setup.stemAngle);
  const h = rad(ha);
  const up = { x: -Math.cos(h), y: Math.sin(h) }; // 스티어러 위쪽 방향 (뒤로 기울어짐)
  const along = BAR_ASSUME.capMm + spacer + BAR_ASSUME.stemClampMm / 2;
  const th = rad(90 - ha + stemAngle); // 스템 방향 (수평 기준)
  return {
    x: reach + up.x * along + stem * Math.cos(th),
    y: stack + up.y * along + stem * Math.sin(th),
    assumedStemAngle: setup?.stemAngle === '' || setup?.stemAngle == null,
  };
}

// 스템·스페이서 변경 효과 (핸들바가 앞(+)/위(+)로 몇 mm 움직이는지)
export function barChanges(geo, setup) {
  const base = barPosition(geo, setup);
  if (!base) return null;
  const stemAngle = setup?.stemAngle === '' || setup?.stemAngle == null ? BAR_ASSUME.stemAngleDeg : Number(setup.stemAngle);
  const spacer = Number(setup?.spacer) || 0;
  const cases = [
    { label: '스템 10mm 짧게', cat: 'part', patch: { stem: Number(setup.stem) - 10 } },
    { label: '스템 10mm 길게', cat: 'part', patch: { stem: Number(setup.stem) + 10 } },
    { label: '스페이서 5mm 빼기', cat: 'adj', patch: { spacer: spacer - 5 }, disabled: spacer < 5 },
    { label: '스페이서 5mm 추가', cat: 'adj', patch: { spacer: spacer + 5 }, note: '스템 위에 남은 스페이서가 있을 때만' },
    { label: `스템 뒤집기 (${stemAngle > 0 ? '−' : '+'}${Math.abs(stemAngle)}°)`, cat: 'adj', patch: { stemAngle: -stemAngle }, disabled: stemAngle === 0 },
  ];
  return {
    base,
    cases: cases.map((c) => {
      const p = barPosition(geo, { ...setup, ...c.patch });
      return { ...c, dx: Math.round(p.x - base.x), dy: Math.round(p.y - base.y) };
    }),
  };
}
