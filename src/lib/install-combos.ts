// 설치 상품 구성 고르기 — 사례 페이지의 실 수별 가격표와 챗봇의 상품 추천이 같이 쓴다.
// 값은 config.js 의 SHOP_INSTALL_COMBOS(브랜드 → 실 수 → { idx: 쇼핑몰 상품 번호, price: 판매가 }) 한 곳이다.
// 이 파일은 아무것도 불러오지 않는다 — 검사(scripts/check-install-combos.mjs)가 그대로 불러 돌린다.

export type Combo = { idx?: number | null; price?: number };
export type Combos = Record<string, Record<string, Combo>>;
export type Pick = { brand: string; n: number; idx: number; price: number };

/** 가격표·추천의 실 수 범위. 그 밖(1대, 7대 이상)은 견적 문의로 간다 */
export const MIN_ROOMS = 2;
export const MAX_ROOMS = 6;
/** 가격표를 다는 사례 공간 — 상업공간(사무실·상가·병원·식당·공장)은 견적 문의로 간다 */
const HOME_SPACES = new Set(['아파트', '주택', '빌라', '오피스텔']);

/** 상품 번호·판매가가 둘 다 있는 구성만 쓴다 — 하나라도 비면 그 줄·추천을 그리지 않는다(죽은 링크 금지, 빈 번호는 검사가 잡는다) */
export const ready = (c?: Combo): c is { idx: number; price: number } =>
  !!c && Number.isInteger(c.idx) && (c.idx as number) > 0 && Number.isInteger(c.price) && (c.price as number) > 0;

const pick = (combos: Combos, brand: string, n: number): Pick[] => {
  const c = combos[brand]?.[n];
  return ready(c) ? [{ brand, n, idx: c.idx, price: c.price }] : [];
};

export const won = (price: number) => `${price.toLocaleString('ko-KR')}원`;
export const productPath = (idx: number) => `/shop_view/?idx=${idx}`;

/** 설치 사례의 가격표 — 3·4·5실, 사례가 6대 이상이면 6실, 2대면 2실을 더한다.
    same = 사례와 같은 실 수, more = 7대 이상 사례(가격표 끝에 '7실 이상은 견적 문의') */
export function caseRows(combos: Combos, c: { type: string; brand: string; space: string; units: number }) {
  if (c.type !== '설치' || !HOME_SPACES.has(c.space)) return { rows: [], more: false };
  const ns = [3, 4, 5];
  if (c.units === MIN_ROOMS) ns.unshift(MIN_ROOMS);
  if (c.units >= MAX_ROOMS) ns.push(MAX_ROOMS);
  const rows = ns.flatMap((n) => pick(combos, c.brand, n)).map((r) => ({ ...r, same: r.n === c.units }));
  return { rows, more: rows.length > 0 && c.units > MAX_ROOMS };
}

/** 챗봇 설치 흐름의 주거 선택지 — 사례 가격표를 다는 공간(HOME_SPACES) 네 곳과 같다. 챗봇이 HOME_SPACE 로 불러
    위치 질문(아파트(건물)명)·상품 추천·접수 카드 상품 링크를 가른다. 값을 바꾸면 검사(check-install-combos·check-commercial)도 같이 */
export const CHAT_HOME_SPACE = '아파트·빌라·주택·오피스텔';

/** 챗봇 설치 흐름의 추천 — 주거(CHAT_HOME_SPACE), 대수가 정확히 2~6('약 4대'·'3~5대'는 아님), 삼성·LG(상담 후 결정이면 둘 다).
    빈 배열이면 지금처럼 상담으로 간다 */
export function chatOffers(combos: Combos, d: Record<string, string | undefined>): Pick[] {
  const n = Number(/^(\d+)대$/.exec(d.대수 ?? '')?.[1]);
  if (d.공간 !== CHAT_HOME_SPACE || !(n >= MIN_ROOMS && n <= MAX_ROOMS)) return [];
  const brands = d.브랜드 === '상담 후 결정' ? Object.keys(combos) : [d.브랜드 ?? ''];
  return brands.flatMap((b) => pick(combos, b, n));
}
