// 카메라·동영상 파일·화면 켜짐 유지·음성 안내

export async function listCameras() {
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    return devs.filter((d) => d.kind === 'videoinput');
  } catch {
    return [];
  }
}

export async function openCamera(video, cameraId) {
  const size = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
  const video_ = cameraId ? { deviceId: { exact: cameraId }, ...size } : { facingMode: { ideal: 'environment' }, ...size };
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: video_ });
  } catch (e) {
    if (cameraId) stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...size } });
    else throw e;
  }
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return stream;
}

export function stopStream(stream) {
  stream?.getTracks().forEach((t) => t.stop());
}

export async function openFile(video, file) {
  video.srcObject = null;
  video.src = URL.createObjectURL(file);
  video.muted = true;
  video.playsInline = true;
  await new Promise((res, rej) => {
    video.onloadedmetadata = res;
    video.onerror = () => rej(new Error('이 동영상 파일을 열 수 없어요.'));
  });
}

// ---- 화면 켜짐 유지 ----
let lock = null;
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) {
      lock = await navigator.wakeLock.request('screen');
    } else if (!on && lock) {
      await lock.release();
      lock = null;
    }
  } catch { /* 지원 안 하면 무시 */ }
}
document.addEventListener('visibilitychange', () => {
  if (lock && document.visibilityState === 'visible') keepAwake(true);
});

// ---- 음성 안내 ----
let voiceOn = true;
let lastSaid = { text: '', at: 0 };
export function setVoice(on) { voiceOn = on; }

export function say(text, { force = false, minGap = 3500 } = {}) {
  if (!voiceOn || !('speechSynthesis' in window)) return;
  const now = Date.now();
  if (!force && text === lastSaid.text && now - lastSaid.at < 8000) return;
  if (!force && now - lastSaid.at < minGap) return;
  lastSaid = { text, at: now };
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  u.rate = 1.05;
  const ko = speechSynthesis.getVoices().find((v) => v.lang?.startsWith('ko'));
  if (ko) u.voice = ko;
  if (force) speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// 사용자 터치 시점에 한 번 호출해야 안드로이드에서 음성이 나온다
export function unlockVoice() {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}
