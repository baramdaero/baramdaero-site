// 설치 상품 구성 고르기 — 사례 상세 맨 아래 상품 카드와 챗봇의 상품 추천이 같이 쓴다.
// 값은 config.js 의 SHOP_INSTALL_COMBOS(브랜드 → 실 수 → { idx: 쇼핑몰 상품 번호, price: 판매가 }) 한 곳이다.
// 이 파일은 아무것도 불러오지 않는다 — 검사(scripts/check-install-combos.mjs)가 그대로 불러 돌린다.

export type Combo = { idx?: number | null; price?: number };
export type Combos = Record<string, Record<string, Combo>>;
export type Pick = { brand: string; n: number; idx: number; price: number };

/** 상품 카드·추천의 실 수 범위. 그 밖(1대, 7대 이상)은 /quote/ 로 간다 */
export const MIN_ROOMS = 2;
export const MAX_ROOMS = 6;
/** 상품 카드를 다는 사례 공간 — 상업공간(사무실·상가·병원·식당·공장)은 /quote/ 로 간다 */
export const HOME_SPACES = new Set(['아파트', '주택', '빌라', '오피스텔']);

/** 상품 번호·판매가가 둘 다 있는 구성만 쓴다 — 하나라도 비면 그 카드·추천을 그리지 않는다(죽은 링크 금지, 빈 번호는 검사가 잡는다) */
export const ready = (c?: Combo): c is { idx: number; price: number } =>
  !!c && Number.isInteger(c.idx) && (c.idx as number) > 0 && Number.isInteger(c.price) && (c.price as number) > 0;

const pick = (combos: Combos, brand: string, n: number): Pick[] => {
  const c = combos[brand]?.[n];
  return ready(c) ? [{ brand, n, idx: c.idx, price: c.price }] : [];
};

export const won = (price: number) => `${price.toLocaleString('ko-KR')}원`;
export const productPath = (idx: number) => `/shop_view/?idx=${idx}`;

/** 설치 사례 상세 맨 아래 상품 카드 — 3·4·5실, 사례가 6대 이상이면 6실, 2대면 2실을 더하고 실 수마다 삼성 → LG(config 순서) 두 장.
    사례 브랜드와 상관없이 둘 다 넣되, 삼성·LG 사례에만 붙인다(2026-12-10 대표, 블로그 B안). 카드에 금액은 적지 않지만 판매가(price)가 비면
    ready() 가 그 구성을 빼므로 카드도 빠진다 — 카드가 다 빠지면 요약 표 아래 당부 한 줄도 없다(챗봇 추천과 같은 조건).
    same = 사례와 같은 실 수('이 현장 실 수'), more = 7대 이상 사례(카드 끝에 7실 이상 견적 접수 줄) */
export function caseRows(combos: Combos, c: { type: string; brand: string; space: string; units: number }) {
  if (c.type !== '설치' || !HOME_SPACES.has(c.space) || !Object.hasOwn(combos, c.brand)) return { rows: [], more: false };
  const ns = [3, 4, 5];
  if (c.units === MIN_ROOMS) ns.unshift(MIN_ROOMS);
  if (c.units >= MAX_ROOMS) ns.push(MAX_ROOMS);
  const rows = ns.flatMap((n) => Object.keys(combos).flatMap((b) => pick(combos, b, n))).map((r) => ({ ...r, same: r.n === c.units }));
  return { rows, more: rows.length > 0 && c.units > MAX_ROOMS };
}

/** 요약 표 아래 당부 한 줄(카드가 붙는 사례만) — here = '이 현장 실 수' 카드의 실 수, coupon = 맨 끝 시크릿 쿠폰이 나오는지.
    블로그 당부(2026-12-10 대표 승인)에서 '글'·'블로그 보고 오신 분께 드리는'만 뺀 문장. '실 수별'은 줄바꿈 없는 공백(360px 에서 '실 / 수별'로 끊기지 않게).
    2실 사례도 쿠폰을 말한다 — 시크릿 쿠폰이 설치 2대부터 나온다(2026-12-22 대표).
    사례 화면([id].astro)과 화면 검사(check-install-combos --dist)가 이 함수 하나를 같이 쓴다.
    2026-12-17 대표: 모바일에서 읽히게 두 줄(lines — 화면이 줄마다 끊는다)로 나누고, 쿠폰은 따로 돋보이는 줄(coupon)로, '끝까지 봐 주세요' 대신 '맨 아래로 가기' 링크 */
export const caseNote = (here: number | undefined, coupon: boolean) => ({
  lines: here ? [`맨 아래에서 이 현장과 같은 ${here}실을 비롯해`, '실 수별 상품 가격을 바로 볼 수 있습니다.'] : ['맨 아래에서 실 수별 상품 가격을', '바로 볼 수 있습니다.'],
  coupon,
});

/** 챗봇 설치 흐름의 주거 선택지 — 사례 상품 카드를 다는 공간(HOME_SPACES) 네 곳과 같다. 챗봇이 HOME_SPACE 로 불러
    상품 추천과 견적 접수를 가른다. 값을 바꾸면 검사(check-install-combos·check-commercial)도 같이 */
export const CHAT_HOME_SPACE = '아파트·빌라·주택·오피스텔';

/** 챗봇 설치 흐름에서 브랜드를 못 정한 손님 — 삼성·LG 를 나란히 보여 준다 */
export const ANY_BRAND = '아직 못 정했어요';

/** 챗봇 설치 흐름의 추천 — 주거(CHAT_HOME_SPACE), 대수가 정확히 2~6('약 4대'·'3~5대'는 아님), 삼성·LG(ANY_BRAND 면 둘 다).
    빈 배열이면 상품 목록이나 /quote/ 로 간다(Chatbot.astro install.units) */
export function chatOffers(combos: Combos, d: Record<string, string | undefined>): Pick[] {
  const n = Number(/^(\d+)대$/.exec(d.대수 ?? '')?.[1]);
  if (d.공간 !== CHAT_HOME_SPACE || !(n >= MIN_ROOMS && n <= MAX_ROOMS)) return [];
  const brands = d.브랜드 === ANY_BRAND ? Object.keys(combos) : [d.브랜드 ?? ''];
  return brands.flatMap((b) => pick(combos, b, n));
}
