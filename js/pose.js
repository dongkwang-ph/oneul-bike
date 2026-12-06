// MediaPipe 자세 인식 (폰 안에서 실행, 영상은 외부로 나가지 않음)
import { FilesetResolver, PoseLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const MODELS = {
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
  heavy: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task',
};

let cache = { key: null, p: null };
let lastTs = 0;

async function create(quality, delegate) {
  const fileset = await FilesetResolver.forVisionTasks(WASM);
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODELS[quality] || MODELS.full, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

export function loadPose(quality = 'full') {
  if (cache.key === quality && cache.p) return cache.p;
  cache = {
    key: quality,
    p: create(quality, 'GPU').catch(() => create(quality, 'CPU')),
  };
  cache.p.catch(() => { cache = { key: null, p: null }; });
  return cache.p;
}

// 영상 프레임 하나에서 관절 33개를 픽셀 좌표로 반환. 사람이 없으면 null
export function detect(landmarker, video) {
  const W = video.videoWidth, H = video.videoHeight;
  if (!W || !H) return null;
  const ts = Math.max(performance.now(), lastTs + 1);
  lastTs = ts;
  const res = landmarker.detectForVideo(video, ts);
  const lm = res.landmarks?.[0];
  if (!lm) return null;
  return lm.map((p) => ({ x: p.x * W, y: p.y * H, v: p.visibility ?? 0 }));
}
