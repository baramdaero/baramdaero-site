// 견적·A/S 접수 — /quote/ 가 소비한다. 검사: npm run test:intake
//   newReceiptId()       접수번호 'YYMMDD-XXXX' (YYMMDD 는 한국시간, 뒤 4자는 혼동 글자 뺀 32자 중 난수)
//   intakeErrors(v)      필수 칸 확인 — { 칸 이름: 칸 아래에 보일 글 }
//   intakeSender(주소)   접수 한 건을 보내는 함수를 만든다. 다시 눌러도 같은 접수번호로 보내 서버가 중복을 거른다.
//   putQuote / takeQuote 챗봇이 고른 값을 /quote/ 로 넘기는 자리(sessionStorage — 주소에는 아무것도 붙이지 않는다)
// config.js 를 여기서 불러오지 않는다 — 불러오면 번들에 설정 전체(법인 정보 포함)가 남는다. 주소는 부르는 쪽이 넘긴다.
// 모듈을 불러올 때는 window·document 를 건드리지 않는다(정적 빌드에서 import 되어도 안전해야 한다).

/** 구분 — 접수 서버가 받는 값과 글자까지 같아야 한다 */
export const INTAKE_KINDS = ['상업용 설치', '상업용 관리·세척', '설치 1대·7대 이상', '가격 문의 상품', 'A/S', '주문·일정 문의'] as const;
export const PRODUCT_KIND = '가격 문의 상품';
export const MAX_MEMO = 500;

export type Intake = {
  kind: string; name: string; phone: string; region: string;
  units: string; product: string; memo: string; path: string;
  agree: boolean;
  /** 사람에게 안 보이는 칸 — 채워져 오면 서버가 스팸으로 거른다 */
  hp: string;
};
export type IntakeErrors = Partial<Record<'kind' | 'name' | 'phone' | 'region' | 'agree', string>>;

// 0·O·1·I 를 뺀 32자 — 32 로 나누어떨어져 바이트 하나(& 31)가 편향 없이 한 글자가 된다
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** 접수번호. now 는 시험용 — 한국시간은 서머타임이 없어 +9시간 고정이다 */
export function newReceiptId(now: Date = new Date()): string {
  const day = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(2, 10).replace(/-/g, '');
  const rnd = crypto.getRandomValues(new Uint8Array(4));
  return `${day}-${Array.from(rnd, (b) => ALPHABET[b & 31]).join('')}`;
}

const MESSAGES: Required<IntakeErrors> = {
  kind: '구분을 골라 주세요.',
  name: '이름이나 상호를 적어 주세요.',
  phone: '연락처를 확인해 주세요. 예: 010-1234-5678',
  region: '시·구까지 적어 주세요. 예: 성남시 분당구',
  agree: '개인정보 수집·이용에 동의하셔야 접수할 수 있습니다.',
};

/** 국내 번호 — 지역번호·휴대전화·050 은 0 으로 시작해 9~12자리, 대표번호(1588 등)는 8자리. +82 로 적은 번호는 0 으로 바꿔 본다 */
const isPhone = (v: string) => /^(0\d{8,11}|1\d{7})$/.test(v.replace(/\D/g, '').replace(/^82/, '0').replace(/^00/, '0'));

export function intakeErrors(v: Intake): IntakeErrors {
  const e: IntakeErrors = {};
  if (!(INTAKE_KINDS as readonly string[]).includes(v.kind)) e.kind = MESSAGES.kind;
  if (!v.name.trim()) e.name = MESSAGES.name;
  if (!isPhone(v.phone)) e.phone = MESSAGES.phone;
  if (!/[가-힣]{2,}/.test(v.region)) e.region = MESSAGES.region;
  if (!v.agree) e.agree = MESSAGES.agree;
  return e;
}

/** sent = 서버로 보내 봤는지. false 면 필수 칸이 비어 보내지 않았다 */
export type IntakeResult = { ok: boolean; sent: boolean; id: string; errors: IntakeErrors };

/** 접수 한 건을 보내는 함수. 필수 칸이 비면 보내지 않는다. ok 는 서버가 { ok: true } 로 답한 때만 true 다.
    보내는 동안 또 부르면 null. 본문이 문자열이라 Content-Type 이 text/plain 이 되고 사전 요청(preflight)이 없다 */
export function intakeSender(endpoint: string, timeoutMs = 20_000) {
  const id = newReceiptId();
  let busy = false;
  return async (v: Intake): Promise<IntakeResult | null> => {
    if (busy) return null;
    const errors = intakeErrors(v);
    if (Object.keys(errors).length) return { ok: false, sent: false, id, errors };
    busy = true;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: stop.signal,
        body: JSON.stringify({ v: 2, id, ...v }),
      });
      const r = await res.json();
      if (r?.ok === true) return { ok: true, sent: true, id, errors: {} };
      const field = String(r?.reason) as keyof IntakeErrors;
      return { ok: false, sent: true, id, errors: Object.keys(MESSAGES).includes(field) ? { [field]: MESSAGES[field] } : {} };
    } catch {
      return { ok: false, sent: true, id, errors: {} }; // 연결 실패·시간 초과·JSON 이 아닌 답
    } finally {
      clearTimeout(timer);
      busy = false;
    }
  };
}

/** 챗봇에서 고른 값 — 이름·연락처는 묻지 않으므로 여기 없다 */
export type QuoteDraft = Partial<Pick<Intake, 'kind' | 'units' | 'product' | 'memo'>>;
const KEY = 'bd_quote';

export function putQuote(d: QuoteDraft): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 저장소가 막힌 브라우저 — 빈 폼으로 간다 */ }
}
/** 한 번 꺼내면 지운다 — 나중에 푸터로 다시 들어온 접수에 예전 제품 이름이 남지 않게 */
export function takeQuote(): QuoteDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    sessionStorage.removeItem(KEY);
    return d && typeof d === 'object' ? d : null;
  } catch { return null; }
}
