// 자전거 세팅·지오메트리 항목 정의 (순수 데이터 → 테스트·AI 프롬프트에서도 사용)
// cat: 'adj' 조정 가능 · 'part' 부품 교체 · 'frame' 프레임 고정

export const CATS = {
  adj: { icon: '🎚️', label: '조정 가능', desc: '공구만 있으면 바로 바꿀 수 있어요', color: '#38bdf8' },
  part: { icon: '🔧', label: '부품 교체', desc: '부품을 바꿔야 달라져요', color: '#f59e0b' },
  frame: { icon: '🔒', label: '프레임 고정', desc: '프레임 사이즈로 정해져 바꿀 수 없어요', color: '#94a3b8' },
};

// 현재 세팅 (기록마다 저장)
export const SETUP_FIELDS = {
  saddleHeight: { label: '안장 높이', unit: 'mm', cat: 'adj', tip: '크랭크 중심(BB)에서 시트튜브 방향으로 안장 윗면 가운데까지 잽니다.' },
  setback: { label: '안장 세트백', unit: 'mm', cat: 'adj', tip: 'BB에서 수직으로 올린 선부터 안장 코끝까지의 가로 거리. 코끝이 BB보다 뒤에 있으면 +로 적어요.', note: '안장 레일 표시 범위 안에서만 옮길 수 있어요.' },
  saddleTilt: { label: '안장 각도', unit: '°', cat: 'adj', tip: '휴대폰 수평계 앱을 안장 위(앞뒤 방향)에 올려 측정. 코가 내려가면 −, 올라가면 +.' },
  barReach: { label: '안장~핸들 리치', unit: 'mm', cat: 'adj', tip: '안장 코끝에서 핸들바 중심(스템 클램프)까지의 수평 거리.', note: '스템·스페이서·안장 앞뒤로 달라지는 결과값이에요.' },
  barDrop: { label: '안장~핸들 드롭', unit: 'mm', cat: 'adj', tip: '바닥에서 안장 윗면 높이 − 바닥에서 핸들바 윗면 높이. 핸들이 낮으면 +.', note: '스페이서·스템 각도·안장 높이로 달라지는 결과값이에요.' },
  spacer: { label: '핸들 스페이서', unit: 'mm', cat: 'adj', tip: '헤드셋 위, 스템 아래에 끼운 스페이서 두께의 합.', note: '스티어러 튜브 길이 안에서만 올릴 수 있어요. 스템 위 스페이서를 아래로 옮기는 것만 가능해요.' },
  stem: { label: '스템 길이', unit: 'mm', cat: 'part', tip: '스티어러 중심에서 핸들바 중심까지. 보통 스템 옆면에 각인돼 있어요.' },
  stemAngle: { label: '스템 각도', unit: '°', cat: 'part', tip: '스템에 표시된 각도 (예: −6°). 뒤집어 달면 +6°가 돼요.', note: '뒤집어 달기(±)는 부품 교체 없이도 가능해요.' },
  crank: { label: '크랭크 길이', unit: 'mm', cat: 'part', tip: '크랭크 안쪽에 각인된 숫자 (예: 172.5).' },
  padHeight: { label: 'TT 패드 높이', unit: 'mm', cat: 'adj', tt: true, tip: '안장 윗면 높이 − 팔꿈치 패드 윗면 높이. 패드가 낮으면 +.', note: '클립온 패드 스페이서로 조정해요.' },
  padReach: { label: 'TT 패드 거리', unit: 'mm', cat: 'adj', tt: true, tip: '안장 코끝에서 팔꿈치 패드 중심까지의 수평 거리.', note: '클립온 패드 브래킷 구멍 위치로 조정해요.' },
};

// 프레임 지오메트리 (자전거마다 한 번)
export const GEO_FIELDS = {
  stack: { label: '스택', unit: 'mm', cat: 'frame', tip: 'BB 중심에서 헤드튜브 윗면까지의 수직 높이.' },
  reach: { label: '리치', unit: 'mm', cat: 'frame', tip: 'BB 중심에서 헤드튜브 윗면 중심까지의 수평 거리.' },
  seatAngle: { label: '시트 각도', unit: '°', cat: 'frame', tip: '시트튜브와 지면이 이루는 각도 (보통 72~75°).' },
  headAngle: { label: '헤드 각도', unit: '°', cat: 'frame', tip: '헤드튜브와 지면이 이루는 각도 (보통 71~74°).' },
  topTube: { label: '유효 탑튜브', unit: 'mm', cat: 'frame', tip: '헤드튜브 윗면에서 시트튜브 선까지의 수평 거리.' },
  headTube: { label: '헤드튜브 길이', unit: 'mm', cat: 'frame', tip: '헤드튜브 자체의 길이.' },
  seatTube: { label: '시트튜브 길이', unit: 'mm', cat: 'frame', tip: 'BB 중심에서 시트튜브 끝까지 (제조사마다 기준이 달라요).' },
  bbDrop: { label: 'BB 드롭', unit: 'mm', cat: 'frame', tip: '바퀴 축 높이에서 BB 중심이 내려간 거리.' },
  chainstay: { label: '체인스테이', unit: 'mm', cat: 'frame', tip: 'BB 중심에서 뒷바퀴 축까지.' },
  wheelbase: { label: '휠베이스', unit: 'mm', cat: 'frame', tip: '앞바퀴 축과 뒷바퀴 축 사이 거리.' },
  stemStock: { label: '기본 스템 길이', unit: 'mm', cat: 'part', tip: '이 사이즈에 기본으로 달려 나오는 스템 길이.' },
  crankStock: { label: '기본 크랭크 길이', unit: 'mm', cat: 'part', tip: '이 사이즈에 기본으로 달려 나오는 크랭크 길이.' },
};

export const isEmpty = (v) => v === '' || v == null || Number.isNaN(v);

export function visibleSetupKeys(posture, clipOn) {
  return Object.keys(SETUP_FIELDS).filter((k) => !SETUP_FIELDS[k].tt || posture === 'tt' || clipOn);
}

// AI 프롬프트용 글
export function setupLines(setup, posture, clipOn) {
  if (!setup) return [];
  const out = [];
  for (const k of visibleSetupKeys(posture, clipOn)) {
    const f = SETUP_FIELDS[k];
    if (isEmpty(setup[k])) continue;
    out.push(`- ${CATS[f.cat].icon} ${f.label}: ${setup[k]}${f.unit} [${CATS[f.cat].label}]${f.note ? ` (${f.note})` : ''}`);
  }
  if (setup.memo) out.push(`- 메모: ${setup.memo}`);
  return out;
}

export function geoLines(geo) {
  if (!geo) return [];
  return Object.entries(GEO_FIELDS).filter(([k]) => !isEmpty(geo[k])).map(([k, f]) => `- ${f.label}: ${geo[k]}${f.unit} [${CATS[f.cat].label}]`);
}
