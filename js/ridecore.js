// 라이딩 자세 점검 핵심 계산 (브라우저 API 없음 → 테스트 가능)
// 프레임마다 관절 좌표를 넣으면 페달 한 바퀴(3시 위치 기준)마다 지표를 계산하고,
// 처음 기준 자세와 비교해 흐트러진 항목을 알려준다.
import { SIDE_IDX, sidePoints, torsoAngle, angleAt, dist, median, ballOfFoot, deg } from './analysis.js';

export function headHeight(p) {
  if (p.ear.v < 0.4 || p.shoulder.v < 0.5) return null;
  return ((p.shoulder.y - p.ear.y) / dist(p.hip, p.shoulder)) * 100;
}

function sideOf(lm) {
  let l = 0, r = 0;
  for (const k of Object.keys(SIDE_IDX.left)) { l += lm[SIDE_IDX.left[k]]?.v ?? 0; r += lm[SIDE_IDX.right[k]]?.v ?? 0; }
  return r >= l ? 'right' : 'left';
}

export const isTT = (posture) => posture === 'tt';

// 점검 항목: 어떤 자세에서 보는지, 음성 문구
export const ISSUES = {
  torso: { label: '상체 들림', icon: '⬆️', posture: 'all', say: (tt) => (tt ? '상체가 들렸어요. 낮춰 주세요.' : '상체가 올라왔어요. 처음 자세로 돌아가 주세요.') },
  head: { label: '머리 들림', icon: '🙆', posture: 'tt', say: () => '머리가 들렸어요. 머리를 낮춰 주세요.' },
  slideF: { label: '엉덩이 앞으로 밀림', icon: '⏩', posture: 'all', say: () => '엉덩이가 앞으로 밀렸어요. 안장 뒤쪽으로 다시 앉아 주세요.' },
  slideB: { label: '엉덩이 뒤로 밀림', icon: '⏪', posture: 'all', say: () => '엉덩이가 뒤로 밀렸어요. 처음 앉은 자리로 돌아가 주세요.' },
  elbow: { label: '팔꿈치 잠김', icon: '💪', posture: 'road', say: () => '팔꿈치를 살짝 굽혀 힘을 빼세요.' },
  rock: { label: '상체 흔들림', icon: '〰️', posture: 'all', say: () => '상체가 흔들려요. 몸통은 고정하고 다리로만 돌려 주세요.' },
  bounce: { label: '골반 튐', icon: '🔼', posture: 'all', say: () => '엉덩이가 튀어요. 케이던스를 조금 낮추거나 힘을 빼 주세요.' },
};

export function issuesFor(posture) {
  const tt = isTT(posture);
  return Object.keys(ISSUES).filter((k) => ISSUES[k].posture === 'all' || (tt ? ISSUES[k].posture === 'tt' : ISSUES[k].posture === 'road'));
}

// 한 바퀴 지표 이름과 단위 (결과 표에 씀)
export const CYCLE_METRICS = {
  cadence: { label: '케이던스', unit: 'rpm', d: 0 },
  torso: { label: '상체 각도', unit: '°', d: 0 },
  head: { label: '머리 높이', unit: '%', d: 0 },
  slide: { label: '엉덩이 위치 (앞+)', unit: 'cm', d: 1 },
  elbow: { label: '팔꿈치 각도', unit: '°', d: 0 },
  rock: { label: '어깨 위아래 흔들림', unit: 'cm', d: 1 },
  bounce: { label: '골반 위아래 흔들림', unit: 'cm', d: 1 },
  foot: { label: '3시 발 기울기 (뒤꿈치 내려감+)', unit: '°', d: 0 },
};

const HYST = 0.08; // 발 앞뒤 위치(다리 길이 비율) 꼭짓점 판정 여유
const BUCKET_MS = 30000;

export class RideAnalyzer {
  /**
   * o: posture, heightCm, mode('calibrate'|'fixed'), calibMs(기준 잡는 시간)
   */
  constructor(o = {}) {
    this.posture = o.posture || 'road_comfort';
    this.tt = isTT(this.posture);
    this.heightGiven = !!Number(o.heightCm);
    this.heightCm = Number(o.heightCm) || 170;
    this.mode = this.tt && o.mode === 'fixed' ? 'fixed' : 'calibrate';
    this.calibMs = o.calibMs ?? 15000;
    this.watch = issuesFor(this.posture);
    this.phase = 'calibrating';
    this.t0 = null;
    this.sideVotes = { left: 0, right: 0 };
    this.side = null;
    this.dirSum = 0;
    this.legs = [];
    this.buf = [];
    this.peak = { trend: 1, ext: -Infinity, t: null, foot: null };
    this.lastPeakT = null;
    this.calibCycles = [];
    this.cycles = [];
    this.recent = []; // 최근 3바퀴의 flag
    this.active = [];
    this.goodMs = 0;
    this.rideMs = 0;
    this.alerts = Object.fromEntries(Object.keys(ISSUES).map((k) => [k, 0]));
    this.lastSay = {};
    this.lastAnySay = -Infinity;
    this.buckets = [];
    this.base = null;
  }

  get cmPerPx() {
    const leg = median(this.legs);
    return leg ? (0.491 * this.heightCm) / leg : null;
  }

  /** 프레임 하나 처리. 반환: { events: [...] } (say: 음성 문구) */
  add(t, lm) {
    const events = [];
    if (this.t0 == null) this.t0 = t;
    if (!lm) return { events, missing: true };
    if (!this.side) {
      this.sideVotes[sideOf(lm)]++;
      if (this.sideVotes.left + this.sideVotes.right >= 15) this.side = this.sideVotes.right >= this.sideVotes.left ? 'right' : 'left';
    }
    const p = sidePoints(lm, this.side || sideOf(lm));
    if (p.hip.v < 0.5 || p.shoulder.v < 0.5 || p.knee.v < 0.5 || p.ankle.v < 0.5) return { events, missing: true };

    const legPx = dist(p.hip, p.knee) + dist(p.knee, p.ankle);
    if (this.legs.length < 400) this.legs.push(legPx);
    const footOk = p.heel.v > 0.35 && p.toe.v > 0.35;
    if (footOk) this.dirSum += Math.sign(p.toe.x - p.heel.x);
    const dir = this.dirSum >= 0 ? 1 : -1;
    const ball = footOk ? ballOfFoot(p.heel, p.toe) : p.ankle;
    const fx = ((ball.x - p.hip.x) * dir) / legPx;
    const footAng = footOk ? deg(Math.atan2(p.heel.y - p.toe.y, Math.abs(p.toe.x - p.heel.x))) : null;

    this.buf.push({
      t, hipX: p.hip.x * dir, hipY: p.hip.y, shY: p.shoulder.y,
      torso: torsoAngle(p.hip, p.shoulder),
      head: headHeight(p),
      elbow: p.elbow.v > 0.4 && p.wrist.v > 0.4 ? angleAt(p.shoulder, p.elbow, p.wrist) : null,
    });

    // 발이 가장 앞에 온 순간(3시)을 찾는다
    const pk = this.peak;
    if (pk.trend > 0) {
      if (fx > pk.ext) { pk.ext = fx; pk.t = t; pk.foot = footAng; }
      else if (fx < pk.ext - HYST) { this.onPeak(pk.t, pk.foot, events); pk.trend = -1; pk.ext = fx; }
    } else if (fx < pk.ext) pk.ext = fx;
    else if (fx > pk.ext + HYST) { pk.trend = 1; pk.ext = fx; pk.t = t; pk.foot = footAng; }

    // 페달을 멈췄는지
    if (this.lastPeakT != null && t - this.lastPeakT > 2500 && this.phase !== 'calibrating') this.paused = true;
    return { events };
  }

  onPeak(tp, foot, events) {
    const prev = this.lastPeakT;
    this.lastPeakT = tp;
    const cyc = this.buf.filter((f) => f.t > (prev ?? -Infinity) && f.t <= tp);
    this.buf = this.buf.filter((f) => f.t > tp);
    if (prev == null) return;
    const period = tp - prev;
    if (period < 400 || period > 1500 || cyc.length < 4) return; // 40~150rpm 밖이면 버림
    this.paused = false;
    const k = this.cmPerPx;
    const range = (arr) => Math.max(...arr) - Math.min(...arr);
    const c = {
      t: tp, period,
      cadence: 60000 / period,
      torso: median(cyc.map((f) => f.torso)),
      head: median(cyc.map((f) => f.head)),
      elbow: median(cyc.map((f) => f.elbow)),
      hipX: median(cyc.map((f) => f.hipX)) * k,
      rock: range(cyc.map((f) => f.shY)) * k,
      bounce: range(cyc.map((f) => f.hipY)) * k,
      foot,
    };

    if (this.phase === 'calibrating') {
      this.calibCycles.push(c);
      const elapsed = tp - this.t0;
      const n = this.calibCycles.length;
      if ((elapsed >= this.calibMs && n >= 6) || (elapsed >= 45000 && n >= 3)) this.calibrate(events);
      return;
    }
    this.evaluate(c, events);
  }

  calibrate(events) {
    const cc = this.calibCycles;
    const m = (key) => median(cc.map((c) => c[key]));
    this.base = { torso: m('torso'), head: m('head'), elbow: m('elbow'), hipX: m('hipX'), rock: m('rock'), bounce: m('bounce'), foot: m('foot'), cadence: m('cadence') };
    if (this.mode === 'fixed') { this.base.torsoMax = 25; this.base.headMax = 35; }
    this.phase = 'running';
    this.runT0 = cc[cc.length - 1].t;
    events.push({ type: 'calibrated', base: this.base, say: '기준 자세를 저장했어요. 점검을 시작합니다.' });
  }

  flagsOf(c) {
    const b = this.base, f = {};
    const torsoMax = b.torsoMax ?? b.torso + (this.tt ? 5 : 8);
    f.torso = c.torso > torsoMax;
    if (this.watch.includes('head')) f.head = c.head != null && (b.headMax != null ? c.head > b.headMax : b.head != null && c.head > b.head + 12);
    const slide = c.hipX - b.hipX;
    f.slideF = slide > 2.5;
    f.slideB = slide < -2.5;
    if (this.watch.includes('elbow')) f.elbow = c.elbow != null && c.elbow > 165 && b.elbow != null && b.elbow < 160;
    f.rock = c.rock > Math.max(b.rock * 1.6, b.rock + 1.5);
    f.bounce = c.bounce > Math.max(2, b.bounce * 1.5, b.bounce + 0.8);
    return f;
  }

  evaluate(c, events) {
    c.slide = c.hipX - this.base.hipX;
    const flags = this.flagsOf(c);
    c.flags = Object.keys(flags).filter((k) => flags[k]);
    this.cycles.push(c);
    this.recent.push(flags);
    if (this.recent.length > 3) this.recent.shift();
    this.active = this.watch.filter((k) => this.recent.filter((r) => r[k]).length >= 2);
    const good = !this.active.length;
    this.rideMs += c.period;
    if (good) this.goodMs += c.period;

    // 30초 단위 기록
    const bi = Math.floor((c.t - this.runT0) / BUCKET_MS);
    let bk = this.buckets[bi];
    if (!bk) {
      for (let i = this.buckets.length; i <= bi; i++) this.buckets[i] = { i, goodMs: 0, ms: 0, n: 0, sums: {}, issues: {} };
      bk = this.buckets[bi];
    }
    bk.ms += c.period; bk.n++;
    if (good) bk.goodMs += c.period;
    for (const key of ['cadence', 'torso', 'head', 'slide', 'elbow', 'rock', 'bounce', 'foot']) {
      if (c[key] != null) { bk.sums[key] = (bk.sums[key] || 0) + c[key]; bk.sums[key + 'N'] = (bk.sums[key + 'N'] || 0) + 1; }
    }
    for (const k of this.active) bk.issues[k] = (bk.issues[k] || 0) + 1;

    // 음성: 같은 항목은 20초, 전체는 6초 간격
    for (const k of this.active) {
      if (c.t - (this.lastSay[k] ?? -Infinity) > 20000 && c.t - this.lastAnySay > 6000) {
        this.lastSay[k] = c.t; this.lastAnySay = c.t;
        this.alerts[k]++;
        events.push({ type: 'alert', issue: k, say: ISSUES[k].say(this.tt) });
        break;
      }
    }
  }

  live(t) {
    const last = this.cycles[this.cycles.length - 1] || this.calibCycles[this.calibCycles.length - 1] || null;
    return {
      phase: this.phase,
      paused: !!this.paused,
      calibLeft: this.phase === 'calibrating' ? Math.max(0, Math.ceil((this.calibMs - (t - (this.t0 ?? t))) / 1000)) : 0,
      calibCycles: this.calibCycles.length,
      cadence: last?.cadence ?? null,
      last,
      active: this.active,
      goodPct: this.rideMs ? (this.goodMs / this.rideMs) * 100 : null,
      rideMs: this.rideMs,
      elapsed: this.runT0 != null ? t - this.runT0 : 0,
      base: this.base,
    };
  }

  summary() {
    const cyc = this.cycles;
    const third = Math.max(1, Math.floor(cyc.length / 3));
    const med = (arr, key) => median(arr.map((c) => c[key]));
    const part = (arr) => Object.fromEntries(Object.keys(CYCLE_METRICS).map((key) => [key, med(arr, key)]));
    const timeline = this.buckets.map((b) => {
      const avg = (k) => (b.sums[k + 'N'] ? b.sums[k] / b.sums[k + 'N'] : null);
      return { min: (b.i * BUCKET_MS) / 60000, goodPct: b.ms ? Math.round((b.goodMs / b.ms) * 100) : null, cadence: avg('cadence'), torso: avg('torso'), slide: avg('slide'), rock: avg('rock'), bounce: avg('bounce'), issues: b.issues };
    });
    const firstDrop = timeline.find((b, i) => i > 0 && b.goodPct != null && b.goodPct < 70);
    return {
      kind: 'ride',
      posture: this.posture,
      mode: this.mode,
      durationS: Math.round(this.rideMs / 1000),
      goodPct: this.rideMs ? Math.round((this.goodMs / this.rideMs) * 100) : 0,
      cycles: cyc.length,
      base: this.base ? { ...this.base, slide: 0 } : null,
      early: cyc.length >= 6 ? part(cyc.slice(0, third)) : null,
      late: cyc.length >= 6 ? part(cyc.slice(-third)) : null,
      alerts: this.alerts,
      totalAlerts: Object.values(this.alerts).reduce((s, v) => s + v, 0),
      issueCycles: Object.fromEntries(this.watch.map((k) => [k, cyc.filter((c) => c.flags.includes(k)).length])),
      watch: this.watch,
      timeline,
      firstDropMin: firstDrop ? firstDrop.min : null,
      heightKnown: this.heightGiven,
    };
  }
}
