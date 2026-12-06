// 에어로 자세 유지 연습: 실시간으로 상체·머리 높이를 보고 음성으로 알려준다
import { detect } from './pose.js';
import { drawSkeleton } from './draw.js';
import { sidePoints, torsoAngle, dist } from './analysis.js';
import { frameSide, frameLoop } from './capture.js';
import { say } from './media.js';

export function headHeight(p) {
  if (p.ear.v < 0.4 || p.shoulder.v < 0.5) return null;
  return ((p.shoulder.y - p.ear.y) / dist(p.hip, p.shoulder)) * 100;
}

export class AeroPractice {
  /**
   * o: video, canvas, landmarker, target: { mode:'calibrate'|'fixed', torsoMax, headMax }, minutes, onUpdate, onDone
   */
  constructor(o) {
    Object.assign(this, o);
    this.ema = { torso: null, head: null };
    this.stats = { inMs: 0, totalMs: 0, alerts: 0, torsoSum: 0, headSum: 0, n: 0, hn: 0 };
    this.calib = [];
    this.outSince = 0;
    this.lastAlert = 0;
  }

  start() {
    const v = this.video;
    this.W = v.videoWidth; this.H = v.videoHeight;
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.t0 = performance.now();
    this.last = this.t0;
    this.phase = this.target.mode === 'calibrate' ? 'calibrating' : 'running';
    if (this.phase === 'calibrating') say('가장 좋은 에어로 자세를 5초 동안 유지해 주세요. 이 자세를 기준으로 삼을게요.', { force: true });
    else say('에어로 자세 연습을 시작합니다.', { force: true });
    this.stopLoop = frameLoop(v, () => this.onFrame());
  }

  onFrame() {
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;
    let lm = null;
    try { lm = detect(this.landmarker, this.video); } catch { /* 무시 */ }
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.W, this.H);
    if (!lm) { this.onUpdate?.({ phase: this.phase, missing: true }); return; }
    const side = frameSide(lm);
    const p = sidePoints(lm, side);
    if (p.hip.v < 0.5 || p.shoulder.v < 0.5) { this.onUpdate?.({ phase: this.phase, missing: true }); return; }

    const torso = torsoAngle(p.hip, p.shoulder);
    const head = headHeight(p);
    const a = 0.25;
    this.ema.torso = this.ema.torso == null ? torso : this.ema.torso + a * (torso - this.ema.torso);
    if (head != null) this.ema.head = this.ema.head == null ? head : this.ema.head + a * (head - this.ema.head);

    if (this.phase === 'calibrating') {
      this.calib.push({ torso, head });
      drawSkeleton(ctx, lm, side, { width: Math.max(4, this.W / 220), color: '#38bdf8' });
      const left = 5000 - (now - this.t0);
      this.onUpdate?.({ phase: 'calibrating', left: Math.ceil(left / 1000), torso: this.ema.torso, head: this.ema.head });
      if (left <= 0) {
        const med = (arr) => { const s = arr.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
        const bt = med(this.calib.map((c) => c.torso)), bh = med(this.calib.map((c) => c.head));
        this.target = { ...this.target, torsoMax: bt + 5, headMax: bh != null ? bh + 12 : null, baseTorso: bt, baseHead: bh };
        this.phase = 'running';
        this.t0 = now;
        say('기준 자세를 저장했어요. 연습을 시작합니다.', { force: true });
      }
      return;
    }

    const torsoOk = this.ema.torso <= this.target.torsoMax;
    const headOk = this.target.headMax == null || this.ema.head == null || this.ema.head <= this.target.headMax;
    const inPos = torsoOk && headOk;
    drawSkeleton(ctx, lm, side, { width: Math.max(4, this.W / 220), color: inPos ? '#22c55e' : '#ef4444' });

    this.stats.totalMs += dt;
    if (inPos) this.stats.inMs += dt;
    this.stats.torsoSum += this.ema.torso; this.stats.n++;
    if (this.ema.head != null) { this.stats.headSum += this.ema.head; this.stats.hn++; }

    if (!inPos) {
      if (!this.outSince) this.outSince = now;
      if (now - this.outSince > 2000 && now - this.lastAlert > 8000) {
        this.lastAlert = now;
        this.stats.alerts++;
        say(!torsoOk ? '상체가 들렸어요. 낮춰 주세요.' : '머리가 들렸어요. 머리를 낮춰 주세요.', { force: true });
      }
    } else {
      this.outSince = 0;
    }

    const elapsed = now - this.t0;
    const total = this.minutes ? this.minutes * 60000 : null;
    this.onUpdate?.({
      phase: 'running', torso: this.ema.torso, head: this.ema.head, inPos, torsoOk, headOk,
      pct: this.stats.totalMs ? (this.stats.inMs / this.stats.totalMs) * 100 : 0,
      elapsed, left: total ? Math.max(0, total - elapsed) : null, target: this.target,
    });
    if (total && elapsed >= total) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.stopLoop?.();
    say('연습이 끝났어요. 수고하셨어요!', { force: true });
    const s = this.stats;
    this.onDone?.({
      durationS: Math.round(s.totalMs / 1000),
      inPct: s.totalMs ? Math.round((s.inMs / s.totalMs) * 100) : 0,
      torsoAvg: s.n ? s.torsoSum / s.n : null,
      headAvg: s.hn ? s.headSum / s.hn : null,
      alerts: s.alerts,
      target: this.target,
    });
  }

  cancel() {
    this.done = true;
    this.stopLoop?.();
  }
}
