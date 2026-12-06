// 촬영 진행: 자리 맞추기 → 카운트다운 → 녹화(관절 좌표 + 장면 이미지) → 완료
import { detect } from './pose.js';
import { drawSkeleton, tag } from './draw.js';
import { SIDE_IDX, angleAt, torsoAngle, sidePoints } from './analysis.js';
import { say } from './media.js';

export function frameSide(lm) {
  let l = 0, r = 0;
  for (const k of Object.keys(SIDE_IDX.left)) { l += lm[SIDE_IDX.left[k]].v; r += lm[SIDE_IDX.right[k]].v; }
  return r >= l ? 'right' : 'left';
}

// 전신이 제대로 보이는지 확인하고 안내 문구를 만든다
export function checkAlign(lm, W, H) {
  if (!lm) return { ok: false, msg: '몸이 보이지 않아요. 자전거 옆에서 전신이 보이게 해 주세요.' };
  if (H > W * 1.05) return { ok: false, msg: '폰을 가로로 돌려 주세요.' };
  const side = frameSide(lm);
  const p = sidePoints(lm, side);
  const mx = W * 0.02, my = H * 0.02;
  const inside = (q) => q.v > 0.5 && q.x > mx && q.x < W - mx && q.y > my && q.y < H - my;
  if (!inside(p.ankle) || !inside(p.toe) || !inside(p.heel)) {
    if (p.ankle.y > H * 0.9 || p.toe.y > H * 0.9 || p.ankle.v < 0.5) return { ok: false, side, msg: '발이 화면 아래로 잘려요. 카메라를 조금 뒤로 빼 주세요.' };
  }
  if (!inside(p.shoulder) || p.ear.y < my) return { ok: false, side, msg: '머리나 어깨가 잘려요. 카메라를 조금 뒤로 빼 주세요.' };
  for (const q of [p.hip, p.knee, p.ankle, p.toe, p.shoulder]) {
    if (q.x < mx || q.x > W - mx) return { ok: false, side, msg: '몸이 화면 옆으로 벗어나요. 카메라를 가운데로 맞춰 주세요.' };
  }
  if (!['hip', 'knee', 'ankle', 'shoulder'].every((k) => inside(p[k]))) return { ok: false, side, msg: '엉덩이·무릎·발목이 잘 보이게 해 주세요. 조명을 밝게 하면 좋아요.' };
  const top = Math.min(p.ear.y, p.shoulder.y), bottom = Math.max(p.toe.y, p.heel.y, p.ankle.y);
  if (bottom - top < H * 0.45) return { ok: false, side, msg: '몸이 너무 작게 보여요. 카메라를 조금 더 가까이 두세요.' };
  return { ok: true, side, msg: '좋아요! 전신이 잘 보여요.' };
}

export function liveNumbers(lm, side) {
  const p = sidePoints(lm, side);
  return {
    knee: p.knee.v > 0.5 ? angleAt(p.hip, p.knee, p.ankle) : null,
    torso: p.shoulder.v > 0.5 ? torsoAngle(p.hip, p.shoulder) : null,
    hip: p.shoulder.v > 0.5 ? angleAt(p.shoulder, p.hip, p.knee) : null,
    elbow: p.elbow.v > 0.4 ? angleAt(p.shoulder, p.elbow, p.wrist) : null,
  };
}

// requestVideoFrameCallback이 있으면 프레임마다, 없으면 화면 갱신마다
export function frameLoop(video, fn) {
  let stop = false;
  const useRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  const step = (now, meta) => {
    if (stop) return;
    fn(meta?.mediaTime != null ? meta.mediaTime * 1000 : null);
    useRVFC ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  };
  useRVFC ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  return () => { stop = true; };
}

export class Capture {
  /**
   * @param {object} o video, canvas, landmarker, source('camera'|'file'), seconds, onState, onProgress
   */
  constructor(o) {
    Object.assign(this, o);
    this.state = 'idle';
    this.frames = [];
    this.images = [];
    this.okSince = 0;
    this.lastImgAt = -1e9;
    this.snap = document.createElement('canvas');
  }

  setState(s, info = {}) {
    this.state = s;
    this.onState?.(s, info);
  }

  start() {
    const v = this.video;
    this.W = v.videoWidth; this.H = v.videoHeight;
    this.canvas.width = this.W; this.canvas.height = this.H;
    const sw = Math.min(960, this.W);
    this.scale = sw / this.W;
    this.snap.width = sw; this.snap.height = Math.round(this.H * this.scale);

    if (this.source === 'file') {
      v.currentTime = 0;
      v.play();
      v.onended = () => this.finish();
      this.beginRecord();
    } else {
      this.setState('aligning', { msg: '자세 인식 중…' });
      say('촬영 준비를 시작할게요. 자전거에 올라 평소처럼 페달을 돌려 주세요.', { force: true });
    }
    this.stopLoop = frameLoop(v, (mediaT) => this.onFrame(mediaT));
  }

  onFrame(mediaT) {
    const v = this.video;
    if (v.readyState < 2) return;
    let lm = null;
    try { lm = detect(this.landmarker, v); } catch (e) { console.warn(e); }
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.W, this.H);
    const align = checkAlign(lm, this.W, this.H);
    const side = align.side || 'right';
    if (lm) {
      drawSkeleton(ctx, lm, side, { width: Math.max(4, this.W / 220), color: align.ok ? '#22c55e' : '#38bdf8' });
      const n = liveNumbers(lm, side);
      const p = sidePoints(lm, side);
      const f = Math.round(this.W / 32);
      if (n.knee != null) tag(ctx, `무릎 ${Math.round(n.knee)}°`, p.knee.x, p.knee.y - f * 1.6, '#facc15', f);
      if (n.torso != null) tag(ctx, `상체 ${Math.round(n.torso)}°`, (p.hip.x + p.shoulder.x) / 2, (p.hip.y + p.shoulder.y) / 2 - f * 1.6, '#facc15', f);
    }
    const now = performance.now();

    if (this.state === 'aligning') {
      this.onState?.('aligning', { msg: align.msg, ok: align.ok });
      if (align.ok) {
        if (!this.okSince) this.okSince = now;
        if (now - this.okSince > 1500) this.countdown();
      } else {
        this.okSince = 0;
        say(align.msg);
      }
    } else if (this.state === 'recording') {
      const t = this.source === 'file' && mediaT != null ? mediaT : now;
      const frame = { t, lm, img: null };
      if (lm && now - this.lastImgAt >= 50) {
        this.lastImgAt = now;
        const c = this.snap.getContext('2d');
        c.drawImage(v, 0, 0, this.snap.width, this.snap.height);
        frame.img = this.images.length;
        this.images.push(new Promise((res) => this.snap.toBlob(res, 'image/jpeg', 0.82)));
      }
      this.frames.push(frame);
      const elapsed = this.source === 'file' ? v.currentTime : (now - this.recStart) / 1000;
      const total = this.source === 'file' ? Math.min(v.duration || 60, 60) : this.seconds;
      this.onProgress?.(Math.min(1, elapsed / total), Math.max(0, Math.ceil(total - elapsed)));
      if (this.source !== 'file') {
        const left = total - elapsed;
        if (left <= 10 && total >= 15 && !this.said10) { this.said10 = true; say('10초 남았어요.', { force: true }); }
      }
      if (elapsed >= total) this.finish();
    }
  }

  countdown() {
    this.setState('countdown', { n: 3 });
    say('좋아요. 3초 후 촬영을 시작합니다. 평소처럼 페달을 돌려 주세요.', { force: true });
    let n = 3;
    this.cdTimer = setInterval(() => {
      n--;
      if (n > 0) this.onState?.('countdown', { n });
      else { clearInterval(this.cdTimer); this.beginRecord(); }
    }, 1000);
  }

  // 자리 맞추기를 건너뛰고 바로 시작
  forceStart() {
    if (this.state === 'aligning') this.countdown();
  }

  beginRecord() {
    this.recStart = performance.now();
    this.setState('recording');
    if (this.source !== 'file') say('촬영 시작!', { force: true });
  }

  async finish() {
    if (this.state === 'done' || this.state === 'processing') return;
    this.setState('processing');
    this.stopLoop?.();
    this.video.pause();
    if (this.source !== 'file') say('촬영 완료! 분석을 시작할게요.', { force: true });
    const blobs = await Promise.all(this.images);
    this.setState('done');
    this.onDone?.({ frames: this.frames, images: blobs, W: this.W, H: this.H, scale: this.scale });
  }

  cancel() {
    clearInterval(this.cdTimer);
    this.stopLoop?.();
    this.state = 'cancelled';
    if (this.video) this.video.onended = null;
  }
}
