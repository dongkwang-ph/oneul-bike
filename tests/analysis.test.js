// 실행: node tests/analysis.test.js
import { analyzeFrames } from '../js/analysis.js';
import { simulateSaddle, recommendSaddle, barPosition, barChanges } from '../js/sim.js';
import { setupLines } from '../js/fields.js';
import { statusOf } from '../js/references.js';
import { makeFrames } from './synthetic.js';

let fail = 0;
function check(name, cond, info = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!cond) fail++;
}
const maxOf = (a) => Math.max(...a), minOf = (a) => Math.min(...a);

for (const cfg of [
  { rpm: 90, fwd: 1 },
  { rpm: 60, fwd: -1, bbDropCm: 70 },
  { rpm: 110, fwd: 1, fps: 30, noisePx: 3, torsoDeg: 15, bounceCm: 2.5 },
]) {
  const { frames, truth } = makeFrames(cfg);
  const r = analyzeFrames(frames, { heightCm: 175 });
  const label = `[rpm ${cfg.rpm}, 방향 ${cfg.fwd}]`;
  check(`${label} 분석 성공`, r.ok, r.error || '');
  if (!r.ok) continue;
  const tKnee = maxOf(truth.knee), tFlex = minOf(truth.knee), tHip = minOf(truth.hip);
  check(`${label} 케이던스`, Math.abs(r.cadence - cfg.rpm) <= 2, `${r.cadence} vs ${cfg.rpm}`);
  check(`${label} 측면 선택`, r.side === (cfg.fwd > 0 ? 'right' : 'left'), r.side);
  check(`${label} 무릎 최대 폄`, Math.abs(r.metrics.kneeExt.value - tKnee) < 2, `${r.metrics.kneeExt.value.toFixed(1)} vs ${tKnee.toFixed(1)}`);
  check(`${label} 무릎 최대 굽힘`, Math.abs(r.metrics.kneeFlex.value - tFlex) < 2, `${r.metrics.kneeFlex.value.toFixed(1)} vs ${tFlex.toFixed(1)}`);
  check(`${label} 고관절 최소`, Math.abs(r.metrics.hipClosed.value - tHip) < 2.5, `${r.metrics.hipClosed.value.toFixed(1)} vs ${tHip.toFixed(1)}`);
  check(`${label} 상체 기울기`, Math.abs(r.metrics.torso.value - (cfg.torsoDeg ?? 40)) < 2, r.metrics.torso.value.toFixed(1));
  const bounce = cfg.bounceCm ?? 1;
  check(`${label} 골반 흔들림`, Math.abs(r.metrics.hipBounce.value - bounce) < 0.6, `${r.metrics.hipBounce.value.toFixed(2)}cm vs ${bounce}`);
  check(`${label} 회전 수`, r.cycles >= 30 * (cfg.rpm / 90) * 0.8 - 5, `${r.cycles}회`);
  check(`${label} 키프레임`, ['bdc', 'tdc', 'three'].every((k) => Number.isInteger(r.keyframes[k])));
  check(`${label} 궤적`, r.trajectory.length > 100, `${r.trajectory.length}점`);
}

// 데이터가 부족할 때
const short = analyzeFrames(makeFrames({ seconds: 0.5 }).frames, {});
check('짧은 영상은 친절한 오류', !short.ok && typeof short.error === 'string', short.error);

// 시뮬레이션
const base = { thighCm: 42.9, shankCm: 43, kneeExt: 140, kneeFlex: 68 };
const up = simulateSaddle(base, 10);
check('안장 10mm 올리면 무릎 더 펴짐', up.kneeExt > 140 && up.kneeExt < 150, up.kneeExt.toFixed(1));
const rec = recommendSaddle(base, 145);
const after = simulateSaddle(base, rec);
check('추천값 적용 시 목표 근처', Math.abs(after.kneeExt - 145) < 1, `${rec}mm → ${after.kneeExt.toFixed(1)}`);

// 핸들 위치
const geo = { stack: 550, reach: 385, headAngle: 73 };
const bp = barPosition(geo, { stem: 100, spacer: 20, stemAngle: -6 });
check('핸들 위치 계산', bp && bp.x > 450 && bp.x < 490 && bp.y > 600 && bp.y < 640, bp && `${bp.x.toFixed(0)}/${bp.y.toFixed(0)}`);
const bc = barChanges(geo, { stem: 100, spacer: 20, stemAngle: -6 });
const shorter = bc.cases[0];
check('스템 10mm 짧게 → 핸들 약 10mm 뒤로', shorter.dx <= -9 && shorter.dx >= -10, `${shorter.dx}/${shorter.dy}`);
const flip = bc.cases[4];
check('스템 뒤집기 → 핸들 위로', flip.dy > 10, `${flip.dy}mm`);
check('지오메트리 없으면 계산 안 함', barPosition({}, { stem: 100 }) === null);
check('세팅 분류 글', setupLines({ saddleHeight: 720, padHeight: 50, memo: 'x' }, 'road_comfort', false).length === 2);

check('기준 판정 good', statusOf('road_comfort', 'kneeExt', 145).status === 'good');
check('기준 판정 caution', statusOf('road_comfort', 'kneeExt', 137).status === 'caution');
check('기준 판정 warn', statusOf('road_comfort', 'kneeExt', 130).status === 'warn');

console.log(fail ? `\n${fail}개 실패` : '\n모두 통과');
process.exit(fail ? 1 : 0);
