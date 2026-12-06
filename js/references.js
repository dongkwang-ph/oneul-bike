// 자세 유형과 측정 항목별 일반 기준 범위.
// 각도는 모두 관절 안쪽 각도(완전히 펴면 180°) 기준이다.
// 사람마다 유연성·체형이 달라 "일반적인 참고 범위"이며 절대 기준이 아니다.

export const POSTURES = {
  road_comfort: { label: '로드 · 편안함', short: '로드 편안', desc: '후드를 잡고 편하게 타는 자세' },
  road_aggressive: { label: '로드 · 공격적', short: '로드 공격', desc: '드롭바·낮은 레이스 자세' },
  tt: { label: 'TT바 (에어로)', short: 'TT', desc: '팔꿈치 패드에 올린 에어로 자세' },
};

export const TAGS = {
  normal: '일반',
  early: '운동 초반',
  late: '운동 후반 (피로)',
};

// unit: '°' | 'cm' | '%' | 'rpm'
export const METRICS = {
  kneeExt: {
    label: '무릎 각도 · 최대 폄 (6시)',
    unit: '°',
    desc: '페달이 맨 아래일 때 무릎이 펴진 정도. 안장 높이와 가장 관련이 큽니다.',
    low: '무릎이 덜 펴짐 → 안장이 낮을 가능성',
    high: '무릎이 너무 펴짐 → 안장이 높을 가능성',
  },
  kneeFlex: {
    label: '무릎 각도 · 최대 굽힘 (12시)',
    unit: '°',
    desc: '페달이 맨 위일 때 무릎이 접힌 정도.',
    low: '무릎이 많이 접힘 → 안장이 낮거나 크랭크가 길 가능성',
    high: '무릎이 덜 접힘 → 안장이 높을 가능성',
  },
  hipClosed: {
    label: '고관절 각도 · 가장 접힐 때',
    unit: '°',
    desc: '페달이 위에 있을 때 몸통과 허벅지 사이 각도. 너무 작으면 힘을 쓰기 어렵고 호흡이 답답합니다.',
    low: '고관절이 너무 접힘 → 핸들/패드가 낮거나 멀 가능성',
    high: '고관절이 많이 열림 → 더 낮은 자세도 가능',
  },
  torso: {
    label: '상체 기울기 (수평 기준)',
    unit: '°',
    desc: '엉덩이-어깨 선이 수평과 이루는 각도. 작을수록 낮고 공기저항이 적은 자세입니다.',
    low: '상체가 매우 낮음',
    high: '상체가 높음 (공기저항 증가)',
  },
  elbow: {
    label: '팔꿈치 각도',
    unit: '°',
    desc: '로드: 살짝 굽힌 정도가 좋고, TT: 패드 위 약 90°가 일반적입니다.',
    low: '팔꿈치가 많이 굽음',
    high: '팔꿈치가 거의 펴짐 (충격이 상체로 전달)',
  },
  shoulder: {
    label: '어깨 각도 (위팔-몸통)',
    unit: '°',
    desc: '위팔과 몸통 사이 각도. 리치(핸들까지 거리)와 관련됩니다.',
    low: '리치가 짧을 가능성',
    high: '리치가 길 가능성 (팔을 뻗음)',
  },
  ankle: {
    label: '발목 각도 (6시, 참고)',
    unit: '°',
    desc: '무릎-발목-발끝 각도. 카메라로 정확히 재기 어려워 참고용입니다.',
    low: '발뒤꿈치가 떨어짐 (토우 다운 적음)',
    high: '발끝이 많이 내려감 → 안장이 높으면 발끝으로 보상할 수 있음',
  },
  kops: {
    label: '무릎-페달 앞뒤 위치 (3시)',
    unit: 'cm',
    desc: '페달이 3시일 때 무릎이 발 앞꿈치보다 앞(+) 또는 뒤(-)에 있는 거리. 안장 앞뒤 위치의 참고값입니다.',
    low: '무릎이 페달보다 뒤 → 안장이 뒤에 있을 가능성',
    high: '무릎이 페달보다 앞 → 안장이 앞에 있을 가능성',
  },
  hipBounce: {
    label: '골반 상하 흔들림',
    unit: 'cm',
    desc: '페달 한 바퀴 동안 엉덩이가 위아래로 움직인 폭. 크면 안장이 높거나 안장 위에서 흔들린다는 신호입니다.',
    low: '',
    high: '골반이 들썩임 → 안장이 높거나 케이던스가 과할 가능성',
  },
  headHeight: {
    label: '머리 높이 (어깨 대비)',
    unit: '%',
    desc: '어깨 위로 머리가 올라온 정도(몸통 길이 대비). TT에서는 낮을수록 공기저항이 줄어듭니다.',
    low: '머리가 매우 낮음 (시야 확인 필요)',
    high: '머리가 높게 들림',
  },
};

// 자세 유형별 기준 범위 [최소, 최대]. 없는 항목은 참고값으로만 표시.
export const RANGES = {
  road_comfort: {
    kneeExt: [140, 150], kneeFlex: [65, 78], hipClosed: [48, 62], torso: [40, 55],
    elbow: [145, 170], shoulder: [75, 95], ankle: [95, 125], kops: [-2, 2], hipBounce: [0, 1.5],
  },
  road_aggressive: {
    kneeExt: [140, 150], kneeFlex: [65, 78], hipClosed: [42, 55], torso: [28, 42],
    elbow: [140, 165], shoulder: [80, 100], ankle: [95, 125], kops: [-2, 2], hipBounce: [0, 1.5],
  },
  tt: {
    kneeExt: [140, 150], kneeFlex: [65, 78], hipClosed: [40, 52], torso: [8, 25],
    elbow: [80, 110], shoulder: [80, 105], ankle: [95, 125], kops: [-1, 4], hipBounce: [0, 1.5],
    headHeight: [0, 35],
  },
};

const TOL = { '°': 4, cm: 1, '%': 10, rpm: 0 };

// 'good' | 'caution' | 'warn' | 'info'
export function statusOf(posture, key, value) {
  const range = RANGES[posture]?.[key];
  if (value == null || Number.isNaN(value) || !range) return { status: 'info', dir: 0 };
  const [lo, hi] = range;
  const tol = TOL[METRICS[key].unit] ?? 3;
  if (value >= lo && value <= hi) return { status: 'good', dir: 0 };
  const off = value < lo ? lo - value : value - hi;
  const dir = value < lo ? -1 : 1;
  return { status: off <= tol ? 'caution' : 'warn', dir };
}

export const STATUS_LABEL = { good: '좋음', caution: '주의', warn: '조정 필요', info: '참고' };
export const STATUS_COLOR = { good: '#22c55e', caution: '#f59e0b', warn: '#ef4444', info: '#94a3b8' };
