// 기록 저장 (IndexedDB) + 설정 (localStorage). 모든 데이터는 이 폰 안에만 저장된다.

const DB_NAME = 'oneul-bike';
const DB_VER = 3;
let dbp;

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      let done = false, blocked = false;
      // 다른 창(예전 버전)이 저장 공간을 잡고 있으면 알리기
      req.onblocked = () => { blocked = true; window.dispatchEvent(new CustomEvent('db-slow', { detail: { blocked } })); };
      setTimeout(() => { if (!done) window.dispatchEvent(new CustomEvent('db-slow', { detail: { blocked } })); }, 5000);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
        if (!d.objectStoreNames.contains('practices')) d.createObjectStore('practices', { keyPath: 'id', autoIncrement: true });
        if (!d.objectStoreNames.contains('bikes')) d.createObjectStore('bikes', { keyPath: 'id', autoIncrement: true });
        if (!d.objectStoreNames.contains('shoes')) d.createObjectStore('shoes', { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = () => {
        done = true;
        const d = req.result;
        // 새 버전이 저장 공간 구조를 바꾸려 하면 이 창은 연결을 놓고 새로고침 안내
        d.onversionchange = () => { d.close(); dbp = null; window.dispatchEvent(new Event('db-replaced')); };
        window.dispatchEvent(new Event('db-ready'));
        resolve(d);
      };
      req.onerror = () => { done = true; dbp = null; reject(req.error); };
    });
  }
  return dbp;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
  });
}

export const put = (store, obj) => tx(store, 'readwrite', (s) => s.put(obj));
export const get = (store, id) => tx(store, 'readonly', (s) => s.get(id));
export const del = (store, id) => tx(store, 'readwrite', (s) => s.delete(id));
export async function all(store) {
  const list = await tx(store, 'readonly', (s) => s.getAll());
  return (list || []).sort((a, b) => b.createdAt - a.createdAt);
}

// ---- 설정 ----
const DEFAULTS = {
  apiKey: '',
  model: 'claude-opus-5-5',
  heightCm: '',
  inseamCm: '',
  voice: true,
  recordSeconds: 25,
  autoAI: true,
  modelQuality: 'full',
  cameraId: '',
  lastBikeId: null,
  lastShoeId: null,
  rideOpts: null,
};

export function getSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('oneul-bike-settings') || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem('oneul-bike-settings', JSON.stringify(next));
  return next;
}

// 백업: 기록 전체를 JSON 파일로 (사진은 base64로 포함)
async function blobToDataURL(b) {
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
}
async function dataURLToBlob(u) { return (await fetch(u)).blob(); }

export async function exportAll() {
  const sessions = await all('sessions');
  const practices = await all('practices');
  const bikes = await all('bikes');
  const shoes = await all('shoes');
  for (const s of sessions) {
    if (s.images) for (const k of Object.keys(s.images)) if (s.images[k] instanceof Blob) s.images[k] = await blobToDataURL(s.images[k]);
  }
  return { app: 'oneul-bike', version: 3, exportedAt: Date.now(), sessions, practices, bikes, shoes };
}

export async function importAll(data) {
  if (data?.app !== 'oneul-bike') throw new Error('오늘의 자전거 백업 파일이 아니에요.');
  let n = 0;
  for (const s of data.sessions || []) {
    if (s.images) for (const k of Object.keys(s.images)) if (typeof s.images[k] === 'string') s.images[k] = await dataURLToBlob(s.images[k]);
    await put('sessions', s); n++;
  }
  for (const p of data.practices || []) { await put('practices', p); n++; }
  for (const b of data.bikes || []) { await put('bikes', b); n++; }
  for (const s of data.shoes || []) { await put('shoes', s); n++; }
  return n;
}
