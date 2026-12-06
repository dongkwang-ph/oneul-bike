// 실행: node tests/ride.test.js
import { RideAnalyzer, issuesFor } from '../js/ridecore.js';
import { shoeChanges, isReplaceDue, cleatLabel, monthsSince } from '../js/cleat.js';
import { makeFrames } from './synthetic.js';

let fail = 0;
function check(name, cond, info = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!cond) fail++;
}

// 구간을 이어 붙여 한 번의 라이딩처럼 만든다
function ride(segments, opts) {
  const an = new RideAnalyzer(opts);
  const events = [];
  let t0 = 0, seed = 1;
  for (const seg of segments) {
    const { frames } = makeFrames({ fps: 15, rpm: 90, noisePx: 1.5, ...seg, t0, seed: seed++ });
    for (const f of frames) events.push(...an.add(f.t, f.lm).events);
    t0 += seg.seconds * 1000;
  }
  return { an, events, sum: an.summary() };
}

// 1) 좋은 자세 그대로 → 알림 없음
{
  const { an, events, sum } = ride([{ seconds: 90 }], { posture: 'road_comfort', heightCm: 175 });
  check('기준 자세 저장', !!an.base && events.some((e) => e.type === 'calibrated'));
  check('케이던스', Math.abs(an.base.cadence - 90) < 3, an.base.cadence?.toFixed(1));
  check('골반 흔들림 cm', Math.abs(an.base.bounce - 1) < 0.6, an.base.bounce?.toFixed(2));
  check('상체 각도', Math.abs(an.base.torso - 40) < 2, an.base.torso?.toFixed(1));
  check('알림 없음', sum.totalAlerts === 0, JSON.stringify(sum.alerts));
  check('좋은 자세 비율 높음', sum.goodPct >= 95, sum.goodPct + '%');
  check('30초 기록', sum.timeline.length >= 2, sum.timeline.length + '칸');
}

// 2) 후반에 상체가 올라오고 엉덩이가 앞으로 밀림
{
  const { sum, events } = ride([{ seconds: 40 }, { seconds: 50, torsoDeg: 52, hipDxCm: 4 }], { posture: 'road_comfort', heightCm: 175 });
  check('상체 들림 감지', sum.alerts.torso >= 1, JSON.stringify(sum.alerts));
  check('엉덩이 앞으로 밀림 감지', sum.alerts.slideF >= 1);
  check('음성 문구', events.some((e) => e.type === 'alert' && /상체/.test(e.say)));
  check('후반 상체 각도 커짐', sum.late.torso - sum.early.torso > 8, `${sum.early.torso.toFixed(0)} → ${sum.late.torso.toFixed(0)}`);
  check('엉덩이 위치 +4cm 근처', Math.abs(sum.late.slide - 4) < 1, sum.late.slide.toFixed(1));
  check('무너진 시점 찾기', sum.firstDropMin != null, String(sum.firstDropMin));
}

// 3) 골반이 크게 튐
{
  const { sum } = ride([{ seconds: 40 }, { seconds: 40, bounceCm: 4 }], { posture: 'road_comfort', heightCm: 175 });
  check('골반 튐 감지', sum.alerts.bounce >= 1, JSON.stringify(sum.alerts));
}

// 4) TT: 일반 기준(상체 25°)이면 40° 자세는 들림
{
  const { sum } = ride([{ seconds: 40, torsoDeg: 40 }], { posture: 'tt', heightCm: 175, mode: 'fixed' });
  check('TT 고정 기준 상체 들림', sum.alerts.torso >= 1);
  check('TT는 머리 보고 팔꿈치 안 봄', issuesFor('tt').includes('head') && !issuesFor('tt').includes('elbow'));
}

// 5) 왼쪽에서 찍어도
{
  const { an } = ride([{ seconds: 40, fwd: -1, rpm: 70 }], { posture: 'road_comfort', heightCm: 175 });
  check('왼쪽 촬영 케이던스', an.base && Math.abs(an.base.cadence - 70) < 3, an.base?.cadence?.toFixed(1));
}

// 클릿
const a = { pedal: 'look', float: 'grey', left: { fore: 2 }, right: {}, installedAt: '2026-01-01' };
const b = { ...a, float: 'red', left: { fore: 4 }, installedAt: '2026-01-01' };
const ch = shoeChanges(a, b);
check('클릿 변경 글', ch.some((x) => x.includes('회색 4.5°') && x.includes('빨강 9°')) && ch.some((x) => x.includes('왼발 앞뒤 2 → 4mm')), ch.join(' | '));
check('처음 등록', shoeChanges(null, b)[0] === '처음 등록');
check('교체 알림', isReplaceDue({ installedAt: '2025-01-01', replaceMonths: 12 }, Date.parse('2026-12-06')) && !isReplaceDue({ installedAt: '2026-06-01', replaceMonths: 12 }, Date.parse('2026-12-06')));
check('클릿 이름', cleatLabel(a) === '룩 Keo 회색 4.5°', cleatLabel(a));
check('경과 개월', Math.round(monthsSince('2026-06-06', Date.parse('2026-12-06'))) === 6);

console.log(fail ? `\n${fail}개 실패` : '\n모두 통과');
process.exit(fail ? 1 : 0);
