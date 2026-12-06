// 오늘의 자전거 – 화면 구성과 흐름
import { POSTURES, TAGS, METRICS, RANGES, statusOf, STATUS_LABEL, STATUS_COLOR } from './references.js';
import { analyzeFrames, ballOfFoot, torsoAngle } from './analysis.js';
import { simulateSaddle, recommendSaddle, lemondSaddleHeightMm, barChanges } from './sim.js';
import { SETUP_FIELDS, GEO_FIELDS, CATS, isEmpty } from './fields.js';
import { mountEditor, setupSummaryHTML } from './bikeui.js';
import { PEDALS, SYMPTOMS, FOOT_FIELDS, SOLE_TIPS, soleSVG, guideSteps, cleatLabel, isReplaceDue, monthsSince, shoeChanges } from './cleat.js';
import * as store from './store.js';
import { openCamera, openFile, stopStream, keepAwake, say, setVoice, unlockVoice, listCameras } from './media.js';
import { renderKeyframe, renderTrajectory, thumb, tag } from './draw.js';

import { APP_VERSION, APP_DATE, CHANGELOG } from './version.js';
import { qBtn, helpBox, wireHelp } from './help.js';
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
const lazy = { pose: () => import('./pose.js'), capture: () => import('./capture.js'), ride: () => import('./ride.js'), ridecore: () => import('./ridecore.js'), coach: () => import('./coach.js') };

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

// 화면 맨 아래 버전 표시 + 변경 내역
$('#verBtn').textContent = `오늘의 자전거 v${APP_VERSION} · ${APP_DATE} 업데이트 · 변경 내역 ›`;
$('#clBody').innerHTML = CHANGELOG.map((c, i) => `<section class="cl-ver">
  <h3>v${esc(c.version)} <small class="muted">${esc(c.date)}</small>${i === 0 ? ' <span class="chip">현재</span>' : ''}</h3>
  <ul>${c.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('');
$('#verBtn').addEventListener('click', () => { $('#changelog').hidden = false; $('#clClose').focus(); });
$('#clClose').addEventListener('click', () => { $('#changelog').hidden = true; });
$('#changelog').addEventListener('click', (e) => { if (e.target.id === 'changelog') $('#changelog').hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#changelog').hidden = true; });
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
  const due = (await store.all('shoes')).filter((s) => isReplaceDue(s));
  view.innerHTML = `
    <section class="hero">
      <h1>오늘의 자전거</h1>
      <p>실내 트레이닝 · AI 자세 코치</p>
    </section>
    ${!st.apiKey ? `<a class="notice" href="#/settings">⚠️ AI 코치를 쓰려면 <b>설정</b>에서 Claude API 키를 입력해 주세요.</a>` : ''}
    ${!st.heightCm ? `<a class="notice" href="#/settings">📏 <b>설정</b>에서 키·인심을 입력하면 cm 단위 분석과 안장 시뮬레이션을 쓸 수 있어요.</a>` : ''}
    ${due.map((s) => `<a class="notice" href="#/shoe/${s.id}">👟 <b>${esc(s.name)}</b> 클릿을 ${Math.floor(monthsSince(s.installedAt))}개월째 쓰고 있어요. 닳았는지 확인해 보세요.</a>`).join('')}
    <div class="menu">
      <a class="menu-item primary" href="#/setup"><span class="ico">📷</span><b>자세 분석</b><small>측면 촬영 → 각도 측정 → AI 교정 조언</small></a>
      <a class="menu-item" href="#/ride"><span class="ico">🎯</span><b>라이딩 자세 점검</b><small>잘 타고 있는지 실시간 음성 코칭 · 로드 · TT</small></a>
      <a class="menu-item" href="#/bikes"><span class="ico">🚲</span><b>내 자전거</b><small>지오메트리 · 현재 세팅 · 핸들 위치</small></a>
      <a class="menu-item" href="#/cleat"><span class="ico">👟</span><b>클릿</b><small>장착 가이드 · 내 신발 · 교체 알림</small></a>
      <a class="menu-item" href="#/history"><span class="ico">📈</span><b>기록 · 비교</b><small>이전 분석 비교, 피로 비교, 변화 그래프</small></a>
      <a class="menu-item" href="#/guide"><span class="ico">🧭</span><b>촬영 가이드</b><small>카메라 위치 · TV 미러링 · 폴드 플렉스 모드</small></a>
      <a class="menu-item" href="#/settings"><span class="ico">⚙️</span><b>설정</b><small>API 키 · 신체 정보 · 음성 · 백업</small></a>
    </div>
    ${last ? `<h2>최근 분석</h2>${sessionCard(last)}` : ''}
    <p class="muted center small">트레이닝 대시보드 · 기기 연결은 다음 업데이트에서 추가돼요</p>`;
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
      <div class="muted small">${dateStr(s.createdAt)}${s.bike?.name ? ' · ' + esc(s.bike.name) : ''} · ${s.cadence}rpm ${ai ? '· ' + ai : ''}</div>
      <div class="pills">${pill('kneeExt')}${pill('hipClosed')}${pill('torso')}</div>
    </div></a>`;
}

// ---------- 분석 준비 ----------
async function setup() {
  setHeader('자세 분석 준비');
  const st = store.getSettings();
  const sessions = await store.all('sessions');
  const bikes = await store.all('bikes');
  const shoes = await store.all('shoes');
  let shoeId = pending?.shoeId !== undefined ? pending.shoeId : (shoes.some((x) => x.id === st.lastShoeId) ? st.lastShoeId : shoes[0]?.id ?? null);
  let bikeId = pending?.bikeId ?? (bikes.some((b) => b.id === st.lastBikeId) ? st.lastBikeId : bikes[0]?.id ?? null);
  let posture = pending?.posture || sessions[0]?.posture || 'road_comfort';
  let tag_ = 'normal';
  let source = 'camera';
  let file = null;
  let formCache = null;
  let editor = null;

  const bikeOf = () => bikes.find((b) => b.id === bikeId) || null;
  const initialSetup = () => {
    const b = bikeOf();
    if (b?.setup && Object.values(b.setup).some((v) => !isEmpty(v))) return { ...b.setup, memo: '' };
    const mine = (s) => (b ? s.bikeId === b.id : true);
    const last = sessions.find((s) => mine(s) && s.posture === posture) || sessions.find(mine);
    return last?.setup ? { ...last.setup, memo: '' } : {};
  };

  const draw = () => {
    const b = bikeOf();
    const hasGeo = Object.values(b?.geometry || {}).some((v) => !isEmpty(v));
    view.innerHTML = `
      <h2>1. 자전거</h2>
      ${bikes.length ? `<div class="bike-pick">${bikes.map((x) => `<button class="chip-btn ${x.id === bikeId ? 'on' : ''}" data-b="${x.id}">🚲 ${esc(x.name)}</button>`).join('')}
        <a class="chip-btn" href="#/bikes">관리</a></div>
        ${b ? `<p class="hint">${b.size ? '사이즈 ' + esc(b.size) + ' · ' : ''}${b.clipOn ? '클립온 에어로바 사용 · ' : ''}지오메트리 ${hasGeo ? '입력됨 ✅' : '없음'}</p>` : ''}`
        : '<a class="notice" href="#/bike/new">🚲 <b>내 자전거</b>를 등록하면 지오메트리와 세팅을 자동으로 불러오고, AI가 더 구체적으로 조언해요. (눌러서 등록)</a>'}
      ${shoes.length ? `<div class="bike-pick"><span class="muted small">👟 신발</span>${shoes.map((x) => `<button class="chip-btn ${x.id === shoeId ? 'on' : ''}" data-sh="${x.id}">${esc(x.name)}</button>`).join('')}<button class="chip-btn ${shoeId == null ? 'on' : ''}" data-sh="">선택 안 함</button></div>`
        : '<p class="hint">👟 <a href="#/shoe/new">신발·클릿</a>을 등록하면 AI가 클릿 위치도 함께 봐요.</p>'}
      <h2>2. 자세 유형</h2>
      <div class="choices">
        ${Object.entries(POSTURES).map(([k, p]) => `<button class="choice ${k === posture ? 'on' : ''}" data-p="${k}"><b>${p.label}</b><small>${p.desc}</small></button>`).join('')}
      </div>
      ${posture === 'tt' ? '<p class="hint">TT바 패드에 팔꿈치를 올린 에어로 자세로 촬영해 주세요.</p>' : ''}
      <h2>3. 촬영 시점</h2>
      <div class="chips">
        ${Object.entries(TAGS).map(([k, l]) => `<button class="chip-btn ${k === tag_ ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}
      </div>
      <p class="hint">운동 초반과 후반에 각각 찍으면 <b>피로할 때 자세가 어떻게 무너지는지</b> 비교할 수 있어요.</p>
      <h2>4. 현재 세팅 <small class="muted">(선택 · ${b ? '자전거에 저장된 값을 불러왔어요' : '입력하면 비교·AI 조언이 정확해져요'})</small></h2>
      <div class="card" id="setupEd"></div>
      <h2>5. 촬영 방법</h2>
      <div class="chips">
        <button class="chip-btn ${source === 'camera' ? 'on' : ''}" data-s="camera">📷 카메라로 촬영 (${st.recordSeconds}초)</button>
        <button class="chip-btn ${source === 'file' ? 'on' : ''}" data-s="file">🎞️ 동영상 파일로 분석</button>
      </div>
      ${source === 'file' ? `<label class="file">${file ? '✅ ' + esc(file.name) : '동영상 선택 (측면, 15초 이상)'}<input type="file" accept="video/*" id="file"></label>` : ''}
      ${!st.heightCm ? '<p class="hint warn">설정에서 키를 입력하지 않으면 cm 단위 지표와 안장 시뮬레이션이 빠져요.</p>' : ''}
      <button class="btn big" id="go">촬영 준비 시작</button>
      <p class="center small"><a href="#/guide">촬영 가이드 보기</a></p>`;

    editor = mountEditor($('#setupEd'), { kind: 'setup', values: formCache || initialSetup(), posture, clipOn: !!b?.clipOn });
    const keep = () => { formCache = editor.read(); };
    $$('[data-b]').forEach((x) => x.onclick = () => { bikeId = Number(x.dataset.b); formCache = null; draw(); });
    $$('[data-sh]').forEach((x) => x.onclick = () => { keep(); shoeId = x.dataset.sh ? Number(x.dataset.sh) : null; draw(); });
    $$('[data-p]').forEach((x) => x.onclick = () => { keep(); posture = x.dataset.p; draw(); });
    $$('[data-t]').forEach((x) => x.onclick = () => { keep(); tag_ = x.dataset.t; draw(); });
    $$('[data-s]').forEach((x) => x.onclick = () => { keep(); source = x.dataset.s; draw(); });
    $('#file')?.addEventListener('change', (e) => { keep(); file = e.target.files[0] || null; draw(); });
    $('#go').onclick = async () => {
      if (source === 'file' && !file) return toast('동영상 파일을 먼저 선택해 주세요.');
      unlockVoice();
      const setupVals = editor.read();
      const bk = bikeOf();
      if (bk) {
        bk.setup = { ...setupVals, memo: '' };
        await store.put('bikes', bk);
        store.saveSettings({ lastBikeId: bk.id });
      }
      if (shoeId != null) store.saveSettings({ lastShoeId: shoeId });
      pending = { posture, tag: tag_, setup: setupVals, source, file, bikeId: bk?.id ?? null, shoeId };
      nav('capture');
    };
  };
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

// 전체 화면·화면 켜짐 요청이 응답 없이 멈춰도 1.5초 뒤엔 넘어간다
const atMost = (p, ms = 1500) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);
async function enterStage() {
  document.body.classList.add('staging');
  await atMost(document.documentElement.requestFullscreen?.());
  await atMost(screen.orientation?.lock?.('landscape'));
  await atMost(keepAwake(true));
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

  const bk = job.bikeId != null ? await store.get('bikes', job.bikeId) : null;
  const bikeSnap = bk ? { name: bk.name, model: bk.model, size: bk.size, clipOn: !!bk.clipOn, geometry: bk.geometry || {} } : null;
  const sh = job.shoeId != null ? await store.get('shoes', job.shoeId) : null;
  const shoeSnap = sh ? { name: sh.name, pedal: sh.pedal, float: sh.float, left: sh.left, right: sh.right, installedAt: sh.installedAt, symptoms: sh.symptoms, memo: sh.memo } : null;
  const session = {
    createdAt: Date.now(),
    posture: P, tag: job.tag, setup: job.setup, source: job.source,
    bikeId: job.bikeId ?? null, bike: bikeSnap,
    shoeId: job.shoeId ?? null, shoe: shoeSnap,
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
    <h2>🚲 핸들 위치 시뮬레이션</h2>
    <div class="card" id="barsim"></div>
    <h2>📝 세팅</h2>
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
  renderBarSim(s);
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
  const clipOn = !!s.bike?.clipOn;
  const show = () => {
    box.innerHTML = `${s.bike?.name ? `<p class="small muted">🚲 ${esc(s.bike.name)}${s.bike.size ? ' · ' + esc(s.bike.size) : ''}${clipOn ? ' · 클립온' : ''}</p>` : ''}
      ${s.shoe ? `<p class="small muted">👟 ${esc(s.shoe.name)} · ${esc(cleatLabel(s.shoe))}</p>` : ''}
      ${setupSummaryHTML(s.setup, s.posture, clipOn)}
      <button class="btn small ghost" id="editSetup">그림 보며 수정</button>`;
    $('#editSetup').onclick = edit;
  };
  const edit = () => {
    box.innerHTML = '<div id="ed"></div><button class="btn small" id="saveSetup">저장</button> <button class="btn small ghost" id="cancelSetup">취소</button>';
    const ed = mountEditor($('#ed', box), { kind: 'setup', values: s.setup || {}, posture: s.posture, clipOn });
    $('#cancelSetup').onclick = show;
    $('#saveSetup').onclick = async () => {
      s.setup = ed.read();
      await store.put('sessions', s);
      toast('저장했어요.');
      show();
      renderBarSim(s);
    };
  };
  show();
}

// 핸들 위치 시뮬레이션 (지오메트리 + 스템 + 스페이서)
function barSimHTML(geo, setup) {
  const bc = barChanges(geo, setup);
  if (!bc) return null;
  const sign = (v) => (v > 0 ? '+' : '') + v;
  return `<p class="small">BB 기준 핸들바 위치: <b>앞 ${Math.round(bc.base.x)}mm · 위 ${Math.round(bc.base.y)}mm</b>${bc.base.assumedStemAngle ? ' <span class="muted">(스템 각도 −6° 가정)</span>' : ''}</p>
    <table class="barsim"><thead><tr><th>바꾸면</th><th>핸들 앞뒤</th><th>핸들 높이</th></tr></thead><tbody>
    ${bc.cases.map((c) => `<tr class="${c.disabled ? 'disabled' : ''}"><td>${CATS[c.cat].icon} ${c.label}${c.note ? `<br><small class="muted">${c.note}</small>` : ''}</td><td>${sign(c.dx)}mm</td><td>${sign(c.dy)}mm</td></tr>`).join('')}
    </tbody></table>
    <p class="muted small">핸들이 앞(+)으로 가면 상체가 낮아지고 팔이 더 뻗어지며, 위(+)로 가면 상체가 세워지고 고관절이 열려요. 헤드셋 캡 10mm·스템 클램프 40mm를 가정한 계산값이에요.</p>`;
}

function renderBarSim(s) {
  const box = $('#barsim');
  if (!box) return;
  const html = barSimHTML(s.bike?.geometry, s.setup);
  box.innerHTML = html || `<p class="muted">${s.bike ? '자전거의 <b>스택·리치·헤드 각도</b>와 세팅의 <b>스템 길이</b>가 있으면 계산할 수 있어요.' : '<a href="#/bikes">내 자전거</a>를 등록하고 지오메트리를 넣으면 스템·스페이서 변경 효과를 계산해 드려요.'}</p>`;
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
      ${practices.length ? `<h2>🎯 라이딩 자세 점검 기록</h2>${practices.map((p) => p.kind === 'ride'
        ? `<a class="card link-card small" href="#/ride-result/${p.id}">${dateStr(p.createdAt)} · ${POSTURES[p.posture]?.short || ''} · ${Math.floor(p.durationS / 60)}분 · 좋은 자세 <b>${p.goodPct}%</b> · 알림 ${p.totalAlerts}회 ›</a>`
        : `<div class="card small">🏁 ${dateStr(p.createdAt)} · 에어로 연습 ${Math.round(p.durationS / 60)}분 ${p.durationS % 60}초 · 자세 유지 <b>${p.inPct}%</b> · 평균 상체 ${fmt(p.torsoAvg, 0)}° · 알림 ${p.alerts}회</div>`).join('')}` : ''}`;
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
    const setupDiff = Object.entries(SETUP_FIELDS).map(([k, f]) => {
      const a = A.setup?.[k], b = B.setup?.[k];
      if (isEmpty(a) && isEmpty(b)) return '';
      const d = !isEmpty(a) && !isEmpty(b) && a !== b ? Math.round((b - a) * 10) / 10 : null;
      return `<tr><td>${CATS[f.cat].icon} ${f.label}</td><td>${esc(isEmpty(a) ? '–' : a + f.unit)}</td><td>${esc(isEmpty(b) ? '–' : b + f.unit)}</td><td>${d == null ? '' : (d > 0 ? '+' : '') + d + f.unit}</td></tr>`;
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

// ---------- 라이딩 자세 점검 (에어로 연습 포함) ----------
const RIDE_DEFAULT = { posture: 'road_comfort', mode: 'calibrate', minutes: 20, saver: true };
let rideOpts = null;
async function rideSetup(preset) {
  setHeader('라이딩 자세 점검');
  const st = store.getSettings();
  rideOpts = rideOpts || { ...RIDE_DEFAULT, ...(st.rideOpts || {}) };
  if (preset === 'tt') rideOpts.posture = 'tt';
  const { issuesFor, ISSUES } = await lazy.ridecore();
  const draw = () => {
    const tt = rideOpts.posture === 'tt';
    view.innerHTML = `
      <p>자전거 세팅은 맞다고 보고, <b>내가 잘 타고 있는지</b>를 실시간으로 봐요. 처음 15초 자세를 기준으로 삼고, 흐트러지면 음성으로 알려줘요.</p>
      <h2>자세 유형</h2>
      <div class="choices">${Object.entries(POSTURES).map(([k, p]) => `<button class="choice ${k === rideOpts.posture ? 'on' : ''}" data-p="${k}"><b>${p.label}</b><small>${p.desc}</small></button>`).join('')}</div>
      ${tt ? `<h2>기준 자세</h2>
      <div class="choices">
        <button class="choice ${rideOpts.mode !== 'fixed' ? 'on' : ''}" data-m="calibrate"><b>내 자세를 기준으로 (추천)</b><small>처음 15초 동안 가장 좋은 에어로 자세를 잡으면 그걸 기준으로 삼아요.</small></button>
        <button class="choice ${rideOpts.mode === 'fixed' ? 'on' : ''}" data-m="fixed"><b>일반 TT 기준</b><small>상체 25° 이하 · 머리 높이 고정 기준</small></button>
      </div>` : ''}
      <h2>보는 항목</h2>
      <div class="issue-list">${issuesFor(rideOpts.posture).map((k) => `<span class="ichip">${ISSUES[k].icon} ${ISSUES[k].label}</span>`).join('')}</div>
      <h2>시간</h2>
      <div class="chips">${[5, 10, 20, 30, 60, 0].map((m) => `<button class="chip-btn ${rideOpts.minutes === m ? 'on' : ''}" data-min="${m}">${m ? m + '분' : '제한 없음'}</button>`).join('')}</div>
      <label class="check-line"><input type="checkbox" id="saver" ${rideOpts.saver ? 'checked' : ''}> 절약 모드 <small class="muted">(초당 15번만 인식 · 폰 발열·배터리 줄임 · 추천)</small></label>
      <p class="hint">카메라는 자세 분석과 똑같이 <b>측면</b>에 두세요. 오래 할 땐 <b>충전기를 연결</b>하고, 화면은 TV로 미러링하면 보기 편해요.${!st.heightCm ? ' 설정에서 키를 입력하면 cm 값이 정확해져요.' : ''}${!st.voice ? ' <b>음성 알림이 꺼져 있어요</b> (설정에서 켤 수 있어요).' : ''}</p>
      <button class="btn big" id="go">점검 시작</button>`;
    const save = () => store.saveSettings({ rideOpts });
    $$('[data-p]').forEach((b) => b.onclick = () => { rideOpts.posture = b.dataset.p; save(); draw(); });
    $$('[data-m]').forEach((b) => b.onclick = () => { rideOpts.mode = b.dataset.m; save(); draw(); });
    $$('[data-min]').forEach((b) => b.onclick = () => { rideOpts.minutes = Number(b.dataset.min); save(); draw(); });
    $('#saver').onchange = (e) => { rideOpts.saver = e.target.checked; save(); };
    $('#go').onclick = () => { unlockVoice(); save(); nav('ride-run'); };
  };
  draw();
}

async function rideRun() {
  const st = store.getSettings();
  if (!rideOpts) rideOpts = { ...RIDE_DEFAULT, ...(st.rideOpts || {}) };
  setVoice(st.voice);
  setHeader('라이딩 자세 점검');
  view.innerHTML = stageHTML(`<div class="hud" id="hud" hidden>
      <div><small>케이던스</small><b id="hC">–</b></div>
      <div><small>좋은 자세</small><b id="hP">–</b></div>
      <div><small>시간</small><b id="hTime">–</b></div>
    </div>
    <div class="issue-row" id="issueRow" hidden></div>`);
  const video = $('.stage video'), canvas = $('.stage canvas'), banner = $('#banner'), btns = $('#stageBtns'), count = $('#count');
  let stream = null, pr = null;
  cleanup = async () => { pr?.cancel(); stopStream(stream); await leaveStage(); };
  await enterStage();
  banner.textContent = '자세 인식 AI 불러오는 중…';
  const [{ loadPose }, { RideCheck }, { ISSUES, issuesFor }] = await Promise.all([lazy.pose(), lazy.ride(), lazy.ridecore()]);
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
  const hud = $('#hud'), row = $('#issueRow');
  hud.hidden = false;
  const watch = issuesFor(rideOpts.posture);
  row.innerHTML = watch.map((k) => `<span data-i="${k}">${ISSUES[k].icon} ${ISSUES[k].label}</span>`).join('');
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  pr = new RideCheck({
    video, canvas, landmarker, posture: rideOpts.posture, mode: rideOpts.mode, minutes: rideOpts.minutes, saver: rideOpts.saver, heightCm: st.heightCm,
    onUpdate: (u) => {
      if (u.cadence) $('#hC').textContent = Math.round(u.cadence);
      if (u.phase === 'calibrating') {
        if (u.missing) { banner.textContent = '몸이 잘 보이지 않아요. 카메라 위치를 확인해 주세요.'; banner.className = 'banner'; return; }
        count.hidden = !u.calibLeft; count.textContent = u.calibLeft;
        banner.textContent = u.calibLeft ? '평소 좋은 자세로 편하게 페달을 돌려 주세요 · 기준 자세 잡는 중' : `페달을 계속 돌려 주세요 · 기준 잡는 중 (${u.calibCycles}바퀴)`;
        banner.className = 'banner ok';
        return;
      }
      count.hidden = true;
      row.hidden = false;
      $('#hP').textContent = u.goodPct != null ? Math.round(u.goodPct) + '%' : '–';
      $('#hTime').textContent = u.left != null ? mmss(u.left) : mmss(u.elapsed);
      $$('span', row).forEach((s) => s.classList.toggle('bad', u.active.includes(s.dataset.i)));
      if (u.missing) { banner.textContent = '몸이 잘 보이지 않아요. 카메라 위치를 확인해 주세요.'; banner.className = 'banner'; return; }
      if (u.paused) { banner.textContent = '페달을 멈췄어요 · 다시 돌리면 이어서 점검해요'; banner.className = 'banner'; return; }
      banner.textContent = u.active.length ? `${ISSUES[u.active[0]].icon} ${ISSUES[u.active[0]].label}` : '좋아요! 좋은 자세 유지 중';
      banner.className = 'banner ' + (u.active.length ? 'err' : 'ok');
    },
    onDone: async (sum) => {
      stopStream(stream); stream = null;
      cleanup = null;
      await leaveStage();
      if (sum.cycles < 3) {
        view.innerHTML = `<div class="card center"><h2>기록할 만큼 타지 않았어요</h2>
          <p class="muted">기준 자세를 잡은 뒤 페달을 계속 돌려야 점검 결과가 나와요.</p>
          <a class="btn" href="#/ride">다시 점검</a> <a class="btn ghost" href="#/">처음으로</a></div>`;
        return;
      }
      const id = await store.put('practices', { createdAt: Date.now(), ...sum });
      location.replace('#/ride-result/' + id);
    },
  });
  $('#stop').onclick = () => pr.finish();
  pr.start();
}

function rideTimelineSVG(tl) {
  if (!tl?.length) return '';
  const W = 600, H = 150, pad = 24, n = tl.length, bw = (W - pad) / n;
  const bars = tl.map((b, i) => {
    const v = b.goodPct ?? 0, h = Math.max(3, ((H - 30) * v) / 100);
    const c = v >= 85 ? STATUS_COLOR.good : v >= 60 ? STATUS_COLOR.caution : STATUS_COLOR.warn;
    return `<rect x="${pad + i * bw + 1}" y="${H - 18 - h}" width="${Math.max(1, bw - 2)}" height="${h}" fill="${c}" rx="2"><title>${fmt(b.min, 1)}분~ · 좋은 자세 ${v}%</title></rect>`;
  }).join('');
  const step = Math.max(1, Math.ceil(n / 8));
  const labels = tl.map((b, i) => (i % step ? '' : `<text x="${pad + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">${Math.round(b.min)}분</text>`)).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="ride-tl" role="img" aria-label="30초마다 좋은 자세 비율">
    <line x1="${pad}" x2="${W}" y1="${H - 18 - (H - 30) * 0.85}" y2="${H - 18 - (H - 30) * 0.85}" class="ref"/>
    <text x="0" y="${H - 18 - (H - 30) * 0.85 + 4}" class="reft">85</text>
    ${bars}${labels}</svg>`;
}

async function rideResult(id) {
  setHeader('라이딩 자세 점검 결과');
  const r = await store.get('practices', Number(id));
  if (!r || r.kind !== 'ride') { view.innerHTML = '<p class="card">기록을 찾을 수 없어요.</p>'; return; }
  const { ISSUES, CYCLE_METRICS } = await lazy.ridecore();
  const st = store.getSettings();
  const mm = (s) => `${Math.floor(s / 60)}분 ${s % 60}초`;
  const cad = r.early?.cadence ?? r.base?.cadence;
  const verdict = r.firstDropMin != null
    ? `⏱️ 시작 후 약 <b>${Math.max(1, Math.round(r.firstDropMin))}분</b>부터 자세가 흐트러지기 시작했어요.`
    : r.goodPct >= 85 ? '👍 끝까지 좋은 자세를 잘 유지했어요.' : '🙂 중간중간 자세가 흐트러졌어요. 아래 항목을 확인해 보세요.';
  const rows = Object.entries(CYCLE_METRICS).filter(([k]) => [r.base?.[k], r.early?.[k], r.late?.[k]].some((v) => v != null));
  view.innerHTML = `
    <p class="muted small">${dateStr(r.createdAt)} · ${POSTURES[r.posture]?.label || ''}${r.mode === 'fixed' ? ' · 일반 TT 기준' : ' · 내 자세 기준'}</p>
    <div class="simout">
      <div><small>점검 시간</small><b>${mm(r.durationS)}</b></div>
      <div><small>좋은 자세</small><b style="color:${r.goodPct >= 85 ? STATUS_COLOR.good : r.goodPct >= 60 ? STATUS_COLOR.caution : STATUS_COLOR.warn}">${r.goodPct}%</b></div>
      <div><small>음성 알림</small><b>${r.totalAlerts}회</b></div>
      <div><small>케이던스</small><b>${fmt(cad, 0)}rpm</b></div>
    </div>
    <p class="card">${verdict}</p>
    <h2>항목별</h2>
    <div class="card"><table class="rtable"><thead><tr><th>항목</th><th>흐트러진 비율</th><th>알림</th></tr></thead><tbody>
      ${r.watch.map((k) => { const pct = r.cycles ? Math.round((r.issueCycles[k] / r.cycles) * 100) : 0; return `<tr><td>${ISSUES[k].icon} ${ISSUES[k].label}</td><td><span class="pct" style="--c:${pct <= 10 ? STATUS_COLOR.good : pct <= 30 ? STATUS_COLOR.caution : STATUS_COLOR.warn}">${pct}%</span></td><td>${r.alerts[k] || 0}회</td></tr>`; }).join('')}
    </tbody></table></div>
    <h2>30초마다 좋은 자세 비율</h2>
    <div class="card">${rideTimelineSVG(r.timeline)}<p class="muted small">초록 85% 이상 · 주황 60~85% · 빨강 60% 미만</p></div>
    <h2>기준 · 초반 · 후반</h2>
    <div class="card"><table class="rtable"><thead><tr><th>지표</th><th>기준</th><th>초반</th><th>후반</th></tr></thead><tbody>
      ${rows.map(([k, m]) => `<tr><td>${m.label}</td><td>${fmt(r.base?.[k], m.d)}</td><td>${fmt(r.early?.[k], m.d)}</td><td>${fmt(r.late?.[k], m.d)}<small class="muted">${m.unit}</small></td></tr>`).join('')}
    </tbody></table>
    ${!r.heightKnown ? '<p class="muted small">키를 입력하지 않아 cm 값은 키 170cm로 가정했어요.</p>' : ''}</div>
    <h2>🤖 AI 코치</h2>
    <div class="card" id="rideAI"></div>
    <a class="btn" href="#/ride">다시 점검</a> <a class="btn ghost" href="#/history">기록 보기</a>`;
  renderRideAI(r, st);
}

function renderRideAI(r, st, state = {}) {
  const box = $('#rideAI');
  if (!box) return;
  if (state.loading) { box.innerHTML = '<div class="loading"><span class="spinner"></span> AI가 점검 결과를 보고 있어요…</div>'; return; }
  if (state.error) {
    box.innerHTML = `<p class="hint warn">${esc(state.error)}</p><button class="btn" id="raBtn">다시 시도</button>`;
    $('#raBtn').onclick = () => runRideAI(r);
    return;
  }
  const a = r.ai;
  if (!a) {
    box.innerHTML = `<p>점검 수치(사진 없이 숫자만)를 Claude에게 보내 습관 교정 조언을 받아요. <span class="muted small">(1회 약 수십 원)</span></p>
      <button class="btn" id="raBtn">AI 코치 조언 받기</button>${!st.apiKey ? ' <a class="btn ghost" href="#/settings">API 키 입력</a>' : ''}`;
    $('#raBtn').onclick = () => runRideAI(r);
    return;
  }
  box.innerHTML = `<p class="summary">${esc(a.summary)}</p>
    ${a.improvements?.length ? `<h3>고칠 점</h3><ol class="adj">${a.improvements.map((x) => `<li><b>${esc(x.title)}</b><br><small>${esc(x.detail)}</small>${x.drill ? `<br><small>🏋️ ${esc(x.drill)}</small>` : ''}</li>`).join('')}</ol>` : ''}
    ${a.good_points?.length ? `<h3>잘하고 있는 점</h3><ul>${a.good_points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.next_focus ? `<h3>다음 점검 때 집중할 것</h3><p>${esc(a.next_focus)}</p>` : ''}
    ${a.caution ? `<p class="muted small">⚠️ ${esc(a.caution)}</p>` : ''}
    <p class="muted small">분석 모델: ${esc(a.model || '')} · <button class="link" id="raAgain">다시 분석</button></p>`;
  $('#raAgain').onclick = () => runRideAI(r);
}

async function runRideAI(r) {
  const st = store.getSettings();
  if (!st.apiKey) return renderRideAI(r, st, { error: '설정에서 Claude API 키를 먼저 입력해 주세요.' });
  renderRideAI(r, st, { loading: true });
  try {
    const { askRideCoach } = await lazy.coach();
    const prev = (await store.all('practices')).find((p) => p.kind === 'ride' && p.posture === r.posture && p.createdAt < r.createdAt) || null;
    r.ai = await askRideCoach({ apiKey: st.apiKey, model: st.model, record: r, prev, settings: st });
    await store.put('practices', r);
    renderRideAI(r, st);
  } catch (e) {
    console.error(e);
    renderRideAI(r, st, { error: e.message });
  }
}

// ---------- 클릿 ----------
let cleatPedal = null;
const todayStr = () => new Date().toLocaleDateString('sv-SE');

function shoeCard(s) {
  const mo = monthsSince(s.installedAt);
  const sym = (s.symptoms || []).filter((k) => k !== 'none');
  return `<a class="card link-card bikecard" href="#/shoe/${s.id}">
    <div><b>👟 ${esc(s.name)}</b>${isReplaceDue(s) ? ' <span class="chip warnchip">교체 시기</span>' : ''}
    <div class="muted small">${esc(cleatLabel(s)) || '클릿 정보 없음'}${s.installedAt ? ` · 장착 ${esc(s.installedAt)} (${Math.max(0, Math.floor(mo))}개월)` : ''}</div>
    <div class="muted small">${sym.length ? '🩺 불편: ' + sym.map((k) => SYMPTOMS[k]?.label).join(', ') : '🩺 불편한 곳 없음'}</div></div><span>›</span></a>`;
}

async function cleatScreen() {
  setHeader('클릿');
  const shoes = await store.all('shoes');
  cleatPedal = cleatPedal || shoes[0]?.pedal || 'look';
  const draw = () => {
    view.innerHTML = `
      <h2>👟 내 신발</h2>
      <div class="bikes">${shoes.length ? shoes.map(shoeCard).join('') : '<p class="card muted">아직 등록한 신발이 없어요. 클릿을 바꾸기 전에 <b>지금 위치</b>를 먼저 저장해 두면 바꾼 뒤 비교할 수 있어요.</p>'}</div>
      <a class="btn" href="#/shoe/new">+ 신발 등록</a>
      <h2>📘 클릿 장착 가이드</h2>
      <div class="chips">${Object.entries(PEDALS).map(([k, p]) => `<button class="chip-btn ${k === cleatPedal ? 'on' : ''}" data-pd="${k}">${p.label}</button>`).join('')}</div>
      <div class="card sole-card">
        <div class="solefig">${soleSVG(cleatPedal)}</div>
        <div><p class="small">신발 바닥을 아래에서 본 그림이에요 (오른발). <b>번호를 누르면</b> 맞추는 방법이 나와요.</p><div class="tipbox" id="soleTip">① 앞뒤 · ② 좌우 · ③ 회전 순서로 맞춰요.</div></div>
      </div>
      ${guideSteps(cleatPedal).map((s, i) => `<details class="card step" ${i < 1 ? 'open' : ''}><summary><b>${i + 1}. ${s.t}</b></summary><ul>${s.b.map((x) => `<li>${x}</li>`).join('')}</ul></details>`).join('')}
      <h2>🩺 불편한 곳별 조정 방향</h2>
      ${Object.entries(SYMPTOMS).filter(([k]) => k !== 'none').map(([, s]) => `<details class="card step"><summary><b>${s.label}</b></summary><ul>${s.advice.map((a) => `<li>${a}</li>`).join('')}</ul></details>`).join('')}
      <p class="hint">바꿀 땐 한 번에 하나만, 2~3mm · 1~2°씩. 통증이 계속되면 무리하지 말고 전문 피터나 의료진과 상담하세요.</p>`;
    $$('[data-pd]').forEach((b) => b.onclick = () => { cleatPedal = b.dataset.pd; draw(); });
    const show = (g) => {
      $$('.snum', view).forEach((x) => x.classList.toggle('on', x === g));
      const t = SOLE_TIPS[g.dataset.n];
      $('#soleTip').innerHTML = `<b>${t.title}</b><br>${t.body}`;
    };
    $$('.snum', view).forEach((g) => {
      g.onclick = () => show(g);
      g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(g); } };
    });
  };
  draw();
}

async function shoeEdit(id) {
  const isNew = id === 'new';
  setHeader(isNew ? '신발 등록' : '신발 · 클릿 수정');
  const old = isNew ? null : await store.get('shoes', Number(id));
  if (!isNew && !old) { view.innerHTML = '<p class="card">신발을 찾을 수 없어요.</p>'; return; }
  const s = old ? JSON.parse(JSON.stringify(old)) : { name: '', pedal: 'look', float: 'grey', installedAt: todayStr(), replaceMonths: 12, left: {}, right: {}, memo: '', history: [], symptoms: [] };
  let symptoms = [];
  let replaced = false;

  const collect = () => {
    s.name = $('#sName').value.trim();
    s.installedAt = $('#sDate').value || s.installedAt;
    s.replaceMonths = Number($('#sRep').value) || 12;
    s.memo = $('#sMemo').value;
    replaced = !!$('#sNew')?.checked;
    for (const inp of $$('[data-side]', view)) {
      s[inp.dataset.side] = s[inp.dataset.side] || {};
      s[inp.dataset.side][inp.dataset.k] = inp.value === '' ? '' : Number(inp.value);
    }
  };
  const drawAdvice = () => {
    $$('[data-sy]', view).forEach((b) => b.classList.toggle('on', symptoms.includes(b.dataset.sy)));
    const list = symptoms.filter((k) => k !== 'none');
    $('#symAdvice').innerHTML = list.length
      ? list.map((k) => `<div class="advice"><b>${SYMPTOMS[k].label}</b><ul>${SYMPTOMS[k].advice.map((a) => `<li>${a}</li>`).join('')}</ul></div>`).join('') + '<p class="muted small">한 번에 하나만, 2~3mm · 1~2°씩 바꿔 보세요.</p>'
      : symptoms.includes('none') ? '<p class="muted small">👍 좋아요. 지금 위치를 그대로 기록해 둘게요.</p>' : '';
  };
  const draw = () => {
    const P = PEDALS[s.pedal];
    if (!P.floats.some((f) => f.key === s.float)) s.float = P.floats[1].key;
    view.innerHTML = `
      <div class="card ask" id="ask">
        <h2>🩺 지금 불편한 곳이 있나요?</h2>
        <p class="muted small">저장할 때마다 함께 기록돼요. 클릿을 바꾼 뒤 좋아졌는지 비교할 수 있어요. (여러 개 선택 가능)</p>
        <div class="chips">${Object.entries(SYMPTOMS).map(([k, v]) => `<button class="chip-btn" data-sy="${k}">${v.label}</button>`).join('')}</div>
        <div id="symAdvice"></div>
      </div>
      <div class="card form">
        <label class="full">이름 *<input type="text" id="sName" value="${esc(s.name)}" placeholder="예: 로드화 (흰색)"></label>
        <label>클릿 장착일<input type="date" id="sDate" value="${esc(s.installedAt)}"></label>
        <label>교체 알림<select id="sRep">${[6, 12, 18, 24].map((m) => `<option value="${m}" ${Number(s.replaceMonths) === m ? 'selected' : ''}>${m}개월 뒤</option>`).join('')}</select></label>
        ${!isNew ? `<label class="check full"><input type="checkbox" id="sNew" ${replaced ? 'checked' : ''}> 이번에 클릿을 새것으로 바꿨어요 (장착일을 오늘로)</label>` : ''}
      </div>
      <h2>페달 · 클릿</h2>
      <div class="chips">${Object.entries(PEDALS).map(([k, p]) => `<button class="chip-btn ${k === s.pedal ? 'on' : ''}" data-pd="${k}">${p.label}</button>`).join('')}</div>
      <div class="choices">${P.floats.map((f) => `<button class="choice ${f.key === s.float ? 'on' : ''}" data-fl="${f.key}"><b><span class="dot" style="background:${f.color}"></span> ${f.label} ${f.deg}°</b><small>${f.desc}</small></button>`).join('')}</div>
      <h2>클릿 위치 <small class="muted">비워 둬도 돼요</small></h2>
      <div class="card">
        <table class="foot-table"><thead><tr><th></th><th>왼발</th><th>오른발</th></tr></thead><tbody>
        ${Object.entries(FOOT_FIELDS).map(([k, f]) => `<tr><th><span class="lrow">${f.label} <small class="muted">${f.unit}</small>${qBtn('cleat-' + k, '클릿 ' + f.label)}</span></th>
          <td><input type="number" step="0.5" inputmode="decimal" data-side="left" data-k="${k}" value="${esc(s.left?.[k] ?? '')}" aria-label="왼발 ${f.label}"></td>
          <td><input type="number" step="0.5" inputmode="decimal" data-side="right" data-k="${k}" value="${esc(s.right?.[k] ?? '')}" aria-label="오른발 ${f.label}"></td></tr>
          <tr class="tiprow"><td colspan="3">${helpBox('cleat-' + k, k, { label: '클릿 ' + f.label })}</td></tr>`).join('')}
        </tbody></table>
        <label class="memo-l">메모<textarea id="sMemo" rows="2" placeholder="예: 오른발이 조금 더 바깥쪽이 편함">${esc(s.memo)}</textarea></label>
        <p class="small"><a href="#/cleat">📘 재는 방법 · 장착 가이드 보기</a></p>
      </div>
      <button class="btn big" id="save">저장</button>
      ${old?.history?.length ? `<h2>변경 기록</h2>${old.history.map((h) => `<div class="card small hist">
        <b>${dateStr(h.at)}</b><div>${h.changes.map(esc).join(' · ')}</div>
        <div class="muted">🩺 ${(h.symptoms || []).map((k) => SYMPTOMS[k]?.label || k).join(', ') || '-'}</div></div>`).join('')}
        <p class="muted small">위에서부터 최신이에요. 바꾼 뒤 불편한 곳이 줄었는지 비교해 보세요.</p>` : ''}
      ${!isNew ? '<button class="btn danger ghost" id="delShoe">신발 삭제</button>' : ''}`;
    drawAdvice();
    wireHelp(view);
    $$('[data-sy]', view).forEach((b) => b.onclick = () => {
      const k = b.dataset.sy;
      if (k === 'none') symptoms = symptoms.includes('none') ? [] : ['none'];
      else symptoms = symptoms.includes(k) ? symptoms.filter((x) => x !== k) : [...symptoms.filter((x) => x !== 'none'), k];
      drawAdvice();
    });
    $$('[data-pd]', view).forEach((b) => b.onclick = () => { collect(); s.pedal = b.dataset.pd; draw(); });
    $$('[data-fl]', view).forEach((b) => b.onclick = () => { collect(); s.float = b.dataset.fl; draw(); });
    $('#save').onclick = async () => {
      collect();
      if (!s.name) { toast('신발 이름을 입력해 주세요.'); $('#sName').focus(); return; }
      if (!symptoms.length) { toast('불편한 곳을 먼저 골라 주세요. 없으면 "없음"을 눌러 주세요.'); $('#ask').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (replaced) s.installedAt = todayStr();
      const changes = shoeChanges(old, s);
      if (replaced) changes.unshift('클릿 새것으로 교체');
      if (!changes.length) changes.push('위치 변경 없음 (상태만 기록)');
      s.history = [{ at: Date.now(), changes, symptoms }, ...(old?.history || [])];
      s.symptoms = symptoms;
      s.createdAt = s.createdAt || Date.now();
      s.updatedAt = Date.now();
      const newId = await store.put('shoes', s);
      store.saveSettings({ lastShoeId: s.id ?? newId });
      toast('저장했어요.');
      nav('cleat');
    };
    $('#delShoe')?.addEventListener('click', async () => {
      if (!confirm(`"${s.name}" 신발과 변경 기록을 삭제할까요? 되돌릴 수 없어요.`)) return;
      await store.del('shoes', s.id);
      toast('삭제했어요.');
      nav('cleat');
    });
  };
  draw();
}

// ---------- 내 자전거 ----------
async function bikesScreen() {
  setHeader('내 자전거');
  const bikes = await store.all('bikes');
  const st = store.getSettings();
  view.innerHTML = `
    <p class="hint">자전거를 등록하면 촬영할 때 고르기만 하면 지오메트리와 마지막 세팅이 자동으로 들어가요.</p>
    <div class="bikes">
      ${bikes.length ? bikes.map((b) => {
        const geoN = Object.values(b.geometry || {}).filter((v) => !isEmpty(v)).length;
        const setN = Object.entries(b.setup || {}).filter(([k, v]) => k !== 'memo' && !isEmpty(v)).length;
        return `<a class="card link-card bikecard" href="#/bike/${b.id}">
          <div><b>🚲 ${esc(b.name)}</b>${b.id === st.lastBikeId ? ' <span class="chip">최근 사용</span>' : ''}
          <div class="muted small">${[b.model, b.size && '사이즈 ' + b.size, b.clipOn && '클립온'].filter(Boolean).map(esc).join(' · ') || '정보 없음'}</div>
          <div class="muted small">🔒 지오메트리 ${geoN}개 · 🎚️🔧 세팅 ${setN}개</div></div><span>›</span></a>`;
      }).join('') : '<p class="card muted">아직 등록한 자전거가 없어요.</p>'}
    </div>
    <a class="btn big" href="#/bike/new">+ 자전거 등록</a>`;
}

async function bikeEdit(id) {
  const isNew = id === 'new';
  setHeader(isNew ? '자전거 등록' : '자전거 수정');
  const bike = isNew ? { name: '', model: '', size: '', clipOn: false, geometry: {}, setup: {} } : await store.get('bikes', Number(id));
  if (!bike) { view.innerHTML = '<p class="card">자전거를 찾을 수 없어요.</p>'; return; }
  let files = [];
  const MAX_GEO = 5;

  view.innerHTML = `
    <div class="card form">
      <label class="full">이름 *<input type="text" id="bName" value="${esc(bike.name)}" placeholder="예: 로드 54"></label>
      <label>모델명<input type="text" id="bModel" value="${esc(bike.model)}" placeholder="예: 캐니언 얼티밋"></label>
      <label>사이즈<input type="text" id="bSize" value="${esc(bike.size)}" placeholder="예: 54, M"></label>
      <label class="check full"><input type="checkbox" id="bClip" ${bike.clipOn ? 'checked' : ''}> 클립온 에어로바 사용 (TT 자세용)</label>
    </div>

    <h2>🔒 프레임 지오메트리 <small class="muted">제조사 표 값 · 바꿀 수 없음</small></h2>
    <div class="card">
      <p class="small">제조사 홈페이지의 <b>사이즈별 지오메트리 표</b>를 캡처해서 올리면 AI가 읽어서 채워 드려요. <span class="muted">(Claude Haiku · 1회 약 1원 이하)</span></p>
      <p class="muted small">표가 길면 나눠서 캡처해도 돼요. 최대 ${MAX_GEO}장까지 한 번에 읽어요.</p>
      <div id="geoThumbs" class="geo-thumbs"></div>
      <label class="btn ghost" id="geoAdd"><span>📷 캡처 사진 고르기</span><input type="file" accept="image/*" id="geoFile" multiple hidden></label>
      <button class="btn" id="geoRead" hidden></button>
      <div id="geoStatus"></div>
      <div id="geoEd"></div>
    </div>

    <h2>현재 세팅 <small class="muted">촬영할 때 자동으로 불러와요</small></h2>
    <div class="card" id="setEd"></div>

    <h2>🚲 핸들 위치</h2>
    <div class="card" id="barsim"></div>

    <button class="btn big" id="save">저장</button>
    ${isNew ? '' : '<button class="btn danger ghost" id="delBike">자전거 삭제</button>'}`;

  const geoEd = mountEditor($('#geoEd'), { kind: 'geo', values: bike.geometry || {}, withMemo: false, onChange: () => updBar() });
  let setEd;
  const mountSet = (values) => {
    setEd = mountEditor($('#setEd'), { kind: 'setup', values, posture: $('#bClip').checked ? 'tt' : 'road_comfort', clipOn: $('#bClip').checked, withMemo: false, onChange: () => updBar() });
  };
  const updBar = () => {
    const html = barSimHTML(geoEd.read(), setEd.read());
    $('#barsim').innerHTML = html || '<p class="muted">지오메트리의 <b>스택·리치·헤드 각도</b>와 세팅의 <b>스템 길이</b>를 넣으면 스템·스페이서 변경 효과를 계산해요.</p>';
  };
  mountSet(bike.setup || {});
  updBar();
  $('#bClip').onchange = () => { mountSet(setEd.read()); updBar(); };

  const status = $('#geoStatus');
  const read = async (better) => {
    const st = store.getSettings();
    if (!st.apiKey) { status.innerHTML = '<p class="hint warn">설정에서 Claude API 키를 먼저 입력해 주세요. 직접 입력해도 돼요.</p>'; return; }
    status.innerHTML = `<div class="loading"><span class="spinner"></span> ${better ? '더 정확한 모델(Sonnet)로' : 'AI가'} 표를 읽고 있어요…</div>`;
    try {
      const { readGeometry } = await lazy.coach();
      const r = await readGeometry({ apiKey: st.apiKey, files, better });
      const mySize = $('#bSize').value.trim();
      status.innerHTML = `
        <p class="small">${r.model_name ? `<b>${esc(r.model_name)}</b> · ` : ''}${r.sizes.length}개 사이즈를 읽었어요. <b>내 사이즈를 골라 주세요.</b></p>
        <div class="sizes">${r.sizes.map((z, i) => `<button class="chip-btn ${z.size === mySize ? 'on' : ''}" data-i="${i}">${esc(z.size)}</button>`).join('')}</div>
        ${r.note ? `<p class="muted small">📝 ${esc(r.note)}</p>` : ''}
        <p class="muted small">읽은 값은 초록 테두리로 표시돼요. 표와 다르면 직접 고쳐 주세요. ${better ? '' : '<button class="link" id="geoBetter">값이 이상하면 더 정확한 모델로 다시 읽기</button>'}</p>`;
      const pick = (i) => {
        const z = r.sizes[i];
        const patch = {};
        for (const k of Object.keys(GEO_FIELDS)) if (z[k] != null) patch[k] = z[k];
        geoEd.fill(patch);
        if (!$('#bSize').value) $('#bSize').value = z.size;
        if (!$('#bModel').value && r.model_name) $('#bModel').value = r.model_name;
        $$('.sizes .chip-btn', status).forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === i));
        // 세팅이 비어 있으면 기본 스템·크랭크를 제안
        const cur = setEd.read();
        const p2 = {};
        if (isEmpty(cur.stem) && z.stemStock != null) p2.stem = z.stemStock;
        if (isEmpty(cur.crank) && z.crankStock != null) p2.crank = z.crankStock;
        setEd.fill(p2);
        updBar();
        toast(`사이즈 ${z.size} 값을 채웠어요.`);
      };
      $$('.sizes .chip-btn', status).forEach((b) => b.onclick = () => pick(Number(b.dataset.i)));
      const auto = r.sizes.findIndex((z) => z.size === mySize);
      if (auto >= 0) pick(auto);
      else if (r.sizes.length === 1) pick(0);
      $('#geoBetter')?.addEventListener('click', () => read(true));
    } catch (e) {
      console.error(e);
      status.innerHTML = `<p class="hint warn">${esc(e.message)}</p>${better ? '' : '<button class="btn small ghost" id="geoBetter">더 정확한 모델로 다시 읽기</button>'}`;
      $('#geoBetter')?.addEventListener('click', () => read(true));
    }
  };
  const thumbURLs = [];
  const drawThumbs = () => {
    thumbURLs.splice(0).forEach((u) => URL.revokeObjectURL(u));
    $('#geoThumbs').innerHTML = files.map((f, i) => {
      const u = URL.createObjectURL(f); thumbURLs.push(u);
      return `<div class="geo-thumb"><img src="${u}" alt="캡처 ${i + 1}"><button class="x" data-x="${i}" aria-label="${i + 1}번째 사진 빼기">×</button></div>`;
    }).join('');
    $$('[data-x]', $('#geoThumbs')).forEach((b) => b.onclick = () => { files.splice(Number(b.dataset.x), 1); drawThumbs(); });
    $('#geoAdd span').textContent = files.length ? '➕ 사진 더 추가' : '📷 캡처 사진 고르기';
    $('#geoAdd').hidden = files.length >= MAX_GEO;
    $('#geoRead').hidden = !files.length;
    $('#geoRead').textContent = `📖 ${files.length}장 AI로 읽기`;
  };
  $('#geoFile').onchange = (e) => {
    const picked = [...e.target.files];
    e.target.value = '';
    const room = MAX_GEO - files.length;
    if (picked.length > room) toast(`최대 ${MAX_GEO}장까지예요. ${room}장만 넣었어요.`);
    files.push(...picked.slice(0, room));
    drawThumbs();
  };
  $('#geoRead').onclick = () => read(false);
  cleanup = () => thumbURLs.forEach((u) => URL.revokeObjectURL(u));

  $('#save').onclick = async () => {
    const name = $('#bName').value.trim();
    if (!name) { toast('자전거 이름을 입력해 주세요.'); $('#bName').focus(); return; }
    Object.assign(bike, {
      name, model: $('#bModel').value.trim(), size: $('#bSize').value.trim(), clipOn: $('#bClip').checked,
      geometry: geoEd.read(), setup: { ...setEd.read(), memo: '' }, updatedAt: Date.now(),
    });
    if (isNew) bike.createdAt = Date.now();
    const newId = await store.put('bikes', bike);
    store.saveSettings({ lastBikeId: newId });
    toast('저장했어요.');
    location.replace('#/bikes');
  };
  $('#delBike')?.addEventListener('click', async () => {
    if (!confirm(`"${bike.name}"을(를) 삭제할까요? 지난 분석 기록은 그대로 남아요.`)) return;
    await store.del('bikes', bike.id);
    toast('삭제했어요.');
    location.replace('#/bikes');
  });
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
      <label><span class="lrow">키 (cm)${qBtn('body-heightCm', '키')}</span><input type="number" inputmode="decimal" id="heightCm" value="${esc(st.heightCm)}"></label>
      <label><span class="lrow">인심 (cm)${qBtn('body-inseamCm', '인심')}</span><input type="number" inputmode="decimal" id="inseamCm" value="${esc(st.inseamCm)}"></label>
      ${helpBox('body-heightCm', 'heightCm', { label: '키' })}${helpBox('body-inseamCm', 'inseamCm', { label: '인심' })}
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
    </div>`;

  wireHelp(view);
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

const routes = { '': home, setup, capture: captureScreen, result, history: historyScreen, compare, ride: rideSetup, 'ride-run': rideRun, 'ride-result': rideResult, aero: () => rideSetup('tt'), 'aero-run': () => nav('ride'), cleat: cleatScreen, shoe: shoeEdit, settings, guide, bikes: bikesScreen, bike: bikeEdit };

// 서비스 워커 (오프라인 · 홈 화면 앱)
// 업데이트: 앱을 다시 띄울 때마다 새 버전 확인 → 새 버전이 오면 아래에 "눌러서 적용" 안내
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBar(); });
}
// 저장 공간이 늦게 열릴 때 빈 화면 대신 안내
window.addEventListener('db-slow', (e) => {
  if ($('#loadStuck')) return;
  view.innerHTML = `<div class="card" id="loadStuck">
    <h2>⏳ 불러오기가 멈췄어요</h2>
    <p>${e.detail?.blocked
      ? '다른 곳에 <b>오늘의 자전거</b>가 예전 버전으로 열려 있어요. 최근 앱 목록에서 <b>오늘의 자전거와 크롬을 모두 닫고</b> 다시 열어 주세요.'
      : '저장된 기록을 여는 데 시간이 걸리고 있어요. 잠시 기다리거나 다시 시도해 주세요.'}</p>
    <p class="muted small">기록과 자전거 정보는 그대로 남아 있어요.</p>
    <button class="btn" onclick="location.reload()">다시 시도</button></div>`;
});
window.addEventListener('db-replaced', () => showUpdateBar(true));
async function showUpdateBar(force = false) {
  if ($('#updBar')) return;
  let v = '';
  try { v = (await import(`./version.js?t=${Date.now()}`)).APP_VERSION; } catch {}
  if (!force && v && v === APP_VERSION) return;
  const b = document.createElement('button');
  b.id = 'updBar';
  b.textContent = `🔄 새 버전${v ? ' v' + v : ''} 준비됨 · 눌러서 적용`;
  b.addEventListener('click', () => location.reload());
  document.body.appendChild(b);
}
render();
