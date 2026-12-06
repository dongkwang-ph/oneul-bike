// 자전거 측면 그림(치수선 + 번호 버튼)과 세팅/지오메트리 입력 부품
import { CATS, SETUP_FIELDS, GEO_FIELDS, visibleSetupKeys, isEmpty } from './fields.js';
import { qBtn, helpBox, wireHelp } from './help.js';
import { getSettings } from './store.js';
import { lemondSaddleHeightMm } from './sim.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- 그림 좌표 (오른쪽이 앞) ----
const P = {
  RA: [150, 300], FA: [500, 300], BB: [290, 315], ST: [245, 150], SP: [235, 112],
  HT: [455, 160], HB: [470, 215], SPC: [449, 138], SC: [446, 127], BAR: [512, 120], PED: [322, 362],
  NOSE: [262, 104], TAIL: [188, 104], SADDLE: [226, 104], PAD: [500, 111],
};
const L = (a, b, cls = '') => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${cls ? `class="${cls}"` : ''}/>`;

function bikeBody(clipOn) {
  const c = (p, r, cls) => `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" class="${cls}"/>`;
  return `<g class="bike">
    ${c(P.RA, 100, 'wheel')}${c(P.FA, 100, 'wheel')}${c(P.RA, 4, 'hub')}${c(P.FA, 4, 'hub')}
    ${L(P.BB, P.ST, 'tube')}${L(P.ST, P.HT, 'tube')}${L(P.BB, P.HB, 'tube')}${L(P.HT, P.HB, 'tube head')}
    ${L(P.BB, P.RA, 'tube thin')}${L(P.ST, P.RA, 'tube thin')}${L(P.HB, P.FA, 'tube thin')}
    ${L(P.ST, P.SP, 'tube post')}
    <path d="M${P.TAIL[0]} ${P.TAIL[1] - 3} Q ${P.SADDLE[0]} ${P.SADDLE[1] - 8} ${P.NOSE[0]} ${P.NOSE[1]} L ${P.NOSE[0] - 4} ${P.NOSE[1] + 6} L ${P.TAIL[0] + 6} ${P.TAIL[1] + 6} Z" class="saddle"/>
    <rect x="${P.HT[0] - 11}" y="${P.SPC[1]}" width="13" height="${P.HT[1] - P.SPC[1]}" rx="2" class="spacer" transform="rotate(-17 ${P.HT[0]} ${P.HT[1]})"/>
    ${L(P.SC, P.BAR, 'tube stem')}
    <path d="M${P.BAR[0]} ${P.BAR[1]} q 26 -2 30 18 q 4 26 -22 34" class="bar"/>
    ${c(P.BAR, 6, 'barc')}
    ${clipOn ? `${L([P.PAD[0] - 8, P.PAD[1] + 2], [592, 104], 'tube aero')}<rect x="${P.PAD[0] - 16}" y="${P.PAD[1] - 7}" width="30" height="7" rx="3" class="pad"/>` : ''}
    ${L(P.BB, P.PED, 'tube crank')}<rect x="${P.PED[0] - 12}" y="${P.PED[1] - 3}" width="24" height="6" rx="2" class="pedal"/>
    ${c(P.BB, 7, 'bbc')}
    <line x1="20" y1="400" x2="620" y2="400" class="ground"/>
  </g>`;
}

// 치수선 정의: 선들 + 번호 위치
function dimShapes(key) {
  const dash = (a, b) => L(a, b, 'ext');
  switch (key) {
    // 세팅
    case 'saddleHeight': return { d: L([276, 319], [213, 108]) + dash([213, 108], P.SADDLE), at: [226, 220] };
    case 'setback': return { d: dash(P.BB, [290, 86]) + dash(P.NOSE, [262, 86]) + L([262, 88], [290, 88]), at: [306, 82] };
    case 'saddleTilt': return { d: `<path d="M178 92 A 40 40 0 0 1 214 88"/>` + dash([178, 92], [214, 92]), at: [166, 80] };
    case 'barReach': return { d: dash(P.NOSE, [262, 50]) + dash(P.BAR, [P.BAR[0], 50]) + L([262, 52], [P.BAR[0], 52]), at: [388, 52] };
    case 'barDrop': return { d: dash(P.NOSE, [588, 104]) + dash(P.BAR, [588, 120]) + L([580, 104], [580, 120]), at: [602, 140] };
    case 'spacer': return { d: L([434, 160], [428, 139]), at: [412, 148] };
    case 'stem': return { d: L([446, 114], [512, 107]), at: [478, 92] };
    case 'stemAngle': return { d: `<path d="M470 127 A 24 24 0 0 0 468 116"/>` + dash(P.SC, [474, 127]), at: [490, 138] };
    case 'crank': return { d: L([302, 312], [334, 358]), at: [350, 334] };
    case 'padHeight': return { d: dash(P.PAD, [620, 111]) + dash(P.NOSE, [620, 104]) + L([614, 104], [614, 111]), at: [624, 84] };
    case 'padReach': return { d: dash(P.PAD, [P.PAD[0], 72]) + L([262, 72], [P.PAD[0], 72]), at: [440, 72] };
    // 지오메트리
    case 'stack': return { d: dash(P.BB, [466, 315]) + L([466, 315], [466, 160]) + dash(P.HT, [466, 160]), at: [484, 270] };
    case 'reach': return { d: dash(P.BB, [290, 140]) + dash(P.HT, [455, 140]) + L([290, 142], [455, 142]), at: [372, 128] };
    case 'seatAngle': return { d: `<path d="M250 315 A 40 40 0 0 1 279 277"/>` + dash(P.BB, [240, 315]), at: [236, 296] };
    case 'headAngle': return { d: `<path d="M500 215 A 30 30 0 0 0 478 186"/>` + dash(P.HB, [505, 215]), at: [516, 200] };
    case 'topTube': return { d: L([250, 172], [455, 172]), at: [352, 186] };
    case 'headTube': return { d: L([466, 158], [481, 213]), at: [500, 176] };
    case 'seatTube': return { d: L([300, 312], [256, 152]), at: [300, 232] };
    case 'bbDrop': return { d: dash(P.RA, [222, 300]) + dash(P.BB, [222, 315]) + L([222, 300], [222, 315]), at: [196, 296] };
    case 'chainstay': return { d: L([290, 328], [150, 313]), at: [232, 346] };
    case 'wheelbase': return { d: L([150, 388], [500, 388]) + dash(P.RA, [150, 392]) + dash(P.FA, [500, 392]), at: [325, 388] };
    default: return null;
  }
}

/**
 * @param {string[]} keys 표시할 항목 (번호 순서)
 * @param {object} defs SETUP_FIELDS 또는 GEO_FIELDS
 */
export function bikeSVG(keys, defs, { clipOn = false, values = {} } = {}) {
  let n = 0;
  const dims = keys.map((k) => {
    const s = dimShapes(k);
    if (!s) return '';
    n++;
    const f = defs[k];
    const filled = !isEmpty(values[k]);
    return `<g class="dim cat-${f.cat} ${filled ? 'filled' : ''}" data-key="${k}" style="--c:${CATS[f.cat].color}">
      <g class="dl">${s.d}</g>
      <g class="num" tabindex="0" role="button" aria-label="${esc(f.label)}">
        <circle cx="${s.at[0]}" cy="${s.at[1]}" r="30" class="hit"/>
        <circle cx="${s.at[0]}" cy="${s.at[1]}" r="15" class="nc"/>
        <text x="${s.at[0]}" y="${s.at[1] + 5.5}" text-anchor="middle">${n}</text>
      </g>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 640 410" class="bikesvg" role="img" aria-label="자전거 측면 치수 그림">${bikeBody(clipOn)}${dims}</svg>`;
}

// ? 설명에 덧붙일 내 값 (안장 높이: 내 인심으로 계산한 참고값)
function extraFor(k) {
  if (k !== 'saddleHeight') return '';
  const inseam = Number(getSettings().inseamCm);
  return inseam ? `🧮 내 인심 ${inseam}cm → 참고 시작값 약 <b>${lemondSaddleHeightMm(inseam)}mm</b>` : '🧮 설정에 인심을 넣으면 내 참고 시작값을 계산해 드려요.';
}

/**
 * 그림 + 분류별 입력칸 편집기
 * @returns {{ read: () => object }}
 */
export function mountEditor(box, { kind = 'setup', values = {}, posture = 'road_comfort', clipOn = false, withMemo = true, onChange } = {}) {
  const defs = kind === 'setup' ? SETUP_FIELDS : GEO_FIELDS;
  const keys = kind === 'setup' ? visibleSetupKeys(posture, clipOn) : Object.keys(GEO_FIELDS);
  const drawn = keys.filter((k) => dimShapes(k));
  const numOf = (k) => drawn.indexOf(k) + 1;
  const groups = kind === 'setup' ? ['adj', 'part'] : ['frame', 'part'];

  box.innerHTML = `
    <div class="bikefig">${bikeSVG(drawn, defs, { clipOn, values })}</div>
    <div class="legend">${groups.map((g) => `<span style="--c:${CATS[g].color}"><i></i>${CATS[g].icon} ${CATS[g].label}</span>`).join('')}</div>
    <p class="tipbox" aria-live="polite">번호를 누르면 해당 입력칸으로 이동하고, 재는 방법을 알려드려요.</p>
    ${groups.map((g) => {
      const gk = keys.filter((k) => defs[k].cat === g);
      if (!gk.length) return '';
      return `<div class="fgroup"><h4 style="--c:${CATS[g].color}">${CATS[g].icon} ${CATS[g].label} <small>${CATS[g].desc}</small></h4>
        <div class="form dense">${gk.map((k) => `<label data-key="${k}">
          <span class="lrow"><span class="ltxt">${numOf(k) ? `<b class="n" style="--c:${CATS[defs[k].cat].color}">${numOf(k)}</b>` : ''}${defs[k].label} <small>(${defs[k].unit})</small></span>${qBtn(kind + '-' + k, defs[k].label)}</span>
          <input type="number" inputmode="decimal" step="any" name="${k}" value="${esc(values[k] ?? '')}">
        </label>${helpBox(kind + '-' + k, k, { label: (numOf(k) ? numOf(k) + '. ' : '') + defs[k].label, cat: CATS[defs[k].cat].icon + ' ' + CATS[defs[k].cat].label, extra: extraFor(k) })}`).join('')}</div></div>`;
    }).join('')}
    ${withMemo ? `<label class="memo">메모 (클릿 위치, 안장 모델, 바꾼 내용 등)<input type="text" name="memo" value="${esc(values.memo ?? '')}" placeholder="예: 클릿 뒤로 2mm, 안장 3mm 올림"></label>` : ''}`;

  const tip = box.querySelector('.tipbox');
  const setActive = (k) => {
    box.querySelectorAll('.dim').forEach((g) => g.classList.toggle('on', g.dataset.key === k));
    box.querySelectorAll('label[data-key]').forEach((l) => l.classList.toggle('on', l.dataset.key === k));
    if (k) {
      const f = defs[k];
      tip.innerHTML = `<b style="color:${CATS[f.cat].color}">${numOf(k) ? numOf(k) + '. ' : ''}${f.label}</b> ${CATS[f.cat].icon} ${CATS[f.cat].label} — ${esc(f.tip)}${f.note ? `<br><small>※ ${esc(f.note)}</small>` : ''}`;
    }
  };
  wireHelp(box, (id) => setActive(id.slice(kind.length + 1)));
  const go = (k) => {
    setActive(k);
    const input = box.querySelector(`input[name="${k}"]`);
    input?.focus({ preventScroll: true });
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  box.querySelectorAll('.dim .num').forEach((el) => {
    const k = el.closest('.dim').dataset.key;
    el.addEventListener('click', () => go(k));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(k); } });
  });
  box.querySelectorAll('input[type=number]').forEach((i) => {
    i.addEventListener('focus', () => setActive(i.name));
    i.addEventListener('input', () => {
      box.querySelector(`.dim[data-key="${i.name}"]`)?.classList.toggle('filled', i.value !== '');
      onChange?.();
    });
  });
  box.querySelector('input[name=memo]')?.addEventListener('input', () => onChange?.());

  return {
    read() {
      const o = { ...values };
      box.querySelectorAll('input').forEach((i) => { o[i.name] = i.type === 'number' ? (i.value === '' ? '' : Number(i.value)) : i.value; });
      return o;
    },
    fill(patch) {
      for (const [k, v] of Object.entries(patch)) {
        const i = box.querySelector(`input[name="${k}"]`);
        if (i && v != null && v !== '') {
          i.value = v;
          i.classList.add('autofilled');
          box.querySelector(`.dim[data-key="${k}"]`)?.classList.add('filled');
        }
      }
    },
  };
}

// 읽기 전용 요약 (결과 화면)
export function setupSummaryHTML(setup, posture, clipOn) {
  const keys = visibleSetupKeys(posture, clipOn).filter((k) => !isEmpty(setup?.[k]));
  if (!keys.length && !setup?.memo) return '<p class="muted">기록된 세팅이 없어요.</p>';
  return `<ul class="kv">${keys.map((k) => {
    const f = SETUP_FIELDS[k];
    return `<li><span title="${CATS[f.cat].label}">${CATS[f.cat].icon}</span> ${f.label}: <b>${esc(setup[k])}${f.unit}</b></li>`;
  }).join('')}</ul>${setup?.memo ? `<p>💬 ${esc(setup.memo)}</p>` : ''}`;
}
