// 오늘의 자전거 – 화면 구성과 흐름
import { POSTURES, TAGS, METRICS, RANGES, statusOf, STATUS_LABEL, STATUS_COLOR } from './references.js';
import { analyzeFrames, ballOfFoot, torsoAngle } from './analysis.js';
import { simulateSaddle, recommendSaddle, lemondSaddleHeightMm } from './sim.js';
import * as store from './store.js';
import { openCamera, openFile, stopStream, keepAwake, say, setVoice, unlockVoice, listCameras } from './media.js';
import { renderKeyframe, renderTrajectory, thumb, tag } from './draw.js';

const APP_VERSION = '1.0.0';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (v, d = 1) => (v == null || Number.isNaN(v) ? '–' : Number(v).toFixed(d));
const dateStr = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });

let cleanup = null;
let pending = null; // 분석 준비 → 촬영 화면으로 넘길 값
let autoAIFor = null;
const urls = new Set();
const objURL = (blob) => { const u = URL.createObjectURL(blob); urls.add(u); return u; };

// lazy: 무거운 모듈은 필요할 때만 불러온다
const lazy = { pose: () => import('./pose.js'), capture: () => import('./capture.js'), aero: () => import('./aero.js'), coach: () => import('./coach.js') };

// ---------- 공통 ----------
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => t.classList.remove('show'), ms);
}

function nav(path) { location.hash = '#/' + path; }

function setHeader(title, back = true) {
  $('#title').textContent = title;
  $('#back').hidden = !back;
}

function openViewer(src) {
  const v = $('#viewer');
  $('img', v).src = src;
  v.hidden = false;
}
$('#viewer').addEventListener('click', () => { $('#viewer').hidden = true; });
$('#back').addEventListener('click', () => (history.length > 1 ? history.back() : nav('')));

async function render() {
  if (cleanup) { try { await cleanup(); } catch (e) { console.warn(e); } cleanup = null; }
  urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear();
  const [name, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  document.body.dataset.screen = name || 'home';
  const fn = routes[name] || home;
  window.scrollTo(0, 0);
  try {
    await fn(...args);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card error"><h2>문제가 생겼어요</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.hash='#/'">처음으로</button></div>`;
  }
}
window.addEventListener('hashchange', render);

// ---------- 홈 ----------
async function home() {
  setHeader('오늘의 자전거', false);
  const st = store.getSettings();
  const sessions = await store.all('sessions');
  const last = sessions[0];
  view.innerHTML = `
    <section class="hero">
      <h1>오늘의 자전거</h1>
      <p>실내 트레이닝 · AI 자세 코치</p>
    </section>
    ${!st.apiKey ? `<a class="notice" href="#/settings">⚠️ AI 코치를 쓰려면 <b>설정</b>에서 Claude API 키를 입력해 주세요.</a>` : ''}
    ${!st.heightCm ? `<a class="notice" href="#/settings">📏 <b>설정</b>에서 키·인심을 입력하면 cm 단위 분석과 안장 시뮬레이션을 쓸 수 있어요.</a>` : ''}
    <div class="menu">
      <a class="menu-item primary" href="#/setup"><span class="ico">📷</span><b>자세 분석</b><small>측면 촬영 → 각도 측정 → AI 교정 조언</small></a>
      <a class="menu-item" href="#/aero"><span class="ico">🏁</span><b>에어로 자세 연습</b><small>TT 자세 유지 실시간 음성 코칭</small></a>
      <a class="menu-item" href="#/history"><span class="ico">📈</span><b>기록 · 비교</b><small>이전 분석 비교, 피로 비교, 변화 그래프</small></a>
      <a class="menu-item" href="#/guide"><span class="ico">🧭</span><b>촬영 가이드</b><small>카메라 위치 · TV 미러링 · 폴드 플렉스 모드</small></a>
      <a class="menu-item" href="#/settings"><span class="ico">⚙️</span><b>설정</b><small>API 키 · 신체 정보 · 음성 · 백업</small></a>
    </div>
    ${last ? `<h2>최근 분석</h2>${sessionCard(last)}` : ''}
    <p class="muted center small">트레이닝 대시보드 · 기기 연결은 다음 업데이트에서 추가돼요 · v${APP_VERSION}</p>`;
  if (last?.images?.thumb) $('.sess img', view).src = objURL(last.images.thumb);
}

function sessionCard(s) {
  const m = s.metrics || {};
  const pill = (k) => {
    const v = m[k]?.value;
    if (v == null) return '';
    const st = statusOf(s.posture, k, v).status;
    return `<span class="pill" style="--c:${STATUS_COLOR[st]}">${METRICS[k].label.split(' ·')[0].split(' (')[0]} ${fmt(v, 0)}${METRICS[k].unit}</span>`;
  };
  const ai = s.ai ? { good: '👍 좋음', minor: '🙂 작은 개선', needs_attention: '🔧 조정 필요' }[s.ai.overall] : '';
  return `<a class="sess" href="#/result/${s.id}">
    <img alt="">
    <div>
      <div class="row-top"><b>${POSTURES[s.posture]?.label}</b>${s.tag !== 'normal' ? `<span class="chip">${TAGS[s.tag]}</span>` : ''}</div>
      <div class="muted small">${dateStr(s.createdAt)} · ${s.cadence}rpm ${ai ? '· ' + ai : ''}</div>
      <div class="pills">${pill('kneeExt')}${pill('hipClosed')}${pill('torso')}</div>
    </div></a>`;
}

// ---------- 분석 준비 ----------
const SETUP_FIELDS = [
  ['saddleHeight', '안장 높이 (BB~안장, mm)'],
  ['setback', '안장 세트백 (mm)'],
  ['stem', '스템 길이 (mm)'],
  ['spacer', '핸들 스페이서 (mm)'],
  ['crank', '크랭크 길이 (mm)'],
  ['padHeight', 'TT 패드 높이 (mm)', 'tt'],
  ['padReach', 'TT 패드 거리 (mm)', 'tt'],
];

async function setup() {
  setHeader('자세 분석 준비');
  const st = store.getSettings();
  const sessions = await store.all('sessions');
  let posture = pending?.posture || sessions[0]?.posture || 'road_comfort';
  let tag_ = 'normal';
  let source = 'camera';
  let file = null;

  const lastSetup = (p) => sessions.find((s) => s.posture === p)?.setup || sessions[0]?.setup || {};

  const draw = () => {
    const ls = lastSetup(posture);
    view.innerHTML = `
      <h2>1. 자세 유형</h2>
      <div class="choices">
        ${Object.entries(POSTURES).map(([k, p]) => `<button class="choice ${k === posture ? 'on' : ''}" data-p="${k}"><b>${p.label}</b><small>${p.desc}</small></button>`).join('')}
      </div>
      ${posture === 'tt' ? '<p class="hint">TT바 패드에 팔꿈치를 올린 에어로 자세로 촬영해 주세요.</p>' : ''}
      <h2>2. 촬영 시점</h2>
      <div class="chips">
        ${Object.entries(TAGS).map(([k, l]) => `<button class="chip-btn ${k === tag_ ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}
      </div>
      <p class="hint">운동 초반과 후반에 각각 찍으면 <b>피로할 때 자세가 어떻게 무너지는지</b> 비교할 수 있어요.</p>
      <h2>3. 자전거 세팅 메모 <small class="muted">(선택)</small></h2>
      <details class="card" ${Object.keys(ls).length ? '' : 'open'}>
        <summary>세팅 값 ${Object.values(ls).some((v) => v) ? '(지난 기록에서 불러옴)' : '입력하기'}</summary>
        <div class="form">
          ${SETUP_FIELDS.filter((f) => !f[2] || f[2] === posture).map(([k, l]) => `<label>${l}<input type="number" inputmode="decimal" name="${k}" value="${esc(ls[k] ?? '')}"></label>`).join('')}
          <label class="full">메모<input type="text" name="memo" placeholder="예: 안장 3mm 올림" value=""></label>
        </div>
        <p class="hint">세팅을 바꿀 때마다 기록해 두면, 바꾼 뒤 자세가 어떻게 달라졌는지 비교할 수 있어요.</p>
      </details>
      <h2>4. 촬영 방법</h2>
      <div class="chips">
        <button class="chip-btn ${source === 'camera' ? 'on' : ''}" data-s="camera">📷 카메라로 촬영 (${st.recordSeconds}초)</button>
        <button class="chip-btn ${source === 'file' ? 'on' : ''}" data-s="file">🎞️ 동영상 파일로 분석</button>
      </div>
      ${source === 'file' ? `<label class="file">${file ? '✅ ' + esc(file.name) : '동영상 선택 (측면, 15초 이상)'}<input type="file" accept="video/*" id="file"></label>` : ''}
      ${!st.heightCm ? '<p class="hint warn">설정에서 키를 입력하지 않으면 cm 단위 지표와 안장 시뮬레이션이 빠져요.</p>' : ''}
      <button class="btn big" id="go">촬영 준비 시작</button>
      <p class="center small"><a href="#/guide">촬영 가이드 보기</a></p>`;

    $$('[data-p]').forEach((b) => b.onclick = () => { saveForm(); posture = b.dataset.p; draw(); });
    $$('[data-t]').forEach((b) => b.onclick = () => { saveForm(); tag_ = b.dataset.t; draw(); });
    $$('[data-s]').forEach((b) => b.onclick = () => { saveForm(); source = b.dataset.s; draw(); });
    $('#file')?.addEventListener('change', (e) => { saveForm(); file = e.target.files[0] || null; draw(); });
    $('#go').onclick = () => {
      if (source === 'file' && !file) return toast('동영상 파일을 먼저 선택해 주세요.');
      unlockVoice();
      pending = { posture, tag: tag_, setup: readForm(), source, file };
      nav('capture');
    };
    restoreForm();
  };

  let formCache = null;
  const readForm = () => {
    const o = {};
    $$('.form input').forEach((i) => { o[i.name] = i.type === 'number' ? (i.value === '' ? '' : Number(i.value)) : i.value; });
    return o;
  };
  const saveForm = () => { if ($('.form')) formCache = readForm(); };
  const restoreForm = () => { if (formCache) $$('.form input').forEach((i) => { if (formCache[i.name] != null) i.value = formCache[i.name]; }); };
  draw();
}

// ---------- 촬영 ----------
function stageHTML(extra = '') {
  return `<div class="stage">
    <video playsinline muted></video>
    <canvas></canvas>
    <div class="banner" id="banner">준비 중…</div>
    <div class="count" id="count" hidden></div>
    <div class="bar" id="bar" hidden><i></i><span></span></div>
    ${extra}
    <div class="stage-btns" id="stageBtns"></div>
  </div>`;
}

async function enterStage() {
  document.body.classList.add('staging');
  try { await document.documentElement.requestFullscreen?.(); } catch { /* 무시 */ }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* 무시 */ }
  await keepAwake(true);
}
async function leaveStage() {
  document.body.classList.remove('staging');
  try { screen.orientation?.unlock?.(); } catch { /* 무시 */ }
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* 무시 */ }
  await keepAwake(false);
  speechSynthesis?.cancel();
}

async function captureScreen() {
  if (!pending) return nav('setup');
  const job = pending;
  const st = store.getSettings();
  setVoice(st.voice);
  setHeader('촬영');
  view.innerHTML = stageHTML();
  const video = $('.stage video'), canvas = $('.stage canvas');
  const banner = $('#banner'), count = $('#count'), bar = $('#bar'), btns = $('#stageBtns');
  let stream = null, cap = null;
  cleanup = async () => { cap?.cancel(); stopStream(stream); await leaveStage(); };

  await enterStage();
  banner.textContent = '자세 인식 AI 불러오는 중… (처음 한 번은 조금 걸려요)';
  const [{ loadPose }, { Capture }] = await Promise.all([lazy.pose(), lazy.capture()]);
  let landmarker;
  try {
    landmarker = await loadPose(st.modelQuality);
  } catch (e) {
    banner.textContent = '자세 인식 AI를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.';
    btns.innerHTML = '<button class="btn" onclick="history.back()">돌아가기</button>';
    return;
  }

  try {
    if (job.source === 'file') await openFile(video, job.file);
    else stream = await openCamera(video, st.cameraId);
  } catch (e) {
    banner.textContent = job.source === 'file' ? e.message : '카메라를 열 수 없어요. 카메라 권한을 허용해 주세요.';
    btns.innerHTML = '<button class="btn" onclick="history.back()">돌아가기</button>';
    return;
  }

  btns.innerHTML = `${job.source === 'camera' ? '<button class="btn ghost" id="now">바로 시작</button>' : ''}<button class="btn ghost" id="cancel">취소</button>`;
  $('#cancel').onclick = () => history.back();

  cap = new Capture({
    video, canvas, landmarker, source: job.source, seconds: Number(st.recordSeconds) || 25,
    onState: (s, info) => {
      if (s === 'aligning') { banner.textContent = info.msg; banner.className = 'banner ' + (info.ok ? 'ok' : ''); }
      if (s === 'countdown') { count.hidden = false; count.textContent = info.n; banner.textContent = '평소처럼 페달을 돌려 주세요'; banner.className = 'banner ok'; }
      if (s === 'recording') { count.hidden = true; bar.hidden = false; banner.textContent = '촬영 중 · 평소처럼 페달을 돌려 주세요'; banner.className = 'banner rec'; $('#now')?.remove(); }
      if (s === 'processing') { bar.hidden = true; banner.textContent = '분석 중…'; banner.className = 'banner'; btns.innerHTML = ''; }
    },
    onProgress: (p, left) => { $('i', bar).style.width = p * 100 + '%'; $('span', bar).textContent = `${left}초`; },
    onDone: async (rec) => {
      try {
        const id = await processRecording(rec, job, st);
        stopStream(stream); stream = null;
        pending = null;
        autoAIFor = st.autoAI && st.apiKey ? id : null;
        location.replace('#/result/' + id);
      } catch (e) {
        console.error(e);
        say('분석에 실패했어요.', { force: true });
        banner.textContent = e.message;
        banner.className = 'banner err';
        btns.innerHTML = '<button class="btn" id="retry">다시 촬영</button><button class="btn ghost" onclick="history.back()">돌아가기</button>';
        $('#retry').onclick = () => render();
      }
    },
  });
  $('#now') && ($('#now').onclick = () => cap.forceStart());
  cap.start();
}

// 녹화 결과 → 분석 → 이미지 생성 → 저장
async function processRecording(rec, job, st) {
  const heightCm = Number(st.heightCm) || null;
  const r = analyzeFrames(rec.frames, { heightCm });
  if (!r.ok) throw new Error(r.error);

  const P = job.posture;
  const nearestImg = (fi) => {
    for (let d = 0; d < 15; d++) {
      for (const k of [fi - d, fi + d]) if (rec.frames[k]?.img != null) return k;
    }
    return null;
  };
  const sOf = (k) => statusOf(P, k, r.metrics[k].value).status;
  const s = rec.scale;
  const images = {};
  const kf = {};
  for (const k of ['bdc', 'tdc', 'three']) kf[k] = nearestImg(r.keyframes[k]);
  if (kf.bdc == null) throw new Error('분석용 장면 이미지를 만들지 못했어요. 다시 촬영해 주세요.');
  const F = (k) => rec.frames[kf[k]];
  const IMG = (k) => rec.images[F(k).img];

  images.bdc = await renderKeyframe(IMG('bdc'), F('bdc').lm, r.side, s, [
    { a: 'hip', b: 'knee', c: 'ankle', status: sOf('kneeExt') },
    { a: 'knee', b: 'ankle', c: 'toe', status: sOf('ankle') },
  ], `6시 · 페달 맨 아래 (무릎 최대 폄 ${fmt(r.metrics.kneeExt.value, 0)}°)`);

  images.tdc = await renderKeyframe(IMG('tdc'), F('tdc').lm, r.side, s, [
    { a: 'hip', b: 'knee', c: 'ankle', status: sOf('kneeFlex') },
    { a: 'shoulder', b: 'hip', c: 'knee', status: sOf('hipClosed') },
  ], `12시 · 페달 맨 위 (고관절 ${fmt(r.metrics.hipClosed.value, 0)}°)`);

  images.three = await renderKeyframe(IMG('three'), F('three').lm, r.side, s, [
    { a: 'shoulder', b: 'elbow', c: 'wrist', status: sOf('elbow') },
    { a: 'elbow', b: 'shoulder', c: 'hip', status: sOf('shoulder') },
  ], `3시 · 페달 앞 (상체 ${fmt(r.metrics.torso.value, 0)}°)`, (ctx, pt, u) => {
    // 무릎 수직선(KOPS)과 상체 기울기
    const knee = pt('knee'), heel = pt('heel'), toe = pt('toe'), hip = pt('hip'), sh = pt('shoulder');
    ctx.setLineDash([10 * u, 8 * u]); ctx.lineWidth = 3 * u; ctx.strokeStyle = STATUS_COLOR[sOf('kops')];
    ctx.beginPath(); ctx.moveTo(knee.x, knee.y); ctx.lineTo(knee.x, Math.max(heel.y, toe.y) + 30 * u); ctx.stroke();
    ctx.setLineDash([]);
    const ball = ballOfFoot(heel, toe);
    ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(ball.x, ball.y, 7 * u, 0, Math.PI * 2); ctx.fill();
    if (r.metrics.kops.value != null) tag(ctx, `무릎-페달 ${r.metrics.kops.value > 0 ? '+' : ''}${fmt(r.metrics.kops.value)}cm`, knee.x, Math.max(heel.y, toe.y) + 60 * u, STATUS_COLOR[sOf('kops')], 22 * u);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2 * u; ctx.setLineDash([6 * u, 6 * u]);
    ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(hip.x + (sh.x - hip.x) * 1.1, hip.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = STATUS_COLOR[sOf('torso')]; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(sh.x, sh.y); ctx.stroke();
    tag(ctx, `상체 ${fmt(torsoAngle(hip, sh), 0)}°`, hip.x + (sh.x - hip.x) * 0.55, hip.y - 26 * u, STATUS_COLOR[sOf('torso')], 22 * u);
  });

  images.traj = await renderTrajectory(IMG('three'), F('three').lm, r.side, s, r.trajectory, r.hipPath,
    `발 궤적 · 골반 움직임${r.metrics.hipBounce.value != null ? ` (상하 ${fmt(r.metrics.hipBounce.value)}cm)` : ''}`);
  images.thumb = await thumb(images.bdc);

  const session = {
    createdAt: Date.now(),
    posture: P, tag: job.tag, setup: job.setup, source: job.source,
    side: r.side, cadence: r.cadence, cycles: r.cycles,
    metrics: r.metrics, pxPerCm: r.pxPerCm, seg: r.seg,
    warnings: r.warnings, quality: r.quality,
    body: { heightCm: st.heightCm, inseamCm: st.inseamCm },
    images, ai: null,
  };
  return store.put('sessions', session);
}

// ---------- 결과 ----------
async function result(id) {
  setHeader('분석 결과');
  const s = await store.get('sessions', Number(id));
  if (!s) { view.innerHTML = '<p class="card">기록을 찾을 수 없어요.</p>'; return; }
  const st = store.getSettings();
  const P = s.posture;
  const imgs = ['bdc', 'tdc', 'three', 'traj'].filter((k) => s.images?.[k]);

  const rows = Object.entries(METRICS).map(([k, def]) => {
    const m = s.metrics[k];
    if (!m || m.value == null) return '';
    const { status, dir } = statusOf(P, k, m.value);
    const range = RANGES[P]?.[k];
    const hint = dir < 0 ? def.low : dir > 0 ? def.high : '';
    return `<details class="metric">
      <summary>
        <span class="mname">${def.label}</span>
        <span class="mval">${fmt(m.value, def.unit === '°' ? 0 : 1)}${def.unit}</span>
        <span class="badge" style="--c:${STATUS_COLOR[status]}">${STATUS_LABEL[status]}</span>
      </summary>
      <p>${def.desc}</p>
      ${range ? `<p class="muted">기준: ${range[0]}~${range[1]}${def.unit} (${POSTURES[P].short})</p>` : ''}
      ${m.sd != null ? `<p class="muted">회전 간 편차 ±${fmt(m.sd)}${def.unit}</p>` : ''}
      ${hint && status !== 'good' ? `<p class="hintline">➜ ${hint}</p>` : ''}
    </details>`;
  }).join('');

  view.innerHTML = `
    <div class="card head">
      <div class="row-top"><b>${POSTURES[P].label}</b>${s.tag !== 'normal' ? `<span class="chip">${TAGS[s.tag]}</span>` : ''}</div>
      <div class="muted">${dateStr(s.createdAt)} · 케이던스 ${s.cadence}rpm · 페달 ${s.cycles}회전 분석 · ${s.side === 'right' ? '오른쪽' : '왼쪽'} 측면</div>
      ${(s.warnings || []).map((w) => `<p class="hint warn">${esc(w)}</p>`).join('')}
    </div>
    <div class="gallery">${imgs.map((k) => `<img data-k="${k}" alt="">`).join('')}</div>
    <h2>🤖 AI 코치</h2>
    <div id="ai" class="card"></div>
    <h2>📐 측정 결과 <small class="muted">항목을 누르면 설명</small></h2>
    <div class="metrics">${rows}</div>
    ${hipCard(s)}
    <h2>🔧 안장 높이 시뮬레이션</h2>
    <div class="card" id="sim"></div>
    <h2>📝 세팅 메모</h2>
    <div class="card" id="setupBox"></div>
    <div class="actions">
      <a class="btn" href="#/compare/${s.id}">이전 기록과 비교</a>
      <a class="btn ghost" href="#/setup">다시 촬영</a>
      <button class="btn danger ghost" id="del">기록 삭제</button>
    </div>`;

  $$('.gallery img').forEach((im) => { im.src = objURL(s.images[im.dataset.k]); im.onclick = () => openViewer(im.src); });
  $('#del').onclick = async () => {
    if (!confirm('이 기록을 삭제할까요? 되돌릴 수 없어요.')) return;
    await store.del('sessions', s.id);
    toast('삭제했어요.');
    location.replace('#/history');
  };
  renderSim(s, st);
  renderSetupBox(s);
  renderAI(s, st);
  if (autoAIFor === s.id) { autoAIFor = null; runAI(s, st); }
}

function hipCard(s) {
  const hb = s.metrics.hipBounce;
  if (!hb) return '';
  const v = hb.value;
  const st = v != null ? statusOf(s.posture, 'hipBounce', v).status : 'info';
  const text = v == null
    ? `골반이 허벅지 길이의 약 ${fmt((hb.relative || 0) * 100, 0)}%만큼 위아래로 움직였어요. 키를 입력하면 cm로 볼 수 있어요.`
    : st === 'good' ? `페달 한 바퀴에 골반이 ${fmt(v)}cm 움직였어요. 안장 위에서 안정적이에요.`
      : `페달 한 바퀴에 골반이 ${fmt(v)}cm 움직였어요. 안장이 높거나, 케이던스가 높을 때 골반이 들썩일 수 있어요.`;
  return `<h2>🔄 골반 흔들림 · 발 궤적</h2>
    <div class="card"><p><span class="badge" style="--c:${STATUS_COLOR[st]}">${STATUS_LABEL[st]}</span> ${text}</p>
    <p class="muted small">발 궤적 이미지에서 노란 선은 발 앞꿈치가 그린 원, 분홍 선은 골반 움직임(3배 확대)이에요. 원이 찌그러지거나 골반 선이 크게 출렁이면 페달링이 불안정하다는 뜻이에요.</p></div>`;
}

function renderSim(s, st) {
  const box = $('#sim');
  const m = s.metrics;
  if (!s.pxPerCm || m.kneeExt.value == null || m.kneeFlex.value == null) {
    box.innerHTML = '<p class="muted">설정에서 <a href="#/settings">키</a>를 입력하고 다시 분석하면 사용할 수 있어요.</p>';
    return;
  }
  const base = { thighCm: s.seg.thighPx / s.pxPerCm, shankCm: s.seg.shankPx / s.pxPerCm, kneeExt: m.kneeExt.value, kneeFlex: m.kneeFlex.value };
  const range = RANGES[s.posture].kneeExt;
  const target = (range[0] + range[1]) / 2;
  const inRange = statusOf(s.posture, 'kneeExt', m.kneeExt.value).status === 'good';
  const rec0 = recommendSaddle(base, target);
  const rec = inRange && Math.abs(rec0) <= 2 ? 0 : rec0;
  const lemond = lemondSaddleHeightMm(Number(s.body?.inseamCm || st.inseamCm));
  box.innerHTML = `
    <p>안장 높이를 바꾸면 무릎 각도가 어떻게 달라지는지 계산해요.</p>
    <input type="range" min="-20" max="20" step="1" value="0" id="simR">
    <div class="simout">
      <div><small>안장 변화</small><b id="simD">0mm</b></div>
      <div><small>무릎 최대 폄 (6시)</small><b id="simE"></b></div>
      <div><small>무릎 최대 굽힘 (12시)</small><b id="simF"></b></div>
    </div>
    <p class="hintline">기준 범위 가운데(${target}°)에 맞추려면 <b>${rec === 0 ? '지금 높이 유지' : `안장을 약 ${Math.abs(rec)}mm ${rec > 0 ? '올리기' : '내리기'}`}</b> (계산값)</p>
    ${lemond ? `<p class="muted small">참고: 인심 기준 LeMond 공식 안장 높이 ≈ ${lemond}mm (BB 중심~안장 윗면)${s.setup?.saddleHeight ? ` · 현재 기록 ${s.setup.saddleHeight}mm` : ''}</p>` : ''}
    <p class="muted small">단순 모델이라 실제와 다를 수 있어요. 한 번에 2~5mm씩 바꾸고 다시 촬영해 확인하세요.</p>`;
  const upd = () => {
    const d = Number($('#simR').value);
    const r = simulateSaddle(base, d);
    const se = statusOf(s.posture, 'kneeExt', r.kneeExt).status, sf = statusOf(s.posture, 'kneeFlex', r.kneeFlex).status;
    $('#simD').textContent = `${d > 0 ? '+' : ''}${d}mm`;
    $('#simE').innerHTML = `${fmt(r.kneeExt, 0)}° <span class="badge" style="--c:${STATUS_COLOR[se]}">${STATUS_LABEL[se]}</span>`;
    $('#simF').innerHTML = `${fmt(r.kneeFlex, 0)}° <span class="badge" style="--c:${STATUS_COLOR[sf]}">${STATUS_LABEL[sf]}</span>`;
  };
  $('#simR').oninput = upd;
  upd();
}

function renderSetupBox(s) {
  const box = $('#setupBox');
  const fields = SETUP_FIELDS.filter((f) => !f[2] || f[2] === s.posture);
  const show = () => {
    const items = fields.filter(([k]) => s.setup?.[k] !== '' && s.setup?.[k] != null).map(([k, l]) => `<li>${l}: <b>${esc(s.setup[k])}</b></li>`).join('');
    box.innerHTML = `${items || s.setup?.memo ? `<ul class="kv">${items}</ul>${s.setup?.memo ? `<p>💬 ${esc(s.setup.memo)}</p>` : ''}` : '<p class="muted">기록된 세팅이 없어요.</p>'}
      <button class="btn small ghost" id="editSetup">수정</button>`;
    $('#editSetup').onclick = edit;
  };
  const edit = () => {
    box.innerHTML = `<div class="form">${fields.map(([k, l]) => `<label>${l}<input type="number" inputmode="decimal" name="${k}" value="${esc(s.setup?.[k] ?? '')}"></label>`).join('')}
      <label class="full">메모<input type="text" name="memo" value="${esc(s.setup?.memo ?? '')}"></label></div>
      <button class="btn small" id="saveSetup">저장</button>`;
    $('#saveSetup').onclick = async () => {
      const o = {};
      $$('input', box).forEach((i) => { o[i.name] = i.type === 'number' ? (i.value === '' ? '' : Number(i.value)) : i.value; });
      s.setup = o;
      await store.put('sessions', s);
      toast('저장했어요.');
      show();
    };
  };
  show();
}

function renderAI(s, st, state = {}) {
  const box = $('#ai');
  if (!box) return;
  if (state.loading) {
    box.innerHTML = '<div class="loading"><span class="spinner"></span> AI가 사진과 수치를 분석하고 있어요… (보통 30초~1분)</div>';
    return;
  }
  if (state.error) {
    box.innerHTML = `<p class="hint warn">${esc(state.error)}</p><button class="btn" id="aiBtn">다시 시도</button> ${!st.apiKey ? '<a class="btn ghost" href="#/settings">설정으로</a>' : ''}`;
    $('#aiBtn').onclick = () => runAI(s, st);
    return;
  }
  const a = s.ai;
  if (!a) {
    box.innerHTML = `<p>측정 결과와 핵심 장면 4장을 Claude에게 보내 교정 조언을 받아요. <span class="muted small">(1회 약 100~200원, 영상 전체는 보내지 않아요)</span></p>
      <button class="btn" id="aiBtn">AI 코치 분석 받기</button>`;
    $('#aiBtn').onclick = () => runAI(s, st);
    return;
  }
  const sev = { low: '낮음', medium: '중간', high: '높음' };
  const sevC = { low: STATUS_COLOR.info, medium: STATUS_COLOR.caution, high: STATUS_COLOR.warn };
  const ov = { good: ['👍 전체적으로 좋아요', STATUS_COLOR.good], minor: ['🙂 작은 개선점이 있어요', STATUS_COLOR.caution], needs_attention: ['🔧 조정이 필요해요', STATUS_COLOR.warn] }[a.overall] || ['', ''];
  box.innerHTML = `
    <div class="overall" style="--c:${ov[1]}">${ov[0]}</div>
    <p class="summary">${esc(a.summary)}</p>
    ${a.adjustments?.length ? `<h3>추천 조정 (우선순위 순)</h3><ol class="adj">${a.adjustments.map((x) => `<li><b>${esc(x.part)} ${esc(x.action)}</b> <span class="amt">${esc(x.amount)}</span><br><small>${esc(x.reason)}</small></li>`).join('')}</ol>` : ''}
    ${a.issues?.length ? `<h3>개선할 점</h3><ul class="issues">${a.issues.map((x) => `<li><span class="badge" style="--c:${sevC[x.severity]}">${sev[x.severity]}</span> <b>${esc(x.title)}</b><br><small>${esc(x.detail)}</small></li>`).join('')}</ul>` : ''}
    ${a.good_points?.length ? `<h3>잘하고 있는 점</h3><ul>${a.good_points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.comparison ? `<h3>이전 기록 · 피로 비교</h3><p>${esc(a.comparison)}</p>` : ''}
    ${a.drills?.length ? `<h3>연습 방법</h3><ul>${a.drills.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.caution ? `<p class="muted small">⚠️ ${esc(a.caution)}</p>` : ''}
    <p class="muted small">분석 모델: ${esc(a.model || '')} · <button class="link" id="aiAgain">다시 분석</button></p>`;
  $('#aiAgain').onclick = () => runAI(s, st);
}

async function runAI(s, st) {
  st = store.getSettings();
  if (!st.apiKey) return renderAI(s, st, { error: '설정에서 Claude API 키를 먼저 입력해 주세요.' });
  renderAI(s, st, { loading: true });
  try {
    const { askCoach } = await lazy.coach();
    const prev = (await store.all('sessions')).find((x) => x.posture === s.posture && x.createdAt < s.createdAt) || null;
    const labels = { bdc: '6시 – 페달 맨 아래, 무릎 최대 폄', tdc: '12시 – 페달 맨 위, 무릎·고관절 가장 접힘', three: '3시 – 페달 앞, 상체·팔·무릎-페달 수직선', traj: '발 궤적(노랑)과 골반 움직임(분홍, 3배 확대)' };
    const images = ['bdc', 'tdc', 'three', 'traj'].filter((k) => s.images[k]).map((k) => ({ label: labels[k], blob: s.images[k] }));
    const ai = await askCoach({ apiKey: st.apiKey, model: st.model, session: s, prev, settings: st, images });
    s.ai = { ...ai, at: Date.now() };
    await store.put('sessions', s);
    if (location.hash === '#/result/' + s.id) renderAI(s, st);
    say('AI 분석이 끝났어요.');
  } catch (e) {
    console.error(e);
    if (location.hash === '#/result/' + s.id) renderAI(s, st, { error: e.message });
  }
}

// ---------- 기록 ----------
async function historyScreen() {
  setHeader('기록 · 비교');
  const sessions = await store.all('sessions');
  const practices = await store.all('practices');
  let filter = 'all';

  const draw = () => {
    const list = sessions.filter((s) => filter === 'all' || s.posture === filter);
    // 같은 날 초반/후반 짝 → 피로 비교
    const pairs = [];
    const byDay = {};
    for (const s of sessions) (byDay[new Date(s.createdAt).toDateString()] ||= []).push(s);
    for (const day of Object.values(byDay)) {
      const early = day.filter((s) => s.tag === 'early');
      for (const late of day.filter((s) => s.tag === 'late')) {
        const e = early.filter((x) => x.posture === late.posture && x.createdAt < late.createdAt)[0];
        if (e) pairs.push([e, late]);
      }
    }
    view.innerHTML = `
      <div class="chips">
        <button class="chip-btn ${filter === 'all' ? 'on' : ''}" data-f="all">전체</button>
        ${Object.entries(POSTURES).map(([k, p]) => `<button class="chip-btn ${filter === k ? 'on' : ''}" data-f="${k}">${p.short}</button>`).join('')}
      </div>
      ${pairs.length ? `<h2>😮‍💨 피로 비교</h2>${pairs.map(([e, l]) => `<a class="card link-card" href="#/compare/${e.id}/${l.id}">${dateStr(e.createdAt).split(' ').slice(0, 2).join(' ')} · ${POSTURES[l.posture].short} · 초반 vs 후반 비교 →</a>`).join('')}` : ''}
      ${filter !== 'all' && list.length >= 2 ? `<h2>📈 변화 추세</h2><div class="trends">${trendCharts(list, filter)}</div>` : ''}
      ${filter === 'all' && sessions.length >= 2 ? '<p class="hint">자세 유형을 고르면 각도 변화 그래프를 볼 수 있어요.</p>' : ''}
      <h2>자세 분석 기록 (${list.length})</h2>
      ${list.length ? list.map(sessionCard).join('') : '<p class="card muted">아직 기록이 없어요. <a href="#/setup">자세 분석</a>을 시작해 보세요.</p>'}
      ${practices.length ? `<h2>🏁 에어로 연습 기록</h2>${practices.map((p) => `<div class="card small">${dateStr(p.createdAt)} · ${Math.round(p.durationS / 60)}분 ${p.durationS % 60}초 · 자세 유지 <b>${p.inPct}%</b> · 평균 상체 ${fmt(p.torsoAvg, 0)}° · 알림 ${p.alerts}회</div>`).join('')}` : ''}`;
    $$('[data-f]').forEach((b) => b.onclick = () => { filter = b.dataset.f; draw(); });
    $$('.sess', view).forEach((a, i) => { const s = list[i]; if (s?.images?.thumb) $('img', a).src = objURL(s.images.thumb); });
  };
  draw();
}

// 항목별 작은 꺾은선 그래프 (한 그래프 = 한 지표, 초록 띠 = 기준 범위)
function trendCharts(list, posture) {
  const keys = ['kneeExt', 'kneeFlex', 'hipClosed', 'torso', 'hipBounce', 'elbow'];
  const pts = [...list].reverse();
  return keys.map((k) => {
    const data = pts.map((s) => ({ t: s.createdAt, v: s.metrics[k]?.value, tag: s.tag, id: s.id })).filter((d) => d.v != null);
    if (data.length < 2) return '';
    const range = RANGES[posture][k];
    const W = 320, H = 150, L = 36, R = 10, T = 12, B = 24;
    const vs = data.map((d) => d.v).concat(range || []);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    const pad = (hi - lo) * 0.15 || 2; lo -= pad; hi += pad;
    const x = (i) => L + (i * (W - L - R)) / (data.length - 1);
    const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
    const u = METRICS[k].unit;
    const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
    return `<figure class="trend">
      <figcaption>${METRICS[k].label} <small>(${u})</small></figcaption>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${METRICS[k].label} 변화">
        ${range ? `<rect x="${L}" y="${y(range[1])}" width="${W - L - R}" height="${Math.max(0, y(range[0]) - y(range[1]))}" class="band"/>` : ''}
        ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${L - 6}" y="${y(t) + 4}" class="ax" text-anchor="end">${fmt(t, u === '°' ? 0 : 1)}</text>`).join('')}
        <polyline points="${data.map((d, i) => `${x(i)},${y(d.v)}`).join(' ')}" class="ln"/>
        ${data.map((d, i) => `<a href="#/result/${d.id}"><circle cx="${x(i)}" cy="${y(d.v)}" r="5" class="dot ${d.tag}"><title>${new Date(d.t).toLocaleDateString('ko-KR')} ${TAGS[d.tag]}: ${fmt(d.v)}${u}</title></circle><circle cx="${x(i)}" cy="${y(d.v)}" r="14" class="hit"/></a>`).join('')}
        <text x="${L}" y="${H - 6}" class="ax">${new Date(data[0].t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</text>
        <text x="${W - R}" y="${H - 6}" class="ax" text-anchor="end">${new Date(data[data.length - 1].t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}</text>
      </svg>
    </figure>`;
  }).join('') + '<p class="muted small">초록 띠 = 기준 범위 · 점을 누르면 해당 기록으로 이동 · 테두리 점 = 운동 후반 촬영</p>';
}

// ---------- 비교 ----------
async function compare(aId, bId) {
  setHeader('기록 비교');
  const sessions = await store.all('sessions');
  if (sessions.length < 2) { view.innerHTML = '<p class="card">비교하려면 기록이 2개 이상 필요해요.</p>'; return; }
  let B = sessions.find((s) => s.id === Number(bId)) || sessions.find((s) => s.id === Number(aId)) || sessions[0];
  let A = bId ? sessions.find((s) => s.id === Number(aId)) : sessions.find((s) => s.id !== B.id && s.posture === B.posture && s.createdAt < B.createdAt);
  A ||= sessions.find((s) => s.id !== B.id);
  if (A.createdAt > B.createdAt) [A, B] = [B, A];
  let frame = 'bdc';

  const opt = (sel) => sessions.map((s) => `<option value="${s.id}" ${s.id === sel.id ? 'selected' : ''}>${dateStr(s.createdAt)} · ${POSTURES[s.posture].short}${s.tag !== 'normal' ? ' · ' + TAGS[s.tag] : ''}</option>`).join('');
  const draw = () => {
    const fatigue = A.tag === 'early' && B.tag === 'late';
    const rows = Object.entries(METRICS).map(([k, def]) => {
      const a = A.metrics[k]?.value, b = B.metrics[k]?.value;
      if (a == null && b == null) return '';
      const sa = statusOf(B.posture, k, a).status, sb = statusOf(B.posture, k, b).status;
      const d = a != null && b != null ? b - a : null;
      const rank = { good: 0, info: 0, caution: 1, warn: 2 };
      const better = d == null ? '' : rank[sb] < rank[sa] ? 'up' : rank[sb] > rank[sa] ? 'down' : '';
      return `<tr><td>${def.label}</td>
        <td><span class="dotc" style="--c:${STATUS_COLOR[sa]}"></span>${fmt(a, 1)}</td>
        <td><span class="dotc" style="--c:${STATUS_COLOR[sb]}"></span>${fmt(b, 1)}</td>
        <td class="${better}">${d == null ? '–' : (d > 0 ? '+' : '') + fmt(d, 1) + def.unit}${better === 'up' ? ' ✅' : better === 'down' ? ' ⚠️' : ''}</td></tr>`;
    }).join('');
    const setupDiff = SETUP_FIELDS.map(([k, l]) => {
      const a = A.setup?.[k], b = B.setup?.[k];
      if ((a === '' || a == null) && (b === '' || b == null)) return '';
      return `<tr><td>${l}</td><td>${esc(a ?? '–')}</td><td>${esc(b ?? '–')}</td><td>${a !== b && a !== '' && b !== '' && a != null && b != null ? `${b - a > 0 ? '+' : ''}${b - a}` : ''}</td></tr>`;
    }).join('');
    view.innerHTML = `
      ${fatigue ? '<p class="notice">😮‍💨 피로 비교: 운동 초반(A)과 후반(B)의 자세 차이를 보여줘요.</p>' : ''}
      <div class="form two">
        <label>A (이전)<select id="selA">${opt(A)}</select></label>
        <label>B (이후)<select id="selB">${opt(B)}</select></label>
      </div>
      ${A.posture !== B.posture ? '<p class="hint warn">자세 유형이 달라요. 판정은 B의 자세 유형 기준이에요.</p>' : ''}
      <div class="chips">${[['bdc', '6시'], ['tdc', '12시'], ['three', '3시'], ['traj', '궤적']].map(([k, l]) => `<button class="chip-btn ${frame === k ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
      <div class="pair"><figure><img id="imA" alt=""><figcaption>A</figcaption></figure><figure><img id="imB" alt=""><figcaption>B</figcaption></figure></div>
      <table class="cmp"><thead><tr><th>항목</th><th>A</th><th>B</th><th>변화</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="muted small">✅ 기준 범위 쪽으로 좋아짐 · ⚠️ 기준에서 멀어짐</p>
      ${setupDiff ? `<h2>세팅 변화</h2><table class="cmp"><thead><tr><th>세팅</th><th>A</th><th>B</th><th>차이</th></tr></thead><tbody>${setupDiff}</tbody></table>` : ''}
      ${(A.setup?.memo || B.setup?.memo) ? `<p class="small">A 메모: ${esc(A.setup?.memo || '–')}<br>B 메모: ${esc(B.setup?.memo || '–')}</p>` : ''}`;
    for (const [el, s] of [['#imA', A], ['#imB', B]]) {
      const im = $(el);
      if (s.images?.[frame]) { im.src = objURL(s.images[frame]); im.onclick = () => openViewer(im.src); }
    }
    $('#selA').onchange = (e) => { A = sessions.find((s) => s.id === Number(e.target.value)); draw(); };
    $('#selB').onchange = (e) => { B = sessions.find((s) => s.id === Number(e.target.value)); draw(); };
    $$('[data-k]').forEach((b) => b.onclick = () => { frame = b.dataset.k; draw(); });
  };
  draw();
}

// ---------- 에어로 연습 ----------
let aeroOpts = { mode: 'calibrate', minutes: 5 };
async function aeroSetup() {
  setHeader('에어로 자세 연습');
  const draw = () => {
    view.innerHTML = `
      <p>TT바에 팔을 올린 에어로 자세를 얼마나 잘 유지하는지 실시간으로 확인해요. 상체나 머리가 들리면 음성으로 알려줘요.</p>
      <h2>기준 자세</h2>
      <div class="choices">
        <button class="choice ${aeroOpts.mode === 'calibrate' ? 'on' : ''}" data-m="calibrate"><b>내 자세를 기준으로 (추천)</b><small>시작 후 5초 동안 가장 좋은 에어로 자세를 잡으면 그걸 기준으로 삼아요.</small></button>
        <button class="choice ${aeroOpts.mode === 'fixed' ? 'on' : ''}" data-m="fixed"><b>일반 TT 기준</b><small>상체 25° 이하 유지</small></button>
      </div>
      <h2>연습 시간</h2>
      <div class="chips">${[1, 3, 5, 10, 20, 0].map((m) => `<button class="chip-btn ${aeroOpts.minutes === m ? 'on' : ''}" data-min="${m}">${m ? m + '분' : '제한 없음'}</button>`).join('')}</div>
      <p class="hint">카메라는 자세 분석과 똑같이 측면에 두세요. 화면은 TV로 미러링하면 보기 편해요.</p>
      <button class="btn big" id="go">연습 시작</button>`;
    $$('[data-m]').forEach((b) => b.onclick = () => { aeroOpts.mode = b.dataset.m; draw(); });
    $$('[data-min]').forEach((b) => b.onclick = () => { aeroOpts.minutes = Number(b.dataset.min); draw(); });
    $('#go').onclick = () => { unlockVoice(); nav('aero-run'); };
  };
  draw();
}

async function aeroRun() {
  const st = store.getSettings();
  setVoice(st.voice);
  setHeader('에어로 연습');
  view.innerHTML = stageHTML(`<div class="hud" id="hud" hidden>
      <div><small>상체</small><b id="hT">–</b></div>
      <div><small>머리</small><b id="hH">–</b></div>
      <div><small>자세 유지</small><b id="hP">–</b></div>
      <div><small>시간</small><b id="hTime">–</b></div>
    </div>`);
  const video = $('.stage video'), canvas = $('.stage canvas'), banner = $('#banner'), btns = $('#stageBtns'), count = $('#count');
  let stream = null, pr = null;
  cleanup = async () => { pr?.cancel(); stopStream(stream); await leaveStage(); };
  await enterStage();
  banner.textContent = '자세 인식 AI 불러오는 중…';
  const [{ loadPose }, { AeroPractice }] = await Promise.all([lazy.pose(), lazy.aero()]);
  let landmarker;
  try {
    landmarker = await loadPose(st.modelQuality);
    stream = await openCamera(video, st.cameraId);
  } catch {
    banner.textContent = '카메라 또는 자세 인식 AI를 열 수 없어요. 권한과 인터넷 연결을 확인해 주세요.';
    btns.innerHTML = '<button class="btn" onclick="history.back()">돌아가기</button>';
    return;
  }
  btns.innerHTML = '<button class="btn ghost" id="stop">종료</button>';
  const hud = $('#hud');
  hud.hidden = false;
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  pr = new AeroPractice({
    video, canvas, landmarker, minutes: aeroOpts.minutes,
    target: aeroOpts.mode === 'calibrate' ? { mode: 'calibrate' } : { mode: 'fixed', torsoMax: 25, headMax: 35 },
    onUpdate: (u) => {
      if (u.missing) { banner.textContent = '몸이 잘 보이지 않아요. 카메라 위치를 확인해 주세요.'; banner.className = 'banner'; return; }
      $('#hT').textContent = u.torso != null ? Math.round(u.torso) + '°' : '–';
      $('#hH').textContent = u.head != null ? Math.round(u.head) + '%' : '–';
      if (u.phase === 'calibrating') {
        count.hidden = false; count.textContent = u.left;
        banner.textContent = '가장 좋은 에어로 자세를 유지해 주세요'; banner.className = 'banner ok';
        return;
      }
      count.hidden = true;
      $('#hP').textContent = Math.round(u.pct) + '%';
      $('#hTime').textContent = u.left != null ? mmss(u.left) : mmss(u.elapsed);
      banner.textContent = u.inPos ? `좋아요! 자세 유지 중 (상체 기준 ${Math.round(u.target.torsoMax)}° 이하)` : !u.torsoOk ? '상체가 들렸어요 ⬇️' : '머리가 들렸어요 ⬇️';
      banner.className = 'banner ' + (u.inPos ? 'ok' : 'err');
    },
    onDone: async (sum) => {
      stopStream(stream); stream = null;
      const rec = { createdAt: Date.now(), ...sum };
      await store.put('practices', rec);
      await leaveStage();
      view.innerHTML = `<div class="card center">
        <h2>🏁 연습 완료</h2>
        <div class="simout">
          <div><small>시간</small><b>${Math.floor(sum.durationS / 60)}분 ${sum.durationS % 60}초</b></div>
          <div><small>자세 유지</small><b>${sum.inPct}%</b></div>
          <div><small>평균 상체</small><b>${fmt(sum.torsoAvg, 0)}°</b></div>
          <div><small>알림</small><b>${sum.alerts}회</b></div>
        </div>
        ${sum.target?.baseTorso != null ? `<p class="muted">기준 자세: 상체 ${fmt(sum.target.baseTorso, 0)}°</p>` : ''}
        <a class="btn" href="#/aero">다시 연습</a> <a class="btn ghost" href="#/">처음으로</a></div>`;
      cleanup = null;
    },
  });
  $('#stop').onclick = () => pr.finish();
  pr.start();
}

// ---------- 설정 ----------
async function settings() {
  setHeader('설정');
  const st = store.getSettings();
  const { MODELS } = await lazy.coach().catch(() => ({ MODELS: { 'claude-opus-5-5': 'Claude Opus 5.5', 'claude-sonnet-5-5': 'Claude Sonnet 5.5' } }));
  const cams = await listCameras();
  view.innerHTML = `
    <h2>🤖 Claude AI</h2>
    <div class="card form">
      <label class="full">API 키
        <div class="inline"><input type="password" id="apiKey" value="${esc(st.apiKey)}" placeholder="sk-ant-..." autocomplete="off"><button class="btn small ghost" id="showKey">보기</button></div>
      </label>
      <p class="hint full">console.anthropic.com → API Keys에서 만들 수 있어요. 키는 <b>이 폰 안에만</b> 저장돼요.</p>
      <label class="full">모델<select id="model">${Object.entries(MODELS).map(([k, l]) => `<option value="${k}" ${k === st.model ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="check full"><input type="checkbox" id="autoAI" ${st.autoAI ? 'checked' : ''}> 촬영 후 AI 분석 자동 실행</label>
    </div>
    <h2>📏 신체 정보</h2>
    <div class="card form">
      <label>키 (cm)<input type="number" inputmode="decimal" id="heightCm" value="${esc(st.heightCm)}"></label>
      <label>인심 (cm)<input type="number" inputmode="decimal" id="inseamCm" value="${esc(st.inseamCm)}"></label>
      <p class="hint full">인심: 맨발로 벽에 붙어 서서 다리 사이에 책을 끼워 올린 높이(바닥~책 윗면).</p>
    </div>
    <h2>📷 촬영</h2>
    <div class="card form">
      <label>촬영 시간<select id="recordSeconds">${[20, 25, 30, 40].map((s) => `<option ${Number(st.recordSeconds) === s ? 'selected' : ''} value="${s}">${s}초</option>`).join('')}</select></label>
      <label>자세 인식 정확도<select id="modelQuality"><option value="full" ${st.modelQuality === 'full' ? 'selected' : ''}>보통 (빠름)</option><option value="heavy" ${st.modelQuality === 'heavy' ? 'selected' : ''}>높음 (느림)</option></select></label>
      <label class="full">카메라<select id="cameraId"><option value="">후면 기본 카메라</option>${cams.map((c, i) => `<option value="${esc(c.deviceId)}" ${c.deviceId === st.cameraId ? 'selected' : ''}>${esc(c.label || '카메라 ' + (i + 1))}</option>`).join('')}</select></label>
      ${cams.some((c) => c.label) ? '' : '<p class="hint full">카메라 이름은 한 번 촬영해서 권한을 허용한 뒤에 보여요. 광각 카메라를 고르면 가까이서도 전신이 들어와요.</p>'}
      <label class="check full"><input type="checkbox" id="voice" ${st.voice ? 'checked' : ''}> 음성 안내</label>
    </div>
    <button class="btn big" id="save">저장</button>
    <h2>💾 백업</h2>
    <div class="card">
      <p class="small">기록은 이 폰의 브라우저 안에만 있어요. 브라우저 데이터를 지우면 사라지니 가끔 백업해 두세요.</p>
      <button class="btn ghost" id="exp">백업 파일 만들기</button>
      <label class="btn ghost">백업 불러오기<input type="file" accept="application/json" id="imp" hidden></label>
    </div>
    <p class="muted center small">오늘의 자전거 v${APP_VERSION}</p>`;

  $('#showKey').onclick = (e) => { e.preventDefault(); const i = $('#apiKey'); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('#save').onclick = () => {
    store.saveSettings({
      apiKey: $('#apiKey').value.trim(), model: $('#model').value, autoAI: $('#autoAI').checked,
      heightCm: $('#heightCm').value, inseamCm: $('#inseamCm').value,
      recordSeconds: Number($('#recordSeconds').value), modelQuality: $('#modelQuality').value,
      cameraId: $('#cameraId').value, voice: $('#voice').checked,
    });
    toast('저장했어요.');
  };
  $('#exp').onclick = async () => {
    const data = await store.exportAll();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `오늘의자전거-백업-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast('백업 파일을 저장했어요.');
  };
  $('#imp').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const n = await store.importAll(JSON.parse(await f.text()));
      toast(`${n}개 기록을 불러왔어요.`);
    } catch (err) { toast(err.message || '불러오지 못했어요.'); }
  };
}

// ---------- 촬영 가이드 ----------
function guide() {
  setHeader('촬영 가이드');
  view.innerHTML = `
    <div class="card">
      <svg viewBox="0 0 400 190" class="diagram" role="img" aria-label="카메라 배치도: 자전거 옆 2~3m, 엉덩이 높이">
        <line x1="10" y1="170" x2="390" y2="170" stroke="#475569" stroke-width="2"/>
        <circle cx="90" cy="140" r="28" fill="none" stroke="#94a3b8" stroke-width="4"/>
        <circle cx="210" cy="140" r="28" fill="none" stroke="#94a3b8" stroke-width="4"/>
        <path d="M90 140 L140 140 L120 95 L200 95 L210 140 M140 140 L200 95 M120 95 L115 82 M200 95 L205 80 L222 80" fill="none" stroke="#94a3b8" stroke-width="4"/>
        <rect x="80" y="160" width="140" height="8" fill="#334155"/>
        <text x="150" y="186" fill="#94a3b8" font-size="12" text-anchor="middle">스마트로라</text>
        <g transform="translate(330 100)"><rect x="-12" y="-9" width="24" height="18" rx="3" fill="#38bdf8"/><line x1="0" y1="9" x2="-10" y2="70" stroke="#64748b" stroke-width="2"/><line x1="0" y1="9" x2="10" y2="70" stroke="#64748b" stroke-width="2"/></g>
        <line x1="230" y1="100" x2="315" y2="100" stroke="#38bdf8" stroke-dasharray="5 5"/>
        <text x="272" y="92" fill="#38bdf8" font-size="13" text-anchor="middle">2~3m</text>
        <text x="330" y="80" fill="#e2e8f0" font-size="12" text-anchor="middle">엉덩이 높이</text>
      </svg>
    </div>
    <h2>📷 카메라 위치</h2>
    <ul class="card guide">
      <li><b>자전거 바로 옆(측면)</b>에서 정확히 90°로 찍어요. 비스듬하면 각도가 틀어져요.</li>
      <li><b>체인 쪽(오른쪽)</b> 촬영을 추천해요. 반대쪽도 자동으로 인식해요.</li>
      <li>카메라 높이는 <b>안장~엉덩이 높이</b>, 거리는 <b>2~3m</b>.</li>
      <li>폰은 <b>가로</b>로, 머리부터 발끝·앞바퀴 축까지 다 보이게.</li>
      <li>삼각대 또는 <b>폴드 플렉스 모드</b>(반쯤 접어 세우기)로 고정해요.</li>
    </ul>
    <h2>👕 촬영 조건</h2>
    <ul class="card guide">
      <li>몸에 붙는 옷 (헐렁하면 관절 위치 인식이 흔들려요).</li>
      <li>밝은 조명, 뒤에 창문(역광)은 피하기.</li>
      <li>워밍업 후, <b>평소 훈련 강도와 케이던스</b>로 페달링.</li>
      <li>TT 분석은 <b>TT바 패드에 팔꿈치를 올린 자세</b>로.</li>
    </ul>
    <h2>📺 TV로 보기 (삼성 스마트 TV)</h2>
    <ul class="card guide">
      <li>폰 화면 위에서 아래로 두 번 내려 <b>빠른 설정 → Smart View</b> → TV 선택.</li>
      <li>앱이 촬영 중에는 자동으로 전체 화면·가로 모드가 돼요.</li>
      <li>TV에서 관절 뼈대가 <b>초록색</b>이 되면 위치가 맞은 거예요. 음성으로도 알려줘요.</li>
    </ul>
    <h2>🔁 추천 루틴</h2>
    <ul class="card guide">
      <li>세팅 변경 전후로 촬영해서 <b>기록 비교</b>.</li>
      <li>긴 훈련 날에는 <b>운동 초반 / 후반</b>으로 찍어서 피로 비교.</li>
      <li>안장 조정은 한 번에 <b>2~5mm</b>씩.</li>
    </ul>
    <a class="btn big" href="#/setup">자세 분석 시작</a>`;
}

const routes = { '': home, setup, capture: captureScreen, result, history: historyScreen, compare, aero: aeroSetup, 'aero-run': aeroRun, settings, guide };

// 서비스 워커 (오프라인 · 홈 화면 앱)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
render();
