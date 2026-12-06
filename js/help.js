// 입력칸 옆 ? 버튼: 무엇을 어떻게 재는지 펼쳐 보여준다 (글은 여기 한곳에 모아 둔다)

// what: 무엇을 재나 · how: 재는 순서 · mistake: 흔한 실수 · ref: 참고 · aka: 제조사 표에서 찾을 이름 · tool: 도구
export const HELP = {
  // ---- 현재 세팅 ----
  saddleHeight: {
    what: '크랭크 중심(BB)에서 안장 윗면 가운데까지, 시트튜브 방향으로 잰 길이예요.',
    tool: '줄자',
    how: ['크랭크를 시트튜브와 나란히 아래쪽으로 내려 둬요.', '줄자 끝을 크랭크 가운데 볼트(BB 중심)에 대요.', '시트튜브 선을 따라 그대로 올려서, 안장 윗면 앉는 부분 가운데(레일 고정 부분 바로 위)까지 읽어요.'],
    mistake: '페달 축이나 바닥에서 재는 것, 안장 뒤쪽 높은 부분까지 재는 것.',
    ref: '처음 맞출 땐 인심 × 0.883 근처에서 시작해요. 바꿀 땐 한 번에 2~5mm씩.',
  },
  setback: {
    what: 'BB 중심을 지나는 수직선과 안장 코끝 사이의 가로 거리예요.',
    tool: '실과 작은 추(열쇠 등), 줄자',
    how: ['자전거를 수평으로 둬요. 로라에 물렸다면 앞바퀴 받침 높이를 맞춰요.', '안장 코끝에 실을 대고 추를 바닥 쪽으로 늘어뜨려요.', '실과 BB 중심 사이의 가로 거리를 재요. 코끝이 BB보다 뒤에 있으면 +로 적어요.'],
    mistake: '자전거가 앞뒤로 기울어진 채로 재는 것.',
    ref: '로드는 보통 코끝이 BB보다 몇 cm 뒤에 있어요. TT 자세는 더 앞쪽이에요.',
  },
  saddleTilt: {
    what: '안장 윗면이 앞뒤로 기울어진 각도예요.',
    tool: '폰 수평계 앱(측정 앱), 긴 자나 얇은 책',
    how: ['먼저 바닥에 폰을 놓고 0°인지 확인해서 자전거·바닥이 수평인지 봐요.', '안장 위에 긴 자나 책을 앞뒤 방향으로 얹어요 (안장의 곡면 때문).', '그 위에 폰을 올려 각도를 읽어요. 코가 내려가면 −, 올라가면 +.'],
    mistake: '안장 뒤쪽 볼록한 부분에만 폰을 올리는 것.',
    ref: '로드는 보통 0~−2°, TT 자세는 조금 더 앞으로 숙이기도 해요.',
  },
  barReach: {
    what: '안장 코끝에서 핸들바 중심(스템이 핸들을 잡는 곳)까지의 가로 거리예요.',
    tool: '줄자, 긴 수평 자',
    how: ['안장 코끝에 줄자 끝을 대요.', '줄자를 바닥과 수평으로 유지하면서 핸들바 가운데까지 읽어요.'],
    mistake: '비스듬히 재는 것, 후드(브레이크 레버)까지 재는 것.',
    ref: '스템 길이·스페이서·안장 앞뒤 위치로 달라지는 결과값이에요.',
  },
  barDrop: {
    what: '안장 윗면 높이와 핸들바 윗면 높이의 차이예요.',
    tool: '줄자',
    how: ['바닥에서 안장 윗면 가운데까지 높이를 재요.', '바닥에서 핸들바 윗면(스템 옆)까지 높이를 재요.', '안장 높이 − 핸들 높이. 핸들이 낮으면 +예요.'],
    mistake: '자전거가 기울어진 채로 재는 것 (로라 앞바퀴 받침 확인).',
    ref: '편한 로드는 보통 0~5cm, 공격적인 자세는 그보다 커요.',
  },
  spacer: {
    what: '헤드셋 위, 스템 아래에 끼운 링(스페이서) 두께의 합이에요.',
    tool: '자 또는 눈으로 세기',
    how: ['스템 아래에 있는 링이 몇 개인지 세요.', '링 두께(보통 5mm, 10mm)를 더해요. 헤드셋 덮개는 빼요.', '스템 위에 있는 링은 메모에 따로 적어 두면 좋아요 (아래로 옮길 수 있는 여유).'],
    mistake: '스템 위에 있는 링까지 더하는 것.',
    ref: '',
  },
  stem: {
    what: '스티어러(포크 기둥) 중심에서 핸들바 중심까지 스템의 길이예요.',
    tool: '눈으로 확인 (각인)',
    how: ['스템 옆면이나 아래쪽에 새겨진 숫자를 찾아요 (예: 100, 110mm).', '각인이 없으면 스템 볼트 두 곳의 중심 사이를 재요.'],
    mistake: '스템 전체 끝에서 끝까지 재는 것.',
    ref: '',
  },
  stemAngle: {
    what: '스템이 수평에서 위아래로 기운 각도예요.',
    tool: '눈으로 확인 (각인)',
    how: ['스템에 새겨진 각도를 찾아요 (예: ±6°, 7°, 17°).', '스템이 앞으로 갈수록 내려가면 −, 올라가면 +로 적어요.'],
    mistake: '뒤집어 단 것을 모르고 −로 적는 것.',
    ref: '대부분 −6°. 뒤집어 달면 +6°가 돼서 핸들이 높아져요.',
  },
  crank: {
    what: '크랭크 암의 길이예요.',
    tool: '눈으로 확인 (각인)',
    how: ['크랭크 암 안쪽(자전거 쪽 면)에 새겨진 숫자를 찾아요.', '보통 165, 170, 172.5, 175 중 하나예요.'],
    mistake: '',
    ref: '',
  },
  padHeight: {
    what: '안장 윗면과 팔꿈치 패드 윗면의 높이 차이예요.',
    tool: '줄자',
    how: ['바닥에서 안장 윗면 가운데까지 높이를 재요.', '바닥에서 팔꿈치 패드 윗면 가운데까지 높이를 재요.', '안장 높이 − 패드 높이. 패드가 낮으면 +예요.'],
    mistake: '패드 쿠션을 누른 상태로 재는 것.',
    ref: '',
  },
  padReach: {
    what: '안장 코끝에서 팔꿈치 패드 가운데까지의 가로 거리예요.',
    tool: '줄자',
    how: ['안장 코끝에 줄자 끝을 대요.', '바닥과 수평으로 패드 가운데(팔꿈치가 닿는 곳)까지 읽어요.'],
    mistake: '비스듬히 재는 것.',
    ref: '',
  },

  // ---- 프레임 지오메트리 (제조사 표에서 찾기) ----
  stack: { what: 'BB 중심에서 헤드튜브 윗면까지의 수직 높이예요.', aka: 'Stack', how: ['직접 재기 어려워요. 제조사 지오메트리 표에서 읽어요.'], ref: '클수록 핸들이 높고 편한 자세가 돼요.' },
  reach: { what: 'BB 중심에서 헤드튜브 윗면 중심까지의 가로 거리예요.', aka: 'Reach', how: ['제조사 지오메트리 표에서 읽어요.'], ref: '클수록 핸들이 멀어요.' },
  seatAngle: { what: '시트튜브와 지면이 이루는 각도예요.', aka: 'Seat angle, STA, Seat tube angle', how: ['제조사 지오메트리 표에서 읽어요.'], ref: '로드는 보통 72~75°.' },
  headAngle: { what: '헤드튜브와 지면이 이루는 각도예요.', aka: 'Head angle, HTA, Head tube angle', how: ['제조사 지오메트리 표에서 읽어요.'], ref: '로드는 보통 71~74°. 핸들 위치 계산에 쓰여요.' },
  topTube: { what: '헤드튜브 윗면에서 시트튜브 선까지의 수평 거리예요.', aka: 'Effective top tube, ETT, Top tube (horizontal)', how: ['제조사 지오메트리 표에서 읽어요. "실제(Actual)" 탑튜브와 헷갈리지 마세요.'], ref: '' },
  headTube: { what: '헤드튜브 자체의 길이예요.', aka: 'Head tube, HT', how: ['제조사 지오메트리 표에서 읽어요.'], ref: '' },
  seatTube: { what: 'BB 중심에서 시트튜브 끝까지의 길이예요.', aka: 'Seat tube, ST (c-t / c-c)', how: ['제조사 지오메트리 표에서 읽어요.'], mistake: '제조사마다 재는 기준(c-t, c-c)이 달라 다른 자전거와 바로 비교하기 어려워요.', ref: '' },
  bbDrop: { what: '바퀴 축 높이에서 BB 중심이 내려간 거리예요.', aka: 'BB drop', how: ['제조사 지오메트리 표에서 읽어요.'], mistake: 'BB height(바닥에서 BB까지)와 다른 값이에요.', ref: '로드는 보통 65~75mm.' },
  chainstay: { what: 'BB 중심에서 뒷바퀴 축까지의 거리예요.', aka: 'Chainstay, CS', how: ['제조사 지오메트리 표에서 읽어요.'], ref: '' },
  wheelbase: { what: '앞바퀴 축과 뒷바퀴 축 사이 거리예요.', aka: 'Wheelbase, WB', how: ['제조사 지오메트리 표에서 읽어요.'], ref: '' },
  stemStock: { what: '이 사이즈에 기본으로 달려 나오는 스템 길이예요.', aka: 'Stem length', how: ['지오메트리 표나 부품 사양(Spec)에서 읽어요.'], ref: '지금 단 스템을 바꿨다면 현재 세팅의 "스템 길이"에 실제 값을 적어요.' },
  crankStock: { what: '이 사이즈에 기본으로 달려 나오는 크랭크 길이예요.', aka: 'Crank length', how: ['지오메트리 표나 부품 사양(Spec)에서 읽어요.'], ref: '' },

  // ---- 클릿 위치 ----
  fore: {
    what: '엄지발가락 뿌리 뼈를 이은 선에서 클릿 중심 표시선까지의 앞뒤 거리예요.',
    tool: '마스킹 테이프, 펜, 자',
    how: ['신발을 신고 엄지·새끼발가락 뿌리 뼈를 손으로 찾아 신발 옆에 표시해요.', '신발 바닥에 두 표시를 잇는 선을 그어요.', '그 선에서 클릿 가운데 표시선까지 mm로 재요. 클릿이 뒤꿈치 쪽에 있으면 +.'],
    mistake: '신발을 벗은 채로 뼈 위치를 짐작하는 것.',
    ref: '보통 선 바로 아래~몇 mm 뒤. 바꿀 땐 1~2mm씩.',
  },
  lateral: {
    what: '클릿 좌우 조절 범위 가운데에서 옮긴 거리예요.',
    tool: '자',
    how: ['클릿을 좌우 조절 범위의 가운데에 둔 위치를 0으로 봐요.', '엄지 쪽으로 옮겼으면 +, 새끼발가락 쪽이면 −로 mm를 적어요.'],
    mistake: '',
    ref: '엄지 쪽으로 옮기면 발은 크랭크에서 멀어져요.',
  },
  rot: {
    what: '클릿을 돌려서 신발(발끝)이 향하는 각도예요.',
    tool: '각도기 또는 폰 각도 앱 (없으면 메모로)',
    how: ['클릿을 떼기 전 바닥에 윤곽을 그려 두면 기준이 돼요.', '신발 가운데 선과 클릿 가운데 선 사이 각도를 재요.', '페달에 끼웠을 때 발끝이 바깥으로 향하면 +.'],
    mistake: '정확히 재기 어려우면 "발끝 바깥 약간"처럼 메모로 남겨도 충분해요.',
    ref: '바꿀 땐 1~2°씩.',
  },

  // ---- 신체 ----
  heightCm: {
    what: '맨발로 똑바로 선 키예요.',
    tool: '줄자, 벽',
    how: ['신발을 벗고 벽에 발뒤꿈치·엉덩이·머리를 붙여 서요.', '머리 위에 책을 수평으로 대고 벽에 표시해요.', '바닥에서 표시까지 재요.'],
    mistake: '',
    ref: '영상에서 cm 단위를 계산하는 기준이 돼요.',
  },
  inseamCm: {
    what: '바닥에서 사타구니까지의 다리 안쪽 길이예요.',
    tool: '두꺼운 책, 줄자, 벽',
    how: ['맨발로 벽에 등을 대고, 발을 15~20cm 벌리고 서요.', '두꺼운 책을 다리 사이에 수평으로 넣고 안장에 앉듯 위로 단단히 올려요.', '책 윗면 높이를 벽에 표시하고 바닥에서 재요. 2~3번 재서 평균을 써요.'],
    mistake: '바지 인심(옷 치수)을 그대로 쓰는 것. 실제보다 짧게 나와요.',
    ref: '안장 높이 참고값(인심 × 0.883) 계산에 쓰여요.',
  },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** ? 버튼 */
export function qBtn(id, label) {
  return `<button type="button" class="qbtn" data-q="${id}" aria-expanded="false" aria-controls="h-${id}" aria-label="${esc(label)} 재는 방법 보기">?</button>`;
}

/** 펼쳐지는 설명 내용 (extra: 덧붙일 줄, 예: 내 인심으로 계산한 값) */
export function helpBody(key, { label = '', cat = null, extra = '' } = {}) {
  const h = HELP[key];
  if (!h) return '';
  return `${label ? `<b class="h-title">${esc(label)}${cat ? ` <small>${cat}</small>` : ''}</b>` : ''}
    <p>📏 ${h.what}</p>
    ${h.aka ? `<p>🔎 제조사 표에서 찾을 이름: <b>${esc(h.aka)}</b></p>` : ''}
    ${h.tool ? `<p>🧰 준비물: ${h.tool}</p>` : ''}
    ${h.how?.length ? `<ol>${h.how.map((x) => `<li>${x}</li>`).join('')}</ol>` : ''}
    ${h.mistake ? `<p>⚠️ ${h.mistake}</p>` : ''}
    ${h.ref ? `<p>📊 ${h.ref}</p>` : ''}
    ${extra ? `<p class="h-extra">${extra}</p>` : ''}`;
}

/** 설명 칸 (처음엔 접힘) */
export function helpBox(id, key, opts) {
  return `<div class="helpbox" id="h-${id}" hidden>${helpBody(key, opts)}</div>`;
}

/** root 안의 ? 버튼을 연결. 하나를 열면 다른 것은 닫힘 */
export function wireHelp(root, onOpen) {
  const btns = [...root.querySelectorAll('.qbtn')];
  const box = (b) => root.querySelector('#h-' + b.dataset.q);
  btns.forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const open = b.getAttribute('aria-expanded') !== 'true';
    for (const o of btns) { o.setAttribute('aria-expanded', 'false'); o.classList.remove('on'); const x = box(o); if (x) x.hidden = true; }
    if (open) {
      b.setAttribute('aria-expanded', 'true');
      b.classList.add('on');
      const x = box(b);
      if (x) { x.hidden = false; x.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      onOpen?.(b.dataset.q);
    }
  }));
}
