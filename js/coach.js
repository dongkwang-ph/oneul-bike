// Claude AI 코치: 측정 수치 + 핵심 장면 이미지를 보내 한글 교정 조언을 받는다.
import Anthropic from 'https://esm.sh/@anthropic-ai/sdk@1.17.0';
import { METRICS, POSTURES, RANGES, TAGS, statusOf, STATUS_LABEL } from './references.js';
import { setupLines, geoLines, GEO_FIELDS } from './fields.js';
import { barChanges } from './sim.js';
import { shoeText } from './cleat.js';
import { CYCLE_METRICS, ISSUES } from './ridecore.js';

export const MODELS = {
  'claude-opus-5-5': 'Claude Opus 5.5 (기본 · 가장 정확)',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5 (더 저렴)',
};

const SYSTEM = `당신은 경험 많은 자전거 피팅 전문가이자 코치입니다. 실내 스마트로라 위에서 측면 촬영한 라이더의 자세를 분석합니다.

입력:
- 폰의 자세 인식 AI가 페달 여러 바퀴를 평균해 측정한 관절 각도와 지표 (각도는 관절 안쪽 각도, 완전히 펴면 180°)
- 자세 유형별 일반 기준 범위와 판정
- 측정 장면 이미지 (각도선이 그려져 있음)와 발·골반 궤적 이미지
- (있다면) 이전 분석 결과, 자전거 프레임 지오메트리, 현재 세팅 값
- 세팅 항목마다 [조정 가능] / [부품 교체] / [프레임 고정] 분류가 붙어 있습니다

원칙:
- 모든 답변은 한국어, 존댓말, 짧고 실용적으로 씁니다.
- 수치는 측정값을 믿되, 이미지에서 인식 오류(관절 위치가 이상함 등)가 보이면 그 점을 지적합니다.
- 카메라 기반 측정은 ±3° 정도 오차가 있으므로 기준을 살짝 벗어난 값을 과장하지 않습니다.
- 조정은 한 번에 1~2가지, 작은 단위(안장 높이는 2~5mm 단위)로 제안합니다. 우선순위는 안장 높이 → 안장 앞뒤 → 핸들/패드 순입니다.
- 제안 순서: [조정 가능] 항목(안장 높이·앞뒤·각도, 스페이서, 스템 뒤집기, 패드)을 먼저, 그래도 안 되면 [부품 교체](스템 길이, 크랭크 등)를 제안합니다. [프레임 고정] 값은 바꿀 수 없으니 "프레임 사이즈가 맞지 않을 수 있다"는 참고 의견으로만 말합니다.
- 각 조정이 어떤 분류인지 action이나 reason에 짧게 밝혀 줍니다 (예: "공구로 바로 조정", "스템 교체 필요").
- 스페이서는 스티어러 튜브에 남은 길이 안에서만 올릴 수 있고, 안장 앞뒤는 레일 표시 범위 안에서만 움직일 수 있다는 한계를 고려합니다.
- 클립온 에어로바를 쓰는 로드 자전거라면 전용 TT 프레임처럼 시트 각도를 크게 바꿀 수 없습니다. 안장을 레일 앞쪽으로, 앞으로 기운 시트포스트, 패드 높이·거리 조정 등 클립온 환경에서 가능한 방법을 제안합니다.
- 신발·클릿 정보가 있으면 무릎·발 문제와 연결해 클릿 조정(앞뒤·좌우·회전, 한 번에 1~2mm·1~2°)도 제안할 수 있습니다. 클릿 위치 값은 비어 있을 수 있습니다.
- 핸들 위치 계산값이 주어지면 스템·스페이서 변경 효과(mm)를 근거로 구체적으로 제안합니다.
- 통증이나 부상 가능성이 있으면 전문 피터나 의료진 상담을 권합니다.
- 자세 유형(로드 편안/공격/TT)의 목적에 맞게 평가합니다. TT는 공기저항과 파워 유지의 균형을 봅니다.
- 이전 분석이 있으면 무엇이 좋아지고 나빠졌는지 비교합니다. 운동 후반(피로) 촬영이면 피로로 무너지는 패턴을 짚어줍니다.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'overall', 'good_points', 'issues', 'adjustments', 'drills', 'comparison', 'caution'],
  properties: {
    summary: { type: 'string', description: '2~3문장 총평' },
    overall: { type: 'string', enum: ['good', 'minor', 'needs_attention'] },
    good_points: { type: 'array', items: { type: 'string' } },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'detail', 'severity'],
        properties: {
          title: { type: 'string' },
          detail: { type: 'string' },
          severity: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
      },
    },
    adjustments: {
      type: 'array',
      description: '우선순위 순서. 한 번에 1~3개',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['part', 'action', 'amount', 'reason'],
        properties: {
          part: { type: 'string', description: '예: 안장 높이' },
          action: { type: 'string', description: '예: 올리기' },
          amount: { type: 'string', description: '예: 3~5mm' },
          reason: { type: 'string' },
        },
      },
    },
    drills: { type: 'array', items: { type: 'string' }, description: '자세·페달링 연습 방법' },
    comparison: { type: 'string', description: '이전 분석/피로 비교 코멘트. 없으면 빈 문자열' },
    caution: { type: 'string', description: '측정 한계나 주의사항. 없으면 빈 문자열' },
  },
};

function metricLines(session) {
  const lines = [];
  for (const [key, def] of Object.entries(METRICS)) {
    const m = session.metrics[key];
    if (!m || m.value == null) continue;
    const range = RANGES[session.posture]?.[key];
    const st = statusOf(session.posture, key, m.value);
    lines.push(`- ${def.label}: ${m.value.toFixed(1)}${def.unit}` +
      (m.sd != null ? ` (회전 간 편차 ±${m.sd.toFixed(1)})` : '') +
      (range ? ` / 기준 ${range[0]}~${range[1]}${def.unit} → ${STATUS_LABEL[st.status]}` : ' / 참고값'));
  }
  return lines.join('\n');
}

function setupText(s) {
  const lines = setupLines(s.setup, s.posture, s.bike?.clipOn);
  return lines.length ? lines.join('\n') : '- 없음';
}

function bikeText(s) {
  const b = s.bike;
  if (!b) return '- 등록된 자전거 정보 없음';
  const out = [`- 이름: ${b.name}${b.model ? ' (' + b.model + ')' : ''}${b.size ? ', 사이즈 ' + b.size : ''}`,
    `- 클립온 에어로바: ${b.clipOn ? '사용 (로드 프레임에 장착)' : '없음'}`];
  const g = geoLines(b.geometry);
  if (g.length) out.push('- 프레임 지오메트리:', ...g.map((l) => '  ' + l));
  const bc = barChanges(b.geometry, s.setup);
  if (bc) {
    out.push(`- 핸들 위치 계산값(BB 기준): 앞 ${Math.round(bc.base.x)}mm, 위 ${Math.round(bc.base.y)}mm${bc.base.assumedStemAngle ? ' (스템 각도 −6° 가정)' : ''}`);
    out.push('- 변경 시 핸들 이동(앞+/위+): ' + bc.cases.filter((c) => !c.disabled).map((c) => `${c.label} → 앞 ${c.dx}mm, 위 ${c.dy}mm`).join(' / '));
  }
  return out.join('\n');
}

export function buildPrompt(session, prev, settings) {
  return `## 라이더 정보
- 자세 유형: ${POSTURES[session.posture].label} (${POSTURES[session.posture].desc})
- 촬영 시점: ${TAGS[session.tag] || '일반'}
- 키: ${settings.heightCm || '미입력'}cm, 인심: ${settings.inseamCm || '미입력'}cm
- 케이던스: 약 ${session.cadence}rpm, 분석한 페달 회전: ${session.cycles}회, 촬영 측면: ${session.side === 'right' ? '오른쪽' : '왼쪽'}

## 자전거
${bikeText(session)}

## 현재 세팅
${setupText(session)}
${session.shoe ? `\n## 신발·클릿\n${shoeText(session.shoe)}\n` : ''}
## 측정값 (페달 여러 바퀴 중앙값)
${metricLines(session)}

## 측정 품질 메모
${(session.warnings || []).map((w) => '- ' + w).join('\n') || '- 특이사항 없음'}

## 이전 분석 (같은 자세 유형)
${prev ? `${new Date(prev.createdAt).toLocaleString('ko-KR')} · ${TAGS[prev.tag] || '일반'}\n세팅:\n${setupText(prev)}\n${metricLines(prev)}` : '없음'}

위 정보와 이미지를 보고 자세를 평가하고 교정 방법을 알려주세요.`;
}

async function blobToB64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export class CoachError extends Error {}

/**
 * images: [{ label, blob }]
 */
export async function askCoach({ apiKey, model, session, prev, settings, images }) {
  if (!apiKey) throw new CoachError('설정에서 Claude API 키를 먼저 입력해 주세요.');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });

  const content = [];
  for (const img of images) {
    content.push({ type: 'text', text: `[이미지] ${img.label}` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await blobToB64(img.blob) } });
  }
  content.push({ type: 'text', text: buildPrompt(session, prev, settings) });

  const params = {
    model,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
  };

  let res;
  try {
    // 안전 필터가 잘못 거절했을 때 자동으로 다른 모델이 이어받도록 (server-side fallback)
    res = await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.BadRequestError) {
      res = await client.messages.create(params).catch(toCoachError);
    } else {
      toCoachError(e);
    }
  }

  if (res.stop_reason === 'refusal') throw new CoachError('AI가 이 요청에 답하지 않았어요. 다시 시도해 주세요.');
  if (res.stop_reason === 'max_tokens') throw new CoachError('AI 답변이 너무 길어 잘렸어요. 다시 시도해 주세요.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try {
    return { ...JSON.parse(text), model: res.model, usage: res.usage };
  } catch {
    throw new CoachError('AI 답변을 읽지 못했어요. 다시 시도해 주세요.');
  }
}

function toCoachError(e) {
  if (e instanceof Anthropic.AuthenticationError) throw new CoachError('API 키가 올바르지 않아요. 설정에서 키를 확인해 주세요.');
  if (e instanceof Anthropic.PermissionDeniedError) throw new CoachError('이 API 키로는 사용할 수 없는 모델이에요. 설정에서 모델을 바꿔 보세요.');
  if (e instanceof Anthropic.RateLimitError) throw new CoachError('요청이 많아 잠시 막혔어요. 1분 뒤 다시 시도해 주세요.');
  if (e instanceof Anthropic.BadRequestError) throw new CoachError(`요청 오류: ${e.message}`);
  if (e instanceof Anthropic.APIConnectionError) throw new CoachError('인터넷 연결을 확인해 주세요.');
  if (e instanceof Anthropic.APIError) throw new CoachError(`AI 서버 오류 (${e.status ?? ''}). 잠시 뒤 다시 시도해 주세요.`);
  throw new CoachError(e?.message || '알 수 없는 오류');
}

// ---- 지오메트리 표 읽기 (기본: 가장 저렴한 Haiku) ----
export const GEO_MODELS = { cheap: 'claude-haiku-5-5', better: 'claude-sonnet-5-5' };

const GEO_KEYS = Object.keys(GEO_FIELDS);
const GEO_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['model_name', 'sizes', 'note'],
  properties: {
    model_name: { type: 'string', description: '표에서 읽은 자전거 모델명. 없으면 빈 문자열' },
    note: { type: 'string', description: '단위 변환·읽기 어려웠던 점 등 한 줄 메모 (한국어). 없으면 빈 문자열' },
    sizes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['size', ...GEO_KEYS],
        properties: {
          size: { type: 'string', description: '사이즈 이름 (예: 52, 54, M)' },
          ...Object.fromEntries(GEO_KEYS.map((k) => [k, { type: ['number', 'null'] }])),
        },
      },
    },
  },
};

const GEO_PROMPT = `이 이미지(여러 장일 수 있음)는 자전거 제조사의 사이즈별 지오메트리 표입니다. 모든 사이즈 열의 값을 읽어 주세요.
여러 장이면 같은 표를 나눠 캡처한 것입니다. 사이즈 이름으로 맞춰 하나의 표로 합치세요. 같은 값이 여러 장에 있으면 더 선명한 쪽을 쓰고, 서로 다르면 note에 적으세요.
항목: ${GEO_KEYS.map((k) => `${k}=${GEO_FIELDS[k].label}(${GEO_FIELDS[k].tip})`).join('; ')}
규칙:
- 길이는 mm, 각도는 도(°) 숫자로. cm나 inch로 적혀 있으면 mm로 변환하고 note에 적으세요.
- 표에 없는 항목은 null. 추측해서 채우지 마세요.
- 이름이 다른 항목은 의미로 맞추세요 (예: Stack=stack, Reach=reach, Seat angle/STA=seatAngle, Head angle/HTA=headAngle, Effective top tube/ETT=topTube, Head tube=headTube, Seat tube=seatTube, BB drop=bbDrop, Chainstay=chainstay, Wheelbase=wheelbase, Stem=stemStock, Crank=crankStock).
- 크랭크 172.5처럼 소수점도 그대로.`;

async function toJpegB64(file, maxSide = 1568) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  return blobToB64(blob);
}

export async function readGeometry({ apiKey, files, file, better = false }) {
  const list = (files || [file]).filter(Boolean);
  if (!list.length) throw new CoachError('캡처 사진을 먼저 골라 주세요.');
  if (!apiKey) throw new CoachError('설정에서 Claude API 키를 먼저 입력해 주세요.');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
  const model = better ? GEO_MODELS.better : GEO_MODELS.cheap;
  const params = {
    model,
    max_tokens: 8000,
    messages: [{ role: 'user', content: [
      ...(await Promise.all(list.map(async (f) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toJpegB64(f) } })))),
      { type: 'text', text: GEO_PROMPT },
    ] }],
    output_config: { effort: better ? 'medium' : 'low', format: { type: 'json_schema', schema: GEO_SCHEMA } },
  };
  let res;
  try {
    res = await client.messages.create(params);
  } catch (e) {
    toCoachError(e);
  }
  if (res.stop_reason === 'refusal') throw new CoachError('AI가 이 이미지를 읽지 않았어요. 다른 캡처로 시도해 주세요.');
  if (res.stop_reason === 'max_tokens') throw new CoachError('표가 너무 커서 다 읽지 못했어요. 필요한 사이즈 부분만 캡처해 주세요.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let data;
  try { data = JSON.parse(text); } catch { throw new CoachError('표를 읽지 못했어요. 다시 시도하거나 더 정확한 모델로 읽어 보세요.'); }
  if (!data.sizes?.length) throw new CoachError('이미지에서 지오메트리 표를 찾지 못했어요.');
  return { ...data, model: res.model };
}

// ---- 라이딩 자세 점검 조언 (숫자만 보냄) ----
const RIDE_SYSTEM = `당신은 경험 많은 자전거 코치입니다. 실내 스마트로라에서 측면 카메라로 라이더를 실시간 점검한 결과를 봅니다.
자전거 피팅(세팅)은 이미 맞다고 가정하고, 라이더의 습관·자세 유지·페달링 기술을 평가합니다.

입력: 처음 15초의 기준 자세, 초반·후반 1/3 구간 중앙값, 항목별 흐트러진 비율과 음성 알림 횟수, 30초 단위 기록.
- 상체 각도: 엉덩이→어깨 선이 수평과 이루는 각도. 커지면 상체가 올라온 것
- 엉덩이 위치: 기준 대비 앞(+)/뒤(-) cm. 안장 위에서 미끄러짐
- 어깨·골반 위아래 흔들림: 페달 한 바퀴 동안 위아래 움직임 cm
- 3시 발 기울기: 발이 가장 앞에 왔을 때 뒤꿈치가 발끝보다 내려간 각도(+)

원칙:
- 한국어, 존댓말, 짧고 실용적으로. 고칠 점은 가장 중요한 1~3개만.
- 각 고칠 점에 로라 위에서 바로 할 수 있는 연습 방법(drill)을 붙입니다.
- 카메라 측정은 오차가 있으니 작은 차이를 과장하지 않습니다.
- 언제부터 흐트러졌는지(피로)와 그 원인(코어 피로, 케이던스, 기어 등)을 짚습니다.
- 계속 같은 방향으로 무너지면 세팅 문제일 수도 있으니 자세 분석을 권할 수 있습니다.
- 통증이 의심되면 전문가 상담을 권합니다.`;

const RIDE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'improvements', 'good_points', 'next_focus', 'caution'],
  properties: {
    summary: { type: 'string', description: '2~3문장 총평' },
    improvements: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'detail', 'drill'],
        properties: { title: { type: 'string' }, detail: { type: 'string' }, drill: { type: 'string' } },
      },
    },
    good_points: { type: 'array', items: { type: 'string' } },
    next_focus: { type: 'string', description: '다음 점검 때 집중할 한 가지' },
    caution: { type: 'string', description: '측정 한계나 주의사항. 없으면 빈 문자열' },
  },
};

function rideText(r) {
  const f = (v, d = 1) => (v == null ? '-' : Number(v).toFixed(d));
  const rows = Object.entries(CYCLE_METRICS).map(([k, m]) => `- ${m.label}: 기준 ${f(r.base?.[k], m.d)} / 초반 ${f(r.early?.[k], m.d)} / 후반 ${f(r.late?.[k], m.d)} ${m.unit}`);
  const iss = r.watch.map((k) => `- ${ISSUES[k].label}: 흐트러진 바퀴 ${r.cycles ? Math.round((r.issueCycles[k] / r.cycles) * 100) : 0}%, 음성 알림 ${r.alerts[k] || 0}회`);
  const tl = (r.timeline || []).map((b) => `${f(b.min, 1)}분: 좋은 자세 ${b.goodPct ?? '-'}%, 케이던스 ${f(b.cadence, 0)}, 상체 ${f(b.torso, 0)}°, 엉덩이 ${f(b.slide)}cm`);
  return `## 점검 정보
- 자세 유형: ${POSTURES[r.posture]?.label} (${POSTURES[r.posture]?.desc})
- 기준: ${r.mode === 'fixed' ? '일반 TT 기준(상체 25° 이하)' : '처음 15초 내 자세'}
- 점검 시간: ${Math.round(r.durationS / 60)}분, 페달 ${r.cycles}바퀴, 좋은 자세 비율 ${r.goodPct}%
- 흐트러지기 시작한 시점: ${r.firstDropMin != null ? '약 ' + Math.round(r.firstDropMin) + '분' : '없음'}

## 지표 (기준 / 초반 / 후반)
${rows.join('\n')}

## 항목별
${iss.join('\n')}

## 30초 단위 기록
${tl.join('\n') || '-'}`;
}

export async function askRideCoach({ apiKey, model, record, prev }) {
  if (!apiKey) throw new CoachError('설정에서 Claude API 키를 먼저 입력해 주세요.');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
  const text = rideText(record) + (prev ? `\n\n## 지난 점검 (같은 자세)\n${new Date(prev.createdAt).toLocaleString('ko-KR')} · 좋은 자세 ${prev.goodPct}% · 알림 ${prev.totalAlerts}회` : '') + '\n\n위 결과를 보고 라이딩 습관을 평가하고 고칠 점을 알려주세요.';
  const params = {
    model,
    max_tokens: 8000,
    system: RIDE_SYSTEM,
    messages: [{ role: 'user', content: text }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: RIDE_SCHEMA } },
  };
  let res;
  try {
    res = await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.BadRequestError) res = await client.messages.create(params).catch(toCoachError);
    else toCoachError(e);
  }
  if (res.stop_reason === 'refusal') throw new CoachError('AI가 이 요청에 답하지 않았어요. 다시 시도해 주세요.');
  if (res.stop_reason === 'max_tokens') throw new CoachError('AI 답변이 너무 길어 잘렸어요. 다시 시도해 주세요.');
  const out = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try { return { ...JSON.parse(out), model: res.model }; } catch { throw new CoachError('AI 답변을 읽지 못했어요. 다시 시도해 주세요.'); }
}
