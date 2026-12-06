// 클릿: 페달 종류, 불편한 곳별 조언, 장착 가이드, 신발 바닥 그림 (DOM 없이 문자열만 만든다)

export const PEDALS = {
  look: {
    label: '룩 Keo',
    floats: [
      { key: 'black', label: '검정', deg: 0, color: '#111827', desc: '고정 (움직임 없음) · 피팅이 끝난 숙련자용' },
      { key: 'grey', label: '회색', deg: 4.5, color: '#9ca3af', desc: '가장 많이 씀 · 안정감과 무릎 여유의 균형' },
      { key: 'red', label: '빨강', deg: 9, color: '#ef4444', desc: '여유가 큼 · 무릎이 예민하거나 처음 쓸 때' },
    ],
    notes: [
      '클릿 나사는 3개예요. 클릿 가운데 표시선이 페달 축 위치예요.',
      '페달 쪽 이탈 장력(빠지는 힘)은 모델에 따라 조절 나사나 교체용 블레이드로 바꿔요. 처음엔 약하게 시작하세요.',
      '걷는 부분 고무가 닳거나, 페달에서 덜컹거리거나, 쉽게 빠지면 교체할 때예요.',
    ],
  },
  shimano: {
    label: '시마노 SPD-SL',
    floats: [
      { key: 'red', label: '빨강', deg: 0, color: '#ef4444', desc: '고정 (움직임 없음)' },
      { key: 'blue', label: '파랑', deg: 2, color: '#3b82f6', desc: '여유 조금 · 고정에 가까운 느낌' },
      { key: 'yellow', label: '노랑', deg: 6, color: '#eab308', desc: '가장 많이 씀 · 무릎 여유' },
    ],
    notes: [
      '클릿 나사는 3개예요. 클릿 옆의 표시선이 페달 축 위치예요.',
      '페달 뒤쪽 나사로 이탈 장력을 조절해요. 처음엔 약하게 시작하세요.',
      '클릿 앞쪽 마모 표시가 닳아 없어지거나, 덜컹거리면 교체할 때예요.',
    ],
  },
};

export function floatOf(pedal, key) {
  return PEDALS[pedal]?.floats.find((f) => f.key === key) || null;
}

export function cleatLabel(shoe) {
  if (!shoe) return '';
  const p = PEDALS[shoe.pedal];
  const f = floatOf(shoe.pedal, shoe.float);
  return [p?.label, f && `${f.label} ${f.deg}°`].filter(Boolean).join(' ');
}

// 왼발·오른발 위치 항목 (단위와 +방향)
export const FOOT_FIELDS = {
  fore: { label: '앞뒤', unit: 'mm', tip: '엄지발가락 뿌리 뼈 선에서 클릿 중심 표시선까지. 뒤(뒤꿈치 쪽)가 +' },
  lateral: { label: '좌우', unit: 'mm', tip: '클릿 조절 범위 가운데에서. 엄지 쪽이 + (엄지 쪽으로 옮기면 발은 크랭크에서 멀어져요)' },
  rot: { label: '회전', unit: '°', tip: '신발이 가리키는 방향. 발끝이 바깥으로 향하면 +' },
};

// 불편한 곳 → 조정 방향 (한 번에 하나씩, 작게)
export const SYMPTOMS = {
  none: { label: '없음', advice: [] },
  knee_front: {
    label: '무릎 앞',
    advice: [
      '안장이 낮거나 앞으로 나와 있을 수 있어요. 자세 분석으로 무릎 각도를 먼저 확인하세요.',
      '클릿이 너무 앞(발가락 쪽)이면 무릎 앞에 부담이 가요. 클릿을 1~2mm 뒤로 옮겨 보세요.',
    ],
  },
  knee_inner: {
    label: '무릎 안쪽',
    advice: [
      '발이 자연스러운 각도보다 많이 돌아가 있을 수 있어요. 회전을 걸을 때 발끝 방향에 맞춰 보세요.',
      '플로트가 작으면 무릎이 편한 각도를 못 찾아요. 더 큰 플로트(룩 빨강 9°, 시마노 노랑 6°)를 고려하세요.',
      '발 간격이 맞지 않을 수 있어요. 좌우 위치를 1~2mm씩 바꿔 보세요.',
    ],
  },
  knee_outer: {
    label: '무릎 바깥',
    advice: [
      '발끝이 안쪽으로 너무 돌아가 있을 수 있어요. 회전을 1~2° 바꿔 발끝을 조금 바깥으로 해 보세요.',
      '발 간격이 좁을 수 있어요. 클릿을 엄지 쪽으로 1~2mm 옮기면 발이 크랭크에서 멀어져요.',
      '플로트가 작으면 더 큰 플로트를 고려하세요.',
    ],
  },
  foot_numb: {
    label: '발 저림·화끈거림',
    advice: [
      '압력이 발 앞쪽에 몰려 있을 수 있어요. 클릿을 1~2mm 뒤로 옮겨 보세요.',
      '신발 끈·다이얼을 조금 느슨하게, 인솔이 발에 맞는지도 확인하세요.',
    ],
  },
  achilles: {
    label: '발목·아킬레스건·종아리',
    advice: [
      '클릿이 앞에 있으면 발목을 많이 써서 종아리에 부담이 가요. 클릿을 1~2mm 뒤로 옮겨 보세요.',
      '안장이 높아 발끝으로 뻗고 있을 수도 있어요. 안장 높이도 확인하세요.',
    ],
  },
  heel_hit: {
    label: '뒤꿈치가 크랭크에 닿음',
    advice: [
      '회전을 바꿔 뒤꿈치를 크랭크에서 멀게 하세요 (클릿 앞쪽을 새끼발가락 쪽으로 1~2° 돌리면 발끝이 안쪽, 뒤꿈치가 바깥으로 가요).',
      '또는 클릿을 엄지 쪽으로 1~2mm 옮겨 발을 크랭크에서 떨어뜨리세요.',
    ],
  },
};

export const SOLE_TIPS = {
  1: {
    title: '① 앞뒤',
    body: '엄지발가락 뿌리 뼈(제1중족골 머리)를 손으로 만져 찾아 신발 옆에 테이프로 표시하고, 새끼발가락 뿌리 뼈도 표시한 뒤 바닥에 두 점을 잇는 선을 그어요. 클릿 중심 표시선이 이 선 바로 아래~몇 mm 뒤에 오게 맞춰요. TT·클립온 자세는 몇 mm 더 뒤로 두는 경우가 많아요. 클릿을 뒤로 많이 옮기면 다리가 닿는 거리가 짧아져서 안장을 조금 낮춰야 할 수 있어요.',
  },
  2: {
    title: '② 좌우',
    body: '발이 무릎·엉덩이 바로 아래에서 곧게 움직이는 위치를 찾아요. 처음엔 가운데에서 시작하세요. 클릿을 엄지 쪽으로 옮기면 발은 크랭크에서 멀어지고(발 간격 넓어짐), 새끼발가락 쪽으로 옮기면 크랭크에 가까워져요. 뒤꿈치·발목이 크랭크에 닿지 않는지 꼭 확인하세요.',
  },
  3: {
    title: '③ 회전',
    body: '의자에 걸터앉아 다리를 편하게 늘어뜨렸을 때 발끝이 향하는 방향을 따라가요. 대부분 발끝이 살짝 바깥쪽이에요. 신발은 클릿을 돌린 반대 방향으로 돌아가요. 발끝을 바깥으로 하고 싶으면 클릿 앞쪽을 엄지 쪽으로 돌리세요.',
  },
};

// 신발 바닥 그림 (아래에서 본 오른쪽 신발, 발끝이 위)
export function soleSVG(pedal = 'look') {
  const shimano = pedal === 'shimano';
  const cleat = shimano
    ? '<path d="M112,108 L146,128 L150,186 L74,186 L78,128 Z" class="cleat"/>'
    : '<path d="M112,104 L152,186 L72,186 Z" class="cleat"/>';
  const num = (n, x, y) => `<g class="snum" data-n="${n}" tabindex="0" role="button" aria-label="${SOLE_TIPS[n].title} 설명 보기">
    <circle cx="${x}" cy="${y}" r="26" class="hit"/><circle cx="${x}" cy="${y}" r="15" class="nc"/><text x="${x}" y="${y + 6}">${n}</text></g>`;
  return `<svg viewBox="0 0 260 430" class="solesvg" role="img" aria-label="신발 바닥 그림: ① 앞뒤 ② 좌우 ③ 회전">
    <defs><marker id="sa" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#38bdf8"/></marker></defs>
    <path class="sole" d="M118,18 C162,18 186,50 190,100 C196,150 186,200 172,240 C160,276 156,302 156,342 C156,388 136,410 110,410 C84,410 66,388 66,346 C66,300 58,270 50,230 C42,180 42,120 56,78 C70,38 92,18 118,18 Z"/>
    <text x="196" y="66" class="lbl">엄지 쪽</text><text x="6" y="66" class="lbl">새끼 쪽</text>
    <text x="104" y="12" class="lbl">발끝</text><text x="98" y="426" class="lbl">뒤꿈치</text>
    <circle cx="176" cy="134" r="6" class="bone"/><circle cx="56" cy="164" r="6" class="bone"/>
    <line x1="176" y1="134" x2="56" y2="164" class="ballline"/>
    ${cleat}
    <circle cx="112" cy="128" r="4" class="bolt"/><circle cx="90" cy="174" r="4" class="bolt"/><circle cx="134" cy="174" r="4" class="bolt"/>
    <line x1="70" y1="150" x2="154" y2="150" class="axis"/>
    <line x1="222" y1="112" x2="222" y2="196" class="arrow" marker-start="url(#sa)" marker-end="url(#sa)"/>
    <line x1="74" y1="214" x2="150" y2="214" class="arrow" marker-start="url(#sa)" marker-end="url(#sa)"/>
    <path d="M84,96 A40,40 0 0,1 140,96" class="arrow" fill="none" marker-start="url(#sa)" marker-end="url(#sa)"/>
    ${num(1, 222, 240)}${num(2, 112, 250)}${num(3, 112, 70)}
  </svg>
  <div class="sole-legend"><span><i class="lg-bone"></i>엄지·새끼발가락 뿌리 뼈</span><span><i class="lg-ball"></i>두 뼈를 이은 선</span><span><i class="lg-axis"></i>페달 축 위치 (클릿 표시선)</span></div>`;
}

// 단계별 장착 가이드
export function guideSteps(pedal = 'look') {
  const p = PEDALS[pedal];
  return [
    { t: '준비물', b: ['육각 렌치 (보통 4mm)', '마스킹 테이프, 펜, 자', '새 클릿이면 나사에 바를 그리스 조금 (설명서 확인)', '가능하면 토크 렌치'] },
    { t: '지금 위치 기록', b: ['예전 클릿을 떼기 전에 신발 바닥 사진을 찍고, 클릿 윤곽을 펜으로 따라 그려요.', '이렇게 해 두면 새 클릿을 같은 자리에서 시작할 수 있어요.', '오늘의 자전거 <b>내 신발</b>에 지금 값을 먼저 저장해 두면 좋아요.'] },
    { t: '발 뼈 위치 찾기', b: ['신발을 신고 엄지발가락 뿌리 뼈(가장 튀어나온 곳)를 손으로 찾아 신발 옆에 테이프로 표시해요.', '새끼발가락 뿌리 뼈도 같은 방법으로 표시해요.', '신발을 벗고 두 표시를 바닥으로 이어 선을 그어요.'] },
    { t: '① 앞뒤 맞추기', b: [SOLE_TIPS[1].body] },
    { t: '② 좌우 맞추기', b: [SOLE_TIPS[2].body] },
    { t: '③ 회전 맞추기', b: [SOLE_TIPS[3].body] },
    { t: '플로트(클릿 색) 고르기', b: p.floats.map((f) => `<b>${f.label} ${f.deg}°</b> — ${f.desc}`) },
    { t: '조이기', b: ['나사 3개를 살짝 걸어 둔 뒤, 위치를 맞추고 돌아가며 조금씩 조여요.', '조임 세기는 <b>설명서 값이 우선</b>이에요 (보통 4~6Nm 범위). 토크 렌치가 없으면 너무 세게 조이지 마세요.', '첫 라이딩 뒤에 다시 한번 조였는지 확인하세요.', ...p.notes] },
    { t: '첫 라이딩 확인', b: ['실내 로라에서 10~15분 가볍게 타 보세요.', '확인: 발 저림, 무릎 통증, 뒤꿈치가 크랭크에 닿는지, 페달이 잘 끼워지고 빠지는지.', '바꿀 땐 <b>한 번에 하나만, 2~3mm · 1~2°씩</b>. 며칠 타 보고 다음 조정을 해요.', '바꾼 값은 <b>내 신발</b>에 저장해 두세요. 저장할 때 불편한 곳도 함께 기록돼요.'] },
  ];
}

export function monthsSince(dateStr, now = Date.now()) {
  if (!dateStr) return null;
  const t = new Date(dateStr + 'T00:00:00').getTime();
  if (Number.isNaN(t)) return null;
  return (now - t) / (1000 * 60 * 60 * 24 * 30.44);
}

export function isReplaceDue(shoe, now = Date.now()) {
  const m = monthsSince(shoe?.installedAt, now);
  return m != null && m >= (Number(shoe.replaceMonths) || 12);
}

// 기록 비교: 바뀐 항목을 글로
export function shoeChanges(a, b) {
  if (!a) return ['처음 등록'];
  const out = [];
  if (a.pedal !== b.pedal) out.push(`페달 ${PEDALS[a.pedal]?.label || '-'} → ${PEDALS[b.pedal]?.label}`);
  if (a.float !== b.float || a.pedal !== b.pedal) {
    const fa = floatOf(a.pedal, a.float), fb = floatOf(b.pedal, b.float);
    if ((fa?.key || '') !== (fb?.key || '') || a.pedal !== b.pedal) out.push(`클릿 ${fa ? fa.label + ' ' + fa.deg + '°' : '-'} → ${fb ? fb.label + ' ' + fb.deg + '°' : '-'}`);
  }
  for (const side of ['left', 'right']) {
    for (const [k, f] of Object.entries(FOOT_FIELDS)) {
      const va = a[side]?.[k] ?? '', vb = b[side]?.[k] ?? '';
      if (String(va) !== String(vb)) out.push(`${side === 'left' ? '왼발' : '오른발'} ${f.label} ${va === '' ? '-' : va} → ${vb === '' ? '-' : vb}${f.unit}`);
    }
  }
  if (a.installedAt !== b.installedAt) out.push(`장착일 ${a.installedAt || '-'} → ${b.installedAt}`);
  return out;
}

// AI 코치용 글
export function shoeText(shoe) {
  if (!shoe) return '- 정보 없음';
  const foot = (s) => Object.entries(FOOT_FIELDS).map(([k, f]) => `${f.label} ${s?.[k] === '' || s?.[k] == null ? '-' : s[k] + f.unit}`).join(', ');
  const lines = [
    `- 신발: ${shoe.name}, 페달·클릿: ${cleatLabel(shoe) || '-'}`,
    `- 왼발: ${foot(shoe.left)} / 오른발: ${foot(shoe.right)} (앞뒤 +는 뒤로, 좌우 +는 엄지 쪽, 회전 +는 발끝 바깥)`,
  ];
  if (shoe.installedAt) lines.push(`- 클릿 장착일: ${shoe.installedAt}`);
  if (shoe.symptoms?.length) lines.push(`- 마지막으로 기록한 불편한 곳: ${shoe.symptoms.map((k) => SYMPTOMS[k]?.label || k).join(', ')}`);
  if (shoe.memo) lines.push(`- 메모: ${shoe.memo}`);
  return lines.join('\n');
}
