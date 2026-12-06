// 자세 분석 핵심 로직 (브라우저 API를 쓰지 않는 순수 함수 → 테스트 가능)
// frame = { t: ms, lm: [{x, y, v}] x33 (픽셀 좌표), img?: 인덱스 }

export const SIDE_IDX = {
  left: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  right: { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};
const PART_NAMES = Object.keys(SIDE_IDX.left);

export const deg = (r) => (r * 180) / Math.PI;

// b를 꼭짓점으로 하는 안쪽 각도 (0~180)
export function angleAt(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return NaN;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d));
  return deg(Math.acos(cos));
}

// 엉덩이→어깨 선이 수평과 이루는 각도 (어깨가 위면 양수)
export function torsoAngle(hip, shoulder) {
  return deg(Math.atan2(hip.y - shoulder.y, Math.abs(shoulder.x - hip.x)));
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function median(arr) {
  const a = arr.filter((v) => v != null && !Number.isNaN(v)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function stdev(arr) {
  const a = arr.filter((v) => v != null && !Number.isNaN(v));
  if (a.length < 2) return null;
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  return Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / (a.length - 1));
}

// 이동 평균 (가운데 정렬)
export function smooth(values, win) {
  const h = Math.floor(win / 2);
  return values.map((_, i) => {
    let s = 0, n = 0;
    for (let j = i - h; j <= i + h; j++) {
      if (j >= 0 && j < values.length && values[j] != null) { s += values[j]; n++; }
    }
    return n ? s / n : null;
  });
}

// 측면 카메라에 더 잘 보이는 쪽(왼쪽/오른쪽)을 고른다
export function pickSide(frames) {
  let l = 0, r = 0;
  for (const f of frames) {
    if (!f.lm) continue;
    for (const p of PART_NAMES) {
      l += f.lm[SIDE_IDX.left[p]]?.v ?? 0;
      r += f.lm[SIDE_IDX.right[p]]?.v ?? 0;
    }
  }
  return r >= l ? 'right' : 'left';
}

export function sidePoints(lm, side) {
  const idx = SIDE_IDX[side];
  const out = {};
  for (const p of PART_NAMES) out[p] = lm[idx[p]];
  return out;
}

// 발 앞꿈치(페달 축 근처): 뒤꿈치→발끝의 73% 지점
export function ballOfFoot(heel, toe) {
  return { x: heel.x + 0.73 * (toe.x - heel.x), y: heel.y + 0.73 * (toe.y - heel.y) };
}

const VIS = 0.5;

// 일정 간격(30Hz)으로 다시 샘플링 (자기상관용)
function resample(ts, vs, hz = 30) {
  const out = [];
  const step = 1000 / hz;
  let j = 0;
  for (let t = ts[0]; t <= ts[ts.length - 1]; t += step) {
    while (j < ts.length - 2 && ts[j + 1] < t) j++;
    const t0 = ts[j], t1 = ts[j + 1];
    const k = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    out.push(vs[j] + (vs[j + 1] - vs[j]) * Math.max(0, Math.min(1, k)));
  }
  return out;
}

// 페달 주기(ms) 추정. 실패하면 null
export function estimatePeriod(ts, ys) {
  if (ts.length < 20) return null;
  const hz = 30;
  const u = resample(ts, ys, hz);
  const mean = u.reduce((s, v) => s + v, 0) / u.length;
  const z = u.map((v) => v - mean);
  const minLag = Math.floor((hz * 60) / 140); // 140rpm
  const maxLag = Math.min(Math.ceil((hz * 60) / 35), Math.floor(z.length / 2)); // 35rpm
  const rs = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let num = 0, d1 = 0, d2 = 0;
    for (let i = 0; i + lag < z.length; i++) {
      num += z[i] * z[i + lag];
      d1 += z[i] * z[i];
      d2 += z[i + lag] * z[i + lag];
    }
    rs.push({ lag, r: d1 && d2 ? num / Math.sqrt(d1 * d2) : 0 });
  }
  if (!rs.length) return null;
  // 자기상관의 국소 최대값 중, 전체 최대의 90% 이상인 가장 짧은 주기
  const peaks = rs.filter((p, i) => (i === 0 || p.r >= rs[i - 1].r) && (i === rs.length - 1 || p.r >= rs[i + 1].r));
  const best = Math.max(...peaks.map((p) => p.r));
  if (best < 0.3) return null;
  const pick = peaks.find((p) => p.r >= best * 0.9);
  // 포물선 보간으로 소수점 주기
  const i = rs.indexOf(pick);
  let lag = pick.lag;
  if (i > 0 && i < rs.length - 1) {
    const a = rs[i - 1].r, b = rs[i].r, c = rs[i + 1].r;
    const den = a - 2 * b + c;
    if (den) lag += (0.5 * (a - c)) / den;
  }
  return (lag / hz) * 1000;
}

// 시간 간격 minGap 이상 떨어진 극댓값 인덱스
export function findPeaks(ts, vs, halfWin) {
  const peaks = [];
  for (let i = 0; i < vs.length; i++) {
    if (vs[i] == null) continue;
    let isMax = true;
    for (let j = i - 1; j >= 0 && ts[i] - ts[j] <= halfWin; j--) if (vs[j] > vs[i]) { isMax = false; break; }
    if (!isMax) continue;
    for (let j = i + 1; j < vs.length && ts[j] - ts[i] <= halfWin; j++) if (vs[j] >= vs[i]) { isMax = false; break; }
    if (isMax) peaks.push(i);
  }
  return peaks;
}

/**
 * 촬영 프레임 전체를 분석한다.
 * opts: { heightCm }
 */
export function analyzeFrames(frames, opts = {}) {
  const warnings = [];
  const side = pickSide(frames);

  // 1) 하체 핵심 관절이 보이는 프레임만 사용
  const okIdx = [];
  for (let i = 0; i < frames.length; i++) {
    const lm = frames[i].lm;
    if (!lm) continue;
    const p = sidePoints(lm, side);
    if (p.hip.v > VIS && p.knee.v > VIS && p.ankle.v > VIS) okIdx.push(i);
  }
  if (okIdx.length < 20) {
    return { ok: false, error: '하체(엉덩이·무릎·발목)가 잘 보이는 장면이 부족해요. 전신이 화면에 들어오게 다시 촬영해 주세요.' };
  }

  // 2) 좌표 시계열을 만들고 살짝 부드럽게
  const ts = okIdx.map((i) => frames[i].t);
  const raw = {};
  for (const p of PART_NAMES) {
    raw[p] = {
      x: okIdx.map((i) => frames[i].lm[SIDE_IDX[side][p]].x),
      y: okIdx.map((i) => frames[i].lm[SIDE_IDX[side][p]].y),
      v: okIdx.map((i) => frames[i].lm[SIDE_IDX[side][p]].v ?? 0),
    };
  }
  const S = {};
  for (const p of PART_NAMES) S[p] = { x: smooth(raw[p].x, 3), y: smooth(raw[p].y, 3), v: raw[p].v };
  const pt = (p, k) => ({ x: S[p].x[k], y: S[p].y[k], v: S[p].v[k] });

  // 진행 방향: 어깨가 엉덩이보다 앞쪽
  const fwd = Math.sign(median(okIdx.map((_, k) => S.shoulder.x[k] - S.hip.x[k])) || 1);

  // 3) 페달 주기 검출 (발목 높이의 주기)
  const ankleY = smooth(raw.ankle.y, 5);
  const period = estimatePeriod(ts, ankleY);
  if (!period) {
    return { ok: false, error: '페달링 주기를 찾지 못했어요. 일정한 속도로 페달을 돌리며 15초 이상 촬영해 주세요.' };
  }
  const peaks = findPeaks(ts, ankleY, period * 0.45); // 발목이 가장 낮은 지점(=6시 근처)
  const cycles = [];
  for (let c = 0; c + 1 < peaks.length; c++) {
    const dur = ts[peaks[c + 1]] - ts[peaks[c]];
    if (dur > period * 0.6 && dur < period * 1.5) cycles.push([peaks[c], peaks[c + 1]]);
  }
  if (cycles.length < 2) {
    return { ok: false, error: '페달 회전을 충분히 인식하지 못했어요. 조금 더 길게 촬영해 주세요.' };
  }
  if (cycles.length < 5) warnings.push(`인식된 페달 회전이 ${cycles.length}회로 적어요. 결과 정확도가 낮을 수 있어요.`);

  // 4) 프레임별 각도 (극값이 깎이지 않도록 원본 좌표 사용, 잡음은 회전 간 중앙값으로 줄인다)
  const rp = (p, k) => ({ x: raw[p].x[k], y: raw[p].y[k] });
  const knee = okIdx.map((_, k) => angleAt(rp('hip', k), rp('knee', k), rp('ankle', k)));
  const hipA = okIdx.map((_, k) => angleAt(rp('shoulder', k), rp('hip', k), rp('knee', k)));
  const ankleX = smooth(raw.ankle.x, 5).map((x) => x * fwd);
  // 샘플 사이에 있는 진짜 극값을 포물선 보간으로 추정
  const refine = (arr, k) => {
    if (k <= 0 || k >= arr.length - 1) return arr[k];
    const a = arr[k - 1], b = arr[k], c = arr[k + 1];
    const den = a - 2 * b + c;
    if (!den) return b;
    const off = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den));
    return b - 0.25 * (a - c) * off;
  };

  // 5) 회전별 지표
  const per = cycles.map(([a, b]) => {
    let iMaxKnee = a, iMinKnee = a, iMinHip = a, iTop = a, iFront = a;
    for (let k = a; k <= b; k++) {
      if (knee[k] > knee[iMaxKnee]) iMaxKnee = k;
      if (knee[k] < knee[iMinKnee]) iMinKnee = k;
      if (hipA[k] < hipA[iMinHip]) iMinHip = k;
      if (ankleY[k] < ankleY[iTop]) iTop = k;
      if (ankleX[k] > ankleX[iFront]) iFront = k;
    }
    const hy = S.hip.y.slice(a, b + 1);
    return {
      kneeExt: refine(knee, iMaxKnee),
      kneeFlex: refine(knee, iMinKnee),
      hipClosed: refine(hipA, iMinHip),
      ankle: pt('heel', iMaxKnee).v > 0.3 && pt('toe', iMaxKnee).v > 0.3
        ? angleAt(pt('knee', iMaxKnee), pt('ankle', iMaxKnee), pt('toe', iMaxKnee)) : null,
      kopsPx: (() => {
        if (pt('toe', iFront).v < 0.3) return null;
        const ball = ballOfFoot(pt('heel', iFront), pt('toe', iFront));
        return (S.knee.x[iFront] - ball.x) * fwd;
      })(),
      bouncePx: Math.max(...hy) - Math.min(...hy),
      dur: ts[b] - ts[a],
      bdc: iMaxKnee, tdc: iTop, three: iFront,
    };
  });

  // 6) 상체 지표 (보이는 프레임의 중앙값)
  const upperOk = (k) => S.shoulder.v[k] > VIS && S.elbow.v[k] > 0.4 && S.wrist.v[k] > 0.3;
  const ks = okIdx.map((_, k) => k);
  const torsoVals = ks.filter((k) => S.shoulder.v[k] > VIS).map((k) => torsoAngle(pt('hip', k), pt('shoulder', k)));
  const elbowVals = ks.filter(upperOk).map((k) => angleAt(pt('shoulder', k), pt('elbow', k), pt('wrist', k)));
  const shoulderVals = ks.filter(upperOk).map((k) => angleAt(pt('elbow', k), pt('shoulder', k), pt('hip', k)));
  const headVals = ks
    .filter((k) => S.ear.v[k] > 0.4 && S.shoulder.v[k] > VIS)
    .map((k) => ((S.shoulder.y[k] - S.ear.y[k]) / dist(pt('hip', k), pt('shoulder', k))) * 100);

  // 7) 크기 환산 (키 → 허벅지+정강이 ≈ 키의 49.1%)
  const thighPx = median(ks.map((k) => dist(pt('hip', k), pt('knee', k))));
  const shankPx = median(ks.map((k) => dist(pt('knee', k), pt('ankle', k))));
  const pxPerCm = opts.heightCm ? (thighPx + shankPx) / (0.491 * opts.heightCm) : null;
  const toCm = (px) => (px == null || !pxPerCm ? null : px / pxPerCm);

  const col = (key) => per.map((c) => c[key]);
  const metric = (vals) => ({ value: median(vals), sd: stdev(vals) });
  const bounceMed = median(col('bouncePx'));

  const metrics = {
    kneeExt: metric(col('kneeExt')),
    kneeFlex: metric(col('kneeFlex')),
    hipClosed: metric(col('hipClosed')),
    torso: metric(torsoVals),
    elbow: elbowVals.length > 10 ? metric(elbowVals) : { value: null, sd: null },
    shoulder: shoulderVals.length > 10 ? metric(shoulderVals) : { value: null, sd: null },
    ankle: metric(col('ankle')),
    kops: pxPerCm ? metric(col('kopsPx').map(toCm)) : { value: null, sd: null },
    hipBounce: pxPerCm
      ? { value: toCm(bounceMed), sd: stdev(col('bouncePx').map(toCm)) }
      : { value: null, sd: null, relative: bounceMed / thighPx },
    headHeight: headVals.length > 10 ? metric(headVals) : { value: null, sd: null },
  };
  if (!pxPerCm) warnings.push('설정에서 키를 입력하면 cm 단위 지표(골반 흔들림, 무릎-페달 위치, 조정 시뮬레이션)를 볼 수 있어요.');
  if (elbowVals.length <= 10) warnings.push('팔(팔꿈치·손목)이 잘 보이지 않아 상체 일부 지표를 계산하지 못했어요.');

  // 8) 대표 회전: 무릎 최대 폄 값이 중앙값에 가장 가까운 회전
  const kMed = metrics.kneeExt.value;
  const rep = per.reduce((best, c) => (Math.abs(c.kneeExt - kMed) < Math.abs(best.kneeExt - kMed) ? c : best), per[0]);
  const keyframes = { bdc: okIdx[rep.bdc], tdc: okIdx[rep.tdc], three: okIdx[rep.three] };

  // 9) 발 궤적 (발 앞꿈치)과 골반 궤적
  const trajectory = [];
  const hipPath = [];
  const a0 = cycles[0][0], b0 = cycles[cycles.length - 1][1];
  for (let k = a0; k <= b0; k++) {
    if (S.toe.v[k] > 0.3 && S.heel.v[k] > 0.3) trajectory.push(ballOfFoot(pt('heel', k), pt('toe', k)));
    hipPath.push({ x: S.hip.x[k], y: S.hip.y[k] });
  }

  const visMean = median(okIdx.map((i) => frames[i].lm[SIDE_IDX[side].knee].v));
  const kneeSd = metrics.kneeExt.sd;
  if (kneeSd != null && kneeSd > 6) warnings.push('회전마다 무릎 각도 차이가 커요. 페달링이 불안정하거나 인식 오차가 있을 수 있어요.');

  return {
    ok: true,
    side,
    fwd,
    cadence: Math.round(60000 / median(col('dur'))),
    cycles: cycles.length,
    periodMs: period,
    metrics,
    keyframes,
    trajectory,
    hipPath,
    pxPerCm,
    seg: { thighPx, shankPx },
    quality: { usedFrames: okIdx.length, totalFrames: frames.length, visibility: visMean },
    warnings,
  };
}
