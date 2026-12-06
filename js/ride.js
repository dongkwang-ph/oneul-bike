// 라이딩 자세 점검 실행: 카메라 프레임 → 자세 인식 → RideAnalyzer → 화면·음성
import { detect } from './pose.js';
import { drawSkeleton } from './draw.js';
import { frameSide, frameLoop } from './capture.js';
import { say } from './media.js';
import { RideAnalyzer } from './ridecore.js';

export class RideCheck {
  /**
   * o: video, canvas, landmarker, posture, mode, heightCm, minutes, saver(절약 모드), onUpdate, onDone
   */
  constructor(o) {
    Object.assign(this, o);
    this.an = new RideAnalyzer({ posture: o.posture, mode: o.mode, heightCm: o.heightCm });
    this.gap = o.saver ? 66 : 0; // 절약 모드: 초당 약 15번만 인식
    this.lastRun = 0;
  }

  start() {
    const v = this.video;
    this.W = v.videoWidth; this.H = v.videoHeight;
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.startT = performance.now();
    say('평소 좋은 자세로 편하게 페달을 돌려 주세요. 처음 15초 자세를 기준으로 삼을게요.', { force: true });
    this.stopLoop = frameLoop(v, () => this.onFrame());
  }

  onFrame() {
    const now = performance.now();
    if (now - this.lastRun < this.gap) return;
    this.lastRun = now;
    let lm = null;
    try { lm = detect(this.landmarker, this.video); } catch { /* 무시 */ }
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.W, this.H);
    const r = this.an.add(now, lm);
    for (const e of r.events) if (e.say) say(e.say, { force: true });
    const live = this.an.live(now);
    if (lm) {
      const color = live.phase === 'calibrating' ? '#38bdf8' : live.active.length ? '#ef4444' : '#22c55e';
      drawSkeleton(ctx, lm, frameSide(lm), { width: Math.max(4, this.W / 220), color });
    }
    const total = this.minutes ? this.minutes * 60000 : null;
    this.onUpdate?.({ ...live, missing: !!r.missing, left: total ? Math.max(0, total - live.elapsed) : null });
    if (total && live.phase === 'running' && live.elapsed >= total) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.stopLoop?.();
    say('점검이 끝났어요. 수고하셨어요!', { force: true });
    this.onDone?.(this.an.summary());
  }

  cancel() {
    this.done = true;
    this.stopLoop?.();
  }
}
