// 실 수별 설치 상품 회귀 검사 — src/lib/install-combos.ts(사례 상세 상품 카드 고르기·당부 한 줄·챗봇 추천)와 config.js SHOP_INSTALL_COMBOS.
// 실행: npm run test:chat (규칙 + 값) · npm run test:shop (빌드 뒤 --dist: 사례 화면이 규칙대로 그려졌는지까지)
// 상품 번호(idx)가 빈 구성은 화면에서 조용히 빠지므로 여기서 실패로 잡는다.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { sep } from 'node:path';
import { SITE_CONFIG, shopHref } from '../src/config.js';

const lib = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync(new URL('../src/lib/install-combos.ts', import.meta.url), 'utf8'))));
const { readAsk } = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync(new URL('../src/lib/chat-link.ts', import.meta.url), 'utf8'))));
const { caseRows, caseNote, chatOffers, won, productPath, MIN_ROOMS, MAX_ROOMS, HOME_SPACES } = lib;
// 카드 배지 — 쇼핑몰 홈과 같은 값(2-발화기준 개정 이력 2026-12-10 (4)). config 와 화면을 이 값에 대 본다
const BADGES = { 3: ['추천'], 4: ['베스트', '추천'], 5: ['추천'] };

// ── 규칙: 가짜 값으로 ─────────────────────────────────────────
// 1·7·8실 값도 넣어 둔다 — 범위(2~6) 밖을 값이 없어서가 아니라 규칙이 막는지 본다
const full = (base) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, { idx: base + n, price: n * 1_000_000 }]));
const C = { 삼성: full(100), LG: full(200) };
// 사례 상세 상품 카드(2026-12-10 대표, 블로그 B안) — 실 수마다 삼성 → LG 두 장, 사례 브랜드와 상관없이 둘 다, 금액 없음
const rows = (brand, units, space = '아파트', type = '설치', combos = C) => {
  const r = caseRows(combos, { type, brand, space, units });
  return { cards: r.rows.map((x) => `${x.brand}${x.n}`), here: r.rows.filter((x) => x.same).map((x) => `${x.brand}${x.n}`), more: r.more, idx: r.rows.map((x) => x.idx) };
};
const pair = (...ns) => ns.flatMap((n) => [`삼성${n}`, `LG${n}`]);
// 결정표(지시문 4-2): 1대 3·4·5실 · 2대 2~5실 · 3~5대 3·4·5실 · 6대 3~6실 · 7대 이상 3~6실 + 견적 접수 줄
assert.deepEqual(rows('LG', 1), { cards: pair(3, 4, 5), here: [], more: false, idx: [103, 203, 104, 204, 105, 205] }, "1대 사례는 3·4·5실, '이 현장 실 수' 없음");
assert.deepEqual(rows('삼성', 2), { cards: pair(2, 3, 4, 5), here: ['삼성2', 'LG2'], more: false, idx: [102, 202, 103, 203, 104, 204, 105, 205] }, '2대 사례는 2실을 더하고 2실 두 장에 표시');
for (const n of [3, 4, 5]) assert.deepEqual(rows(n % 2 ? 'LG' : '삼성', n), { cards: pair(3, 4, 5), here: [`삼성${n}`, `LG${n}`], more: false, idx: [103, 203, 104, 204, 105, 205] }, `${n}대 사례는 3·4·5실, ${n}실 두 장에 표시`);
assert.deepEqual(rows('LG', 6), { cards: pair(3, 4, 5, 6), here: ['삼성6', 'LG6'], more: false, idx: [103, 203, 104, 204, 105, 205, 106, 206] }, '6대 사례는 6실을 더하고 6실 두 장에 표시');
assert.deepEqual(rows('LG', 7), { cards: pair(3, 4, 5, 6), here: [], more: true, idx: [103, 203, 104, 204, 105, 205, 106, 206] }, '7대 이상은 6실까지 + 견적 접수, 표시 없음');
assert.deepEqual(rows('삼성', 19).more, true);
for (const u of [1, 2, 3, 4, 5, 6, 7, 8, 12]) {
  assert.deepEqual(rows('삼성', u).cards, rows('LG', u).cards, `${u}대: 사례 브랜드와 상관없이 같은 카드(삼성·LG 둘 다)`);
  assert.ok([0, 2].includes(rows('LG', u).here.length), `${u}대: '이 현장 실 수'는 0장이나 2장`);
}
assert.deepEqual(rows('캐리어', 4).cards, [], '삼성·LG 밖 브랜드 사례에는 카드가 없다');
assert.deepEqual(rows('기타', 7), { cards: [], here: [], more: false, idx: [] }, '카드가 없으면 견적 접수 줄도 없다');
assert.deepEqual(rows('toString', 4).cards, [], '브랜드 이름은 config 의 브랜드만(객체 기본 속성 이름 제외)');
assert.deepEqual(rows('삼성', 4, '상가').cards, [], '상업공간 사례는 카드가 없다');
assert.deepEqual(rows('삼성', 4, '공장').cards, []);
assert.deepEqual(rows('LG', 4, '오피스텔').cards, pair(3, 4, 5));
assert.deepEqual(rows('삼성', 4, '아파트', '세척').cards, [], '세척 사례는 카드가 없다');
// 상품 번호·판매가가 빈 구성은 카드를 그리지 않는다(죽은 링크 금지) — 그 브랜드 그 실 수만 빠진다
const holes = { 삼성: { ...full(100), 4: { idx: null, price: 5_480_000 }, 5: { idx: 105, price: 0 } }, LG: full(200) };
assert.deepEqual(rows('삼성', 4, '아파트', '설치', holes), { cards: ['삼성3', 'LG3', 'LG4', 'LG5'], here: ['LG4'], more: false, idx: [103, 203, 204, 205] }, '번호·값이 빈 카드가 그려진다');
assert.deepEqual(rows('삼성', 4, '아파트', '설치', { 삼성: { 4: { idx: 1.5, price: 1 } } }).cards, [], '정수가 아닌 번호가 통과한다');
// 요약 표 아래 당부(지시문 4-5) — '이 현장 실 수'가 있으면 그 실 수, 쿠폰이 없으면 쿠폰 줄을 뺀다. '실 수별'은 줄바꿈 없는 공백( )
// 2026-12-17 대표: 모바일 기준 두 줄로 끊고, 쿠폰은 따로 돋보이는 줄, '끝까지 봐 주세요' 대신 '맨 아래로 가기' 링크
assert.deepEqual(caseNote(4, true), { lines: ['맨 아래에서 이 현장과 같은 4실을 비롯해', '실 수별 상품 가격을 바로 볼 수 있습니다.'], coupon: true });
assert.deepEqual(caseNote(undefined, true), { lines: ['맨 아래에서 실 수별 상품 가격을', '바로 볼 수 있습니다.'], coupon: true });
// 2실 사례도 쿠폰을 말한다 — 시크릿 쿠폰이 설치 2대부터 나온다(2026-12-22 대표)
for (const coupon of [true, false]) assert.deepEqual(caseNote(2, coupon), { lines: ['맨 아래에서 이 현장과 같은 2실을 비롯해', '실 수별 상품 가격을 바로 볼 수 있습니다.'], coupon }, `2실 당부(쿠폰 ${coupon ? '있음' : '없음'})`);
for (const n of [3, 4, 5, 6]) assert.equal(caseNote(n, true).coupon, true, `${n}실 당부는 쿠폰 줄 그대로`);
assert.deepEqual(caseNote(undefined, false), { lines: ['맨 아래에서 실 수별 상품 가격을', '바로 볼 수 있습니다.'], coupon: false });

// 챗봇 분기: 아파트·빌라·주택 + 삼성·LG(브랜드 미정이면 둘 다) + 정확히 2~6대일 때만 추천, 나머지는 빈 배열(= 상품 목록이나 /quote/)
const offer = (d, combos = C) => chatOffers(combos, d).map((o) => `${o.brand}${o.n}:${o.idx}:${o.price}`);
const home = { 공간: lib.CHAT_HOME_SPACE, 브랜드: '삼성' };
assert.equal(home.공간, '아파트·빌라·주택·오피스텔', '챗봇 주거 선택지(추천과 견적 접수를 가르는 값)');
assert.deepEqual(offer({ ...home, 대수: '4대' }), ['삼성4:104:4000000'], '아파트+삼성+4대 → 추천');
assert.deepEqual(offer({ ...home, 브랜드: 'LG', 대수: '2대' }), ['LG2:202:2000000']);
assert.deepEqual(offer({ ...home, 대수: '6대' }), ['삼성6:106:6000000']);
assert.deepEqual(offer({ ...home, 브랜드: lib.ANY_BRAND, 대수: '5대' }), ['삼성5:105:5000000', 'LG5:205:5000000'], '브랜드 미정 → 삼성·LG 두 줄');
assert.deepEqual(offer({ ...home, 공간: '상업공간·오피스', 대수: '4대' }), [], '상업공간 → 추천 없음');
assert.deepEqual(offer({ ...home, 공간: '관공서·공공시설', 대수: '4대' }), [], '관공서 → 추천 없음');
assert.deepEqual(offer({ ...home, 대수: '8대' }), [], '8대 → 추천 없음');
assert.deepEqual(offer({ ...home, 대수: '7대' }), [], '7대 → 추천 없음');
assert.deepEqual(offer({ ...home, 대수: '1대' }), [], '1대 → 추천 없음');
assert.deepEqual(offer({ ...home, 대수: '약 4대' }), [], '어림 대수 → 추천 없음');
assert.deepEqual(offer({ ...home, 대수: '3~5대' }), [], '범위 대수 → 추천 없음');
assert.deepEqual(offer({ ...home, 브랜드: '캐리어', 대수: '4대' }), [], '다른 브랜드 → 추천 없음');
assert.deepEqual(offer({ 공간: home.공간, 대수: '4대' }), [], '브랜드를 안 고른 채로 추천한다');
for (const old of ['아파트·주택', '아파트·빌라·주택']) assert.deepEqual(offer({ ...home, 공간: old, 대수: '4대' }), [], `예전 공간 값(${old})은 추천하지 않는다 — 챗봇과 같은 값만`);
// 챗봇 주거 선택지의 네 곳 = 사례 상품 카드를 다는 공간(오피스텔 사례에는 카드가 붙는데 챗봇 선택지에 없던 것, 2026-12-10 점검)
for (const s of home.공간.split('·')) assert.deepEqual(rows('삼성', 4, s).cards, pair(3, 4, 5), `챗봇 주거 '${s}': 사례 상품 카드 공간이 아니다`);
assert.deepEqual(offer({ ...home, 대수: '4대' }, holes), [], '번호가 빈 구성 → 추천 없음');
assert.deepEqual(offer({ ...home, 브랜드: lib.ANY_BRAND, 대수: '4대' }, { ...C, 삼성: holes.삼성 }), ['LG4:204:4000000'], '번호가 빈 브랜드만 빠진다');

assert.equal(won(5_480_000), '5,480,000원');
assert.equal(won(12_340_000), '12,340,000원');
assert.equal(productPath(179), '/shop_view/?idx=179');
assert.deepEqual([MIN_ROOMS, MAX_ROOMS], [2, 6]);

// ── 값: config.js SHOP_INSTALL_COMBOS ─────────────────────────
const fails = [];
const seen = new Map();
for (const brand of SITE_CONFIG.BRANDS_INSTALL) {
  const table = SITE_CONFIG.SHOP_INSTALL_COMBOS[brand];
  if (!table) { fails.push(`${brand}: 구성이 없다`); continue; }
  const keys = Object.keys(table).map(Number);
  if (keys.join() !== '2,3,4,5,6') fails.push(`${brand}: 실 수가 2~6 이 아니다 (${keys.join(',')}) — 1대·7실 이상은 /quote/ 로 간다`);
  let prev = 0;
  for (const n of keys) {
    const { idx, price } = table[n];
    if (!(Number.isInteger(idx) && idx > 0)) fails.push(`${brand} ${n}실: 상품 번호가 비었다 — 사례 상품 카드·챗봇 추천에서 빠진다`);
    // 화면 확인용 임시 번호(900번대)로 병합되지 않게. ponytail: 실제 상품 번호가 900번대에 이르면 임시 범위를 옮긴다
    else if (idx >= 900 && idx < 1000) fails.push(`${brand} ${n}실: 상품 번호 ${idx} 는 화면 확인용 임시 번호(900번대)다 — 실제 상품 번호로`);
    else if (seen.has(idx)) fails.push(`${brand} ${n}실: 상품 번호 ${idx} 가 ${seen.get(idx)} 과 같다 — 붙여 넣기 실수인지 확인(한 상품을 옵션으로 나눠 팔면 이 검사를 고친다)`);
    else seen.set(idx, `${brand} ${n}실`);
    if (!(Number.isInteger(price) && price > 0)) fails.push(`${brand} ${n}실: 판매가가 비었다 — 카드에 금액은 안 적어도 ready() 가 막아 사례 상품 카드·챗봇 추천에서 빠진다(카드가 다 빠지면 당부 한 줄도)`);
    else if (price <= prev) fails.push(`${brand} ${n}실: 판매가 ${won(price)} 가 한 실 적은 구성(${won(prev)})보다 높지 않다 — 자릿수를 확인`);
    prev = price || prev;
  }
}
// 카드 순서는 실 수마다 삼성 → LG — config 의 브랜드 순서가 곧 카드 순서다
if (Object.keys(SITE_CONFIG.SHOP_INSTALL_COMBOS).join() !== '삼성,LG') fails.push(`SHOP_INSTALL_COMBOS 브랜드 순서가 삼성 → LG 가 아니다 (${Object.keys(SITE_CONFIG.SHOP_INSTALL_COMBOS).join(' → ')}) — 사례 상품 카드 순서가 바뀐다`);
// 카드의 구성 평형 — 실 수만큼, 비면 카드에 'undefined평형'이 나간다
for (let n = MIN_ROOMS; n <= MAX_ROOMS; n++) {
  const sizes = SITE_CONFIG.SHOP_INSTALL_SIZES?.[n];
  if (!sizes || sizes.split('·').length !== n || !sizes.split('·').every((x) => /^\d+$/.test(x))) fails.push(`SHOP_INSTALL_SIZES ${n}실: 평형 '${sizes}' 이 ${n}개가 아니다 — 사례 상품 카드의 평형 줄`);
}
if (JSON.stringify(SITE_CONFIG.SHOP_INSTALL_BADGES) !== JSON.stringify(BADGES)) fails.push(`SHOP_INSTALL_BADGES 가 정한 값과 다르다 (${JSON.stringify(SITE_CONFIG.SHOP_INSTALL_BADGES)}) — 쇼핑몰 홈 배지와 같게: ${JSON.stringify(BADGES)}`);
// 회원 쿠폰 안내도 경로·문구가 비면 화면에서 조용히 빠진다 — 여기서 잡는다
if (!SITE_CONFIG.SECRET_COUPON_PATH?.startsWith('/') || !SITE_CONFIG.SECRET_COUPON_TEXT) fails.push('회원 쿠폰 안내: SECRET_COUPON_PATH·SECRET_COUPON_TEXT 가 비었다 — 사례 상품 카드 끝의 쿠폰 받기가 빠진다');
// 시크릿 쿠폰 화면은 설치 절차를 먼저 보여 준다 — 그리로 가는 단추는 모두 이 이름이고, 이름은 config 한 곳에만 있다(2026-12-23 대표)
const SECRET_CTA = '설치 절차 보고 쿠폰 받기';
const chatSrc = () => readFileSync(new URL('../src/components/Chatbot.astro', import.meta.url), 'utf8');
if (SITE_CONFIG.SECRET_COUPON_CTA !== SECRET_CTA) fails.push(`SECRET_COUPON_CTA '${SITE_CONFIG.SECRET_COUPON_CTA}' (기대 '${SECRET_CTA}')`);
// 세척도 같다 — 세척 절차를 보고 받는다. 두 주소의 # 뒤는 쇼핑몰 쿠폰 화면의 설치 절차·세척 절차 자리다(2026-12-23)
const CLEAN_CTA = '세척 절차 보고 쿠폰 받기';
if (SITE_CONFIG.SECRET_COUPON_CLEAN_CTA !== CLEAN_CTA) fails.push(`SECRET_COUPON_CLEAN_CTA '${SITE_CONFIG.SECRET_COUPON_CLEAN_CTA}' (기대 '${CLEAN_CTA}')`);
if (chatSrc().includes(CLEAN_CTA)) fails.push('Chatbot.astro: 세척 쿠폰 단추 이름은 config SECRET_COUPON_CLEAN_CTA 에서만 읽는다');
assert.deepEqual([SITE_CONFIG.SECRET_COUPON_PATH, SITE_CONFIG.SECRET_COUPON_CLEAN_PATH, SITE_CONFIG.COUPON_PATH], ['/secretcoupon#guide', '/secretcoupon#clean-guide', '/couponpack'], '쿠폰 주소 셋');
// 쿠폰 금액 — 대수별 값에서 나오는 숫자라 한쪽만 고치면 여기서 걸린다. 띠와 가이드 배너의 최대 금액 = 설치 최고 + 세척 10% + 설치 고객 세척 50%(각 최대 10만 원)
{
  const man = (t) => Number(/(\d+)만 원/.exec(t ?? '')?.[1]), A = SITE_CONFIG.SECRET_COUPON_AMOUNTS, clean = man(SITE_CONFIG.SECRET_COUPON_CLEAN_TERMS);
  assert.deepEqual(Object.values(A).map(man), [25, 35, 40, 45, 50], '설치 대수별 시크릿 쿠폰(2~6대, 만 원) — 쇼핑몰과 같은 값');
  assert.equal(SITE_CONFIG.SECRET_COUPON_TOTAL, `최대 ${man(A[6]) + clean + 10}만 원`, 'SECRET_COUPON_TOTAL 은 띠와 같은 합계 금액');
  for (const key of ['SECRET_COUPON_TEXT', 'COUPON_NOTE_INSTALL']) assert.ok(SITE_CONFIG[key].includes(`최대 ${A[6]}`), `${key}: 설치 쿠폰 최고액 ${A[6]}`);
  const [join] = SITE_CONFIG.COUPON_SLIDES;
  assert.deepEqual([man(join.amount), man(join.badge)], [man(A[6]) + clean + 10, man(A[6]) + clean + 10], '띠 첫 슬라이드의 합계 금액');
}
for (const f of ['components/Chatbot.astro', 'components/cases/ShopRooms.astro', 'pages/cases/[id].astro']) {
  const src = readFileSync(new URL(`../src/${encodeURIComponent(f).replaceAll('%2F', '/')}`, import.meta.url), 'utf8');
  if (!src.includes('SITE_CONFIG.SECRET_COUPON_CTA') || src.includes(SECRET_CTA)) fails.push(`src/${f}: 시크릿 쿠폰 단추 이름은 config SECRET_COUPON_CTA 에서만 읽는다`);
}
// 챗봇 배선 — 상태 머신 정의를 그대로 돌려(check-commercial.mjs 와 같은 방식) 대수 다음 분기와 추천 화면을 실제로 부른다
const chat = chatSrc();
// 정규식 뒤돌아보기('(?<')는 iOS 16.4 전 사파리에서 챗봇 스크립트 전체를 멈춘다 — 빌드 없이 원문에서 먼저 본다(빌드본은 --dist 에서 한 번 더)
assert.ok(!chat.includes('(?<'), "Chatbot.astro 에 정규식 '(?<' — iOS 16.4 전 사파리에서 챗봇이 통째로 멈춘다");
assert.ok(!/(?:\|\||&&|\?\?)=/.test(chat), 'Chatbot.astro 에 논리 대입 연산자 — iOS 14 전 사파리에서 챗봇이 통째로 멈춘다(x = x || … 로)');
// 설정이 빈 경우도 보게 불러올 때마다 새로 돌린다(over = 덮어쓸 설정)
const load = (over = {}) => {
  const conf = { ...SITE_CONFIG, SHOP_INSTALL_COMBOS: C, ...over };
  const c = { SITE_CONFIG: conf, shopHref: (path) => (conf.SHOP_URL ? shopHref(path) : ''), chatOffers, productPath, won, MIN_ROOMS, MAX_ROOMS, HOME_SPACE: lib.CHAT_HOME_SPACE, ANY_BRAND: lib.ANY_BRAND, readAsk };
  vm.runInNewContext(stripTypeScriptTypes(chat.slice(chat.indexOf('  const L ='), chat.indexOf('  /* ---------- 렌더 프리미티브')))
    + '\nObject.assign(globalThis, { nodes: NODES, askData, parseUnits, unitValue, noShopProduct });', c);
  return c;
};
const ctx = load();
/** 한 화면의 말풍선과 칩 — 칩은 [이름, 가는 곳(href · '/quote/' · 다음 화면), 넘기는 값·쿠폰 위치] */
const screen = (id, d = {}, c = ctx) => {
  const n = c.nodes[id];
  const opts = typeof n.options === 'function' ? n.options(d) : n.options ?? [];
  return {
    say: [n.text].flat().flatMap((t) => (typeof t === 'function' ? t(d) : t)).join('\n'),
    chips: Array.from(opts, (o) => [o.label, o.href ?? (o.quote ? '/quote/' : o.tel ? `tel:${o.tel}` : o.next), o.quote ? JSON.parse(JSON.stringify(o.quote)) : o.coupon ?? '']),
  };
};
/** 채운 칩(그 화면에서 먼저 누르게 할 단추) 이름 — 화면마다 하나 */
const filled = (id, d = {}, c = ctx) => { const o = c.nodes[id].options; return Array.from(typeof o === 'function' ? o(d) : o).filter((x) => (x.href || x.quote) && !x.sub).map((x) => x.label).join(); };
assert.match(chat, /linkChip\(opt\.label, opt\.href, !opt\.sub\)/, '쇼핑몰 칩도 sub 가 아니면 채운 칩');
assert.equal(ctx.nodes['install.space'].options[0].set.공간, home.공간, '챗봇의 주거 공간 값과 추천 규칙(chatOffers)의 값이 같다');
const go = (d) => ctx.nodes['install.units'].input.next(d);
assert.equal(go({ ...home, 대수: '4대' }), 'install.offer', '아파트+삼성+4대 → 추천 화면');
const one = { ...home, 대수: '4대' }, both = { ...home, 브랜드: lib.ANY_BRAND, 대수: '5대' };
assert.match(screen('install.offer', one).say, /^삼성 4실 · 4,000,000원\n실내기 4대 \+ 실외기 1대\n다배관 기준 · VAT·기본 설치 포함\n추가 작업·비용은 작업 전에 안내\n바람대로 시크릿 쿠폰\n4대 설치 40만 원$/, '추천 화면 전체 — 살 수 있는 구성이라 견적 접수 안내를 붙이지 않는다');
assert.match(screen('install.offer', { ...home, 대수: '6대' }).say, /^삼성 6실 · 6,000,000원\n실내기 6대 \+ 실외기 1대\n단배관 기준 · /, '6실은 다배관 상품이 없어 단배관 기준');
// 쿠폰은 고른 대수의 금액 — 2~6대가 다 있어야 하고, 단추는 상품과 쿠폰뿐이다(2026-12-22)
for (let n = MIN_ROOMS; n <= MAX_ROOMS; n++) for (const 브랜드 of ['삼성', 'LG', lib.ANY_BRAND]) {
  const s = screen('install.offer', { ...home, 브랜드, 대수: `${n}대` });
  assert.match(SITE_CONFIG.SECRET_COUPON_AMOUNTS[n] ?? '', /^\d+만 원$/, `SECRET_COUPON_AMOUNTS ${n}대 금액`);
  assert.ok(s.say.endsWith(`바람대로 시크릿 쿠폰\n${n}대 설치 ${SITE_CONFIG.SECRET_COUPON_AMOUNTS[n]}`), `${브랜드} ${n}대: 고른 대수의 쿠폰 금액`);
  assert.doesNotMatch(s.say, /견적|최대/, `${브랜드} ${n}대: 살 수 있는 구성에는 견적 안내가 없다`);
  assert.ok(s.chips.every(([, to]) => to.startsWith(shopHref('/'))), `${브랜드} ${n}대: 단추는 쇼핑몰로만`);
}
// 쿠폰 단추 둘 다 시크릿 쿠폰이다 — 설치 쪽 세 화면(상품·상품 목록·견적)은 설치 절차로, 세척 가격은 세척 절차로. GA 위치는 모두 chatbot
const SECRET = [SECRET_CTA, shopHref(SITE_CONFIG.SECRET_COUPON_PATH), 'chatbot'];
const CLEAN = [CLEAN_CTA, shopHref(SITE_CONFIG.SECRET_COUPON_CLEAN_PATH), 'chatbot'];
// 상품으로 가는 세 화면(설치 상품·상품 목록·세척 가격)은 쿠폰이 먼저다 — 회원가입을 하고 상품으로 가게(2026-12-23)
assert.deepEqual(screen('install.offer', one).chips, [SECRET, ['상품 보러 가기', shopHref(productPath(104)), '']], '추천 칩: 쿠폰(GA 위치 chatbot) → 상품. 견적 접수는 없다');
assert.deepEqual(screen('install.offer', both).chips.map((c) => c[0]), [SECRET_CTA, '삼성 상품 보기', 'LG 상품 보기'], '브랜드 미정 → 쿠폰 다음에 브랜드별 상품 칩');
for (const [id, d, want] of [['install.offer', one, SECRET_CTA], ['install.offer', both, SECRET_CTA], ['install.browse', { ...home, 대수: '모름' }, SECRET_CTA],
  ['install.quote', { ...home, 대수: '8대' }, '견적 접수하기'], ['clean.price', { 기종: '벽걸이' }, CLEAN_CTA]]) assert.equal(filled(id, d), want, `${id}: 채운 칩은 '${want}' 하나`);

// ── 2026-12-22 대표: 챗봇은 접수하지 않는다. 상품으로 보내거나 고른 값을 /quote/ 로 넘긴다 ──
const { INTAKE_KINDS } = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync(new URL('../src/lib/intake.ts', import.meta.url), 'utf8'))));
// 첫 메뉴 다섯
assert.deepEqual(screen('home').chips, [['설치 가격 보기', 'install.space', ''], ['세척 예약하기', 'clean.start', ''], ['상업용·7대 이상 견적 접수', '/quote/', {}],
  ['A/S 접수', 'as.q1', ''], ['자주 묻는 질문', 'etc', '']], '첫 메뉴');
// 설치 — 공간 → 브랜드 → 대수 → 상품. 신축·교체, 위치, 거주 상태, 인테리어는 묻지 않는다
assert.deepEqual(screen('install.space').chips.map((c) => c.slice(0, 2)), [[home.공간, 'install.brand'], ['상업공간·오피스', 'install.quote'], ['관공서·공공시설', 'install.quote']], '공간: 집만 상품으로');
assert.deepEqual(screen('install.brand').chips.map((c) => c.slice(0, 2)), [...SITE_CONFIG.BRANDS_INSTALL, lib.ANY_BRAND].map((b) => [b, 'install.units']));
assert.deepEqual(Object.keys(ctx.nodes).filter((id) => id.startsWith('install.')), ['install.space', 'install.brand', 'install.units', 'install.offer', 'install.browse', 'install.quote'], '설치 화면은 이 여섯뿐');
for (const [대수, want] of [['1대', 'install.quote'], ['7대', 'install.quote'], ['7대 이상', 'install.quote'], ['12대', 'install.quote'], ['7~9대', 'install.quote'], ['약 20대', 'install.quote'],
  ['6대 · 실외기 2대', 'install.quote'], ['실외기 2대', 'install.quote'], ['6대 이상', 'install.browse'], ['약 4대', 'install.browse'], ['3~8대', 'install.browse'], ['실외기 1대', 'install.browse'],
  ['34평이면 몇 대 필요해요?', 'install.browse'], ['방마다 1대씩 4대', 'install.browse']]) assert.equal(go({ ...home, 대수 }), want, `주거 '${대수}' → ${want}`);
for (const [공간, 대수, kind] of [['상업공간·오피스', undefined, '상업용 설치'], ['관공서·공공시설', undefined, '상업용 설치'], [home.공간, '8대', '설치 1대·7대 이상']]) {
  const q = screen('install.quote', { 공간, 브랜드: '삼성', 대수 });
  assert.deepEqual(q.chips, [['견적 접수하기', '/quote/', { kind, units: 대수 ?? '', memo: 공간 === home.공간 ? `${공간} · 브랜드: 삼성` : 공간 }], SECRET], `${공간} ${대수 ?? ''}: 견적 접수 → 쿠폰, 둘뿐`);
  assert.doesNotMatch(q.say, /쿠폰|할인/, `${공간} ${대수 ?? ''}: 견적 금액에서 쿠폰이 빠진다고 읽힐 말이 없다`);
}
// 대수는 모두 눌러서 고른다 — 2~6대는 상품, 1대와 7대 이상은 견적. 적게 하면 폰에서 한글 자판이 올라온다(2026-12-25)
for (const 브랜드 of [...SITE_CONFIG.BRANDS_INSTALL, lib.ANY_BRAND]) assert.deepEqual(screen('install.units', { 공간: home.공간, 브랜드 }).chips.map((c) => c.slice(0, 2)),
  [['1대', 'install.quote'], ...['2대', '3대', '4대', '5대', '6대'].map((n) => [n, 'install.offer']), ['7대 이상', 'install.quote'], ['잘 모르겠어요', 'install.browse']], `${브랜드}: 대수 단추`);
// 견적 접수는 붙이지 않는다(2026-12-22 대표). '6대 이상'처럼 하나로 못 읽은 답도 여기로 오고, 7대 이상은 화면 맨 아래 '처음으로'에서 첫 메뉴의 견적 접수로 간다
for (const 브랜드 of ['삼성', lib.ANY_BRAND]) for (const 대수 of ['모름', '6대 이상']) {
  const s = screen('install.browse', { ...home, 브랜드, 대수 });
  assert.deepEqual(s.chips, [SECRET, ['설치 상품·가격 보기', shopHref(SITE_CONFIG.SHOP_INSTALL_PATH), '']], `${브랜드} ${대수}: 쿠폰 → 쇼핑몰 설치 상품 목록, 둘뿐`);
  assert.ok(s.say.endsWith(`\n바람대로 시크릿 쿠폰\n${SITE_CONFIG.SECRET_COUPON_TEXT}`), `${브랜드} ${대수}: 대수를 몰라 전체 쿠폰 문구를 config 에서 읽는다`);
}
assert.match(chat, /data-chat-reset>처음으로<\/button>/, "'처음으로' 칩을 뺀 화면은 맨 아래 '처음으로'로 돌아간다");
// 세척 — 기종을 고르면 바로 가격과 예약. 대수·지역은 묻지 않는다. 값은 config 한 곳
assert.equal(SITE_CONFIG.SHOP_CLEAN_PATH, '/shop_view/?idx=24');
assert.deepEqual(Object.keys(ctx.nodes).filter((id) => id.startsWith('clean.')), ['clean.start', 'clean.price'], '세척 화면은 이 둘뿐');
assert.deepEqual(screen('clean.start').chips.map((c) => c.slice(0, 2)), [...SITE_CONFIG.CLEAN_PRICES.map((c) => c.label), '잘 모르겠어요'].map((l) => [l, 'clean.price']));
for (const c of SITE_CONFIG.CLEAN_PRICES) {
  const s = screen('clean.price', { 기종: c.label });
  assert.match(s.say, new RegExp(`^${c.label} 세척 ${won(c.price)}\n${c.unit ?? '1대'} 가격입니다\\.\n`), `${c.label}: 가격`);
}
for (const 기종 of [...SITE_CONFIG.CLEAN_PRICES.map((c) => c.label), '']) {
  const s = screen('clean.price', { 기종 });
  assert.deepEqual(s.chips, [CLEAN, ['분해세척 예약', shopHref(SITE_CONFIG.SHOP_CLEAN_PATH), ''], ['다른 기종 보기', 'clean.start', '']], `세척 ${기종 || '모름'}: 쿠폰 → 예약 → 다른 기종`);
  assert.ok(s.say.endsWith(`\n바람대로 시크릿 쿠폰\n${SITE_CONFIG.SECRET_COUPON_CLEAN_TEXT} · ${SITE_CONFIG.SECRET_COUPON_CLEAN_TERMS}`), `세척 ${기종 || '모름'}: 쿠폰 할인과 조건은 config 그대로`);
  assert.doesNotMatch(s.say, /회원가입/, `세척 ${기종 || '모름'}: 가입만 하면 10% 라고 읽힐 말이 없다`);
}
for (const c of SITE_CONFIG.CLEAN_PRICES) assert.ok(screen('clean.price', { 기종: '' }).say.includes(`· ${c.label} ${won(c.price)}`), `기종을 모르면 전체 가격: ${c.label}`);
// A/S — 고객이면 증상을 고르고 /quote/ 로, 아니면 제조사 번호와 세척. 누수는 전원 끄기가 첫 줄
assert.deepEqual(screen('as.q1').chips.map((c) => c.slice(0, 2)), [['예', 'as.symptom'], ['아니오 · 모르겠음', 'as.nonclient']]);
for (const o of ctx.nodes['as.symptom'].options) {
  const s = screen(o.next, o.set);
  assert.deepEqual(s.chips[0], ['A/S 접수하기', '/quote/', { kind: 'A/S', memo: `증상: ${o.label}` }], `${o.label} → /quote/`);
}
assert.ok(screen('as.leak').say.startsWith('먼저 전원을 꺼주세요.\n'), '누수 안내 첫 줄은 전원 끄기');
assert.deepEqual(screen('as.nonclient').chips.map((c) => c[1]), ['tel:15883366', 'tel:15447777', 'as.othermaker', 'clean.start', '/quote/']);
// 넘기는 구분은 접수 서버가 받는 글자 그대로거나 빈 값(손님이 고른다)
const FAQ_IDS = new Set(JSON.stringify(JSON.parse(readFileSync(new URL('../src/content/site/faq.json', import.meta.url), 'utf8'))).match(/faq-[a-z0-9-]+/g));
const states = [{}, one, both, { ...home, 대수: '8대' }, { 공간: '상업공간·오피스' }, { 기종: '벽걸이' }, { 증상: '기타' }];
for (const id of Object.keys(ctx.nodes)) for (const d of states) {
  if (id === 'install.offer' && !chatOffers(C, d).length) continue;
  const s = screen(id, d);
  for (const [label, to, q] of s.chips) {
    assert.ok(to && (/^(https:|tel:|\/(quote|cases)\/$)/.test(to) || ctx.nodes[to] || FAQ_IDS.has(to.replace('/faq/#', ''))), `${id} '${label}': 갈 곳이 없다 (${to})`);
    if (to === '/quote/') assert.ok(!q.kind || INTAKE_KINDS.includes(q.kind), `${id} '${label}': 모르는 구분 ${q.kind}`);
    assert.doesNotMatch(label, /문의|상담|카톡/, `${id}: 없앤 창구 이름 '${label}'`);
  }
  assert.ok(s.chips.length, `${id}: 막다른 화면`);
  // 쿠폰은 가격·상품·견적 화면에만(2026-12-23 대표) — A/S, 자주 묻는 질문, 첫 메뉴에는 없다. 글로 쿠폰을 물은 답(q.coupon·c.coupon)에는 받을 수 있는 쿠폰이 다 있다
  assert.equal(s.chips.filter((c) => c[2] === 'chatbot').length, { 'install.offer': 1, 'install.browse': 1, 'install.quote': 1, 'clean.price': 1, 'q.price': 1, 'q.coupon': 3, 'q.join': 2, 'c.coupon': 2 }[id] ?? 0, `${id}: 쿠폰 단추 수`);
  for (const line of s.say.split('\n')) assert.ok([...line].length <= 25, `챗봇 한 줄 25자 초과(2-발화기준 §5): ${line}`);
}
// 상품 번호·쇼핑몰 주소가 비면 그 버튼만 빠지고 /quote/ 로 이어진다(죽은 링크·막다른 화면 금지)
{
  const hole = load({ SHOP_INSTALL_COMBOS: { ...C, 삼성: holes.삼성 } });
  assert.equal(hole.nodes['install.units'].input.next(one), 'install.browse', '번호가 빈 구성 → 상품 목록');
  assert.deepEqual(screen('install.offer', { ...both, 대수: '4대' }, hole).chips.map((c) => c[0]), [SECRET_CTA, '상품 보러 가기'], '번호가 빈 브랜드만 빠진다');
  const closed = load({ SHOP_URL: '' });
  assert.equal(closed.nodes['install.units'].input.next(one), 'install.browse', '쇼핑몰 주소가 비면 추천 없음');
  for (const [id, d] of [['install.browse', one], ['clean.price', { 기종: '벽걸이' }]]) assert.equal(screen(id, d, closed).chips[0][1], '/quote/', `쇼핑몰 주소가 빔: ${id} → /quote/`);
  assert.deepEqual(screen('install.browse', { ...home, 대수: '모름' }, closed).chips, [['견적 접수하기', '/quote/', { kind: '', units: '', memo: `${home.공간} · 브랜드: 삼성` }]], '쇼핑몰 주소가 비면 고른 값을 넘기는 견적 접수');
  assert.deepEqual(screen('clean.price', {}, load({ SHOP_CLEAN_PATH: '' })).chips.map((c) => c.slice(0, 2)), [CLEAN.slice(0, 2), ['견적 접수하기', '/quote/'], ['다른 기종 보기', 'clean.start']], '세척 상품 경로가 빔 → 예약 자리에 /quote/');
  // 쿠폰 경로가 비면 단추와 말풍선이 같이 빠지고 나머지는 그대로다
  const cases = [['install.offer', one, 'SECRET_COUPON_PATH'], ['install.browse', { ...home, 대수: '모름' }, 'SECRET_COUPON_PATH'], ['clean.price', { 기종: '벽걸이' }, 'SECRET_COUPON_CLEAN_PATH'], ['install.quote', { ...home, 대수: '8대' }, 'SECRET_COUPON_PATH']];
  for (const [id, d, key] of cases) {
    const s = screen(id, d, load({ [key]: '' }));
    assert.deepEqual(s.chips, screen(id, d).chips.filter((c) => c[2] !== 'chatbot'), `${key} 가 빔: ${id} 의 쿠폰 단추만 빠진다`);
    assert.doesNotMatch(s.say, /쿠폰/, `${key} 가 빔: ${id} 의 쿠폰 말풍선도 빠진다`);
    assert.equal(filled(id, d, load({ [key]: '' })), s.chips[0][0], `${key} 가 빔: ${id} 의 첫 단추가 채운 칩이 된다`);
    if (id !== 'install.offer') assert.ok(!/쿠폰/.test(JSON.stringify(screen(id, d, closed))), `쇼핑몰 주소가 빔: ${id} 에 쿠폰이 없다`);
  }
}
// 글로 적은 질문 — 손님 말 300개로 시험한 것 가운데 갈래마다 하나씩(2026-12-25). [적은 말, 답할 화면(chat-link.ts readAsk), 단추에 꼭 있어야 하는 주소]
{
  const [buy, book, order, vent] = ['SHOP_INSTALL_PATH', 'SHOP_CLEAN_PATH', 'SHOP_MYPAGE_PATH', 'SHOP_VENT_PATH'].map((k) => shopHref(SITE_CONFIG[k]));
  const item = (idx) => shopHref(productPath(idx));
  for (const [raw, ids, to] of [
    ['삼성 4대', 'install.price', item(104)], ['방3 거실1', 'install.price', item(204)], ['34평', 'install.price', buy], ['엘쥐 휘샌 4데 견적좀 부탁드려욤', 'install.price', item(204)],
    ['거실 2대 방 2대', 'install.price', item(104)], ['안방이랑 아이방 두 군데만요', 'install.price', item(102)], ['방 3개면 몇 대 사야 해요?', 'install.price', buy],
    ['아니 방 두개라고요 거실은 안한다니까요', 'install.price', item(102)], ['거실하나만할건데얼마예요', 'install.price', '/quote/'], ['60평 좀 넘는데 방5 거실 주방 다 하면 얼마죠', 'install.price', '/quote/'],
    ['이사 가게 돼서요 4대 얼마예요', 'install.price', item(104)], ['조금만 깍아주시면 안돼나요 ㅠㅠ 6대 할건대', 'install.price q.coupon', item(106)], ['쿠폰 적욘하면 어마까지 내려가여', 'q.coupon', SECRET[1]],
    ['주문 방법', 'q.flow', buy], ['비회원으로 살 수 있어요?', 'q.join', buy], ['무이자 할부', 'q.pay', buy], ['설치비 포햠된 금액인가용??', 'q.vat', buy], ['전화 한통 주시면 안될까요', 'q.human', buy], ['하이마트 다 돌아봤는데 여기가 제일 싼거 맞아요?', 'q.compare', buy],
    ['이전설치', 'q.remove', buy], ['부산도요?', 'q.region', '/quote/'], ['결제하면 며칠 뒤에 오냐고요', 'q.when', buy], ['인테리어 같이 들어가요 목공 전에 오시나요', 'q.interior', buy],
    ['벽거리 에어콘 한대 정소비용이 얼만가여', 'clean.price', book], ['완저분해인가요 아님 겉에만 해주는건가욤', 'c.scope', book], ['곰팡이 냄새ㅠ', 'c.smell', book], ['천장형 2대 벽걸이 1대 청소', 'clean.price', book],
    ['실외기 청소', 'c.outdoor', book], ['미용실 4way 두 대 청소요', 'clean.price c.book', book], ['2대 청소하면 더 깎아주나요?', 'c.coupon', CLEAN[1]],
    ['59㎡ 총액', 'install.price', buy], ['토스 결제돼?', 'q.pay', buy], ['추가금', 'q.extra', buy], ['실외기 엥글 값은 별도애요?', 'q.outdoor', buy], ['배관길어지면미터당얼마예요', 'q.pipe', buy], ['전기 승압해야댄다는데 그것도 추가비용인가ㅛ', 'q.power', buy], ['하이마트는 실측 공짜로 와준다던데 여기도 그래요?', 'q.survey', buy],
    ['날짜 변경', 'q.change', order], ['주문한거 쥐소할려는데 버튼이 안보여용', 'q.change', order], ['당일 아침에 일이 생겼는데 에어컨 청소 미루면 돈 내야 해요?', 'q.change', order], ['설치날 비 온다는데 그래도 하시는 거죠?', 'q.weather', order], ['12시가 넘도록 아무도 안 오고 연락도 없네요', 'q.order', order],
    ['카페 25평인데 몇 대 달아야 돼요?', 'install.quote', '/quote/'], ['사무실 이전하는데 쓰던 천장형 떼서 옮겨 달 수 있나요', 'q.remove install.quote', '/quote/'], ['세금계산서', 'q.tax', '/quote/'], ['설치한 지 2주 됐는데 천장에서 물 떨어져요', 'as.leak', '/quote/'], ['에어컨에서 타는 냄새나요', 'q.burn', '/quote/'], ['리모콘 눌러도 안켜저요', 'q.error', '/quote/'], ['보증기간', 'q.as', '/quote/'],
    ['환기 시스템도 달아주세요?', 'q.vent', vent], ['전열교환기 청소', 'q.vent', vent], ['ㅁㄴㅇㄹ', '', 'install.space'],
    // 평·타입·Way 에 붙은 수는 대수가 아니다. 2~6대 상품에 없는 것(4Way·난방)은 접수로, 세척 날짜는 날짜 변경 페이지로
    ['거실 18평 안방 6평 얼마예요', 'install.price', item(102)], ['방3 거실1 84타입', 'install.price', item(104)], ['방 3개 중 2개만', 'install.price', item(102)],
    ['거실은 4way로 하고 방은 1way로 하고 싶어요', 'q.types install.price', '/quote/'], ['난방도 되나요', 'q.heat', '/quote/'], ['단배관으로 하면 얼마 더 내요', 'q.single', buy], ['세척 날짜 바꾸고 싶어요', 'q.change', shopHref('/date-change')],
  ]) {
    const d = ctx.askData({}, raw), s = screen('ask', d);
    assert.equal(d.물음, ids, `'${raw}' 의 답 화면`);
    assert.ok(s.chips.some((c) => c[1] === to), `'${raw}': ${to} 로 가는 단추가 없다`);
    assert.match(s.say, /\S/, `'${raw}': 빈 답`);
    assert.doesNotMatch(s.say, /undefined|전화 주|전화로|카톡/, `'${raw}' 의 답`);
  }
  // FAQ 와 같은 사실 — faq.json 의 글을 고치면 챗봇 답도 같이 고친다
  const pipe = /실외기실이 집 밖 공용부에 있어\s배관이 아주 길어지는 집만/;
  for (const [raw, fact] of [['추가금', pipe], ['배관길어지면미터당얼마예요', pipe], ['난방도 되나요', /모두 냉방 전용입니다/], ['세척 날짜 바꾸고 싶어요', /방문 3일 전까지\s횟수 제한 없이 무료/],
    ['세척 추가금 있나요', /천장 높이 4m 이상/], ['타는 냄새 나요', /^먼저 에어컨을 끄고/]]) assert.match(screen('ask', ctx.askData({}, raw)).say, fact, `'${raw}': FAQ 와 다르다`);
  // 이어서 묻는 말은 앞에 말한 대수로 답한다
  assert.ok(screen('ask', ctx.askData(ctx.askData({}, '삼성 4대 얼마예요'), 'LG는요?')).chips.some((c) => c[1] === item(204)), "'LG는요?' → 앞에 말한 4대");
  assert.match(screen('ask', ctx.askData({}, '벽걸이 3대 청소 얼마예요')).say, new RegExp(`3대면 ${won(3 * SITE_CONFIG.CLEAN_PRICES.find((c) => c.label === '벽걸이').price)}입니다\\.`), '세척 대수를 말하면 합계');
  const priceOf = (t) => SITE_CONFIG.CLEAN_PRICES.find((c) => c.label.includes(t)).price;
  assert.match(screen('ask', ctx.askData({}, '벽걸이 2대 스탠드 1대 청소 얼마예요')).say, new RegExp(`모두 ${won(2 * priceOf('벽걸이') + priceOf('스탠드'))}입니다\\.`), '기종이 섞이면 기종마다 더한 값');
}
// 배선 — 고른 값은 주소가 아니라 sessionStorage 로, 보던 상품이 있는 주소는 /quote/ 로, 나머지 옛 주소는 새 흐름을 연다
assert.match(chat, /linkChip\(opt\.label, '\/quote\/', !opt\.sub\);\s*a\.addEventListener\('click', \(\) => putQuote\(opt\.quote!\)\);/, '견적 접수 칩은 고른 값을 넘기고 /quote/ 로');
assert.match(chat, /if \(link\?\.product\) \{\s*putQuote\(\{ kind: PRODUCT_KIND, product: link\.product \}\);\s*location\.replace\('\/quote\/'\);\s*\} else if \(link\) \{\s*open\(TREE_START\[link\.tree\] \?\? 'home'\);/, '?chat= 주소');
const start = Object.fromEntries([.../const TREE_START[^{]*\{([^}]*)\}/.exec(chat)[1].matchAll(/(\w+): '([\w.]+)'/g)].map((m) => [m[1], m[2]]));
assert.deepEqual(Object.keys(start).sort(), ['as', 'clean', 'etc', 'install'], '옛 주소 ?chat= 값');
for (const [tree, id] of Object.entries(start)) assert.ok(ctx.nodes[id], `?chat=${tree} → 없는 화면 ${id}`);
assert.ok(!/KAKAO|pf\.kakao|recordIntake|chat_intake|SITE_CONFIG\.PHONE|window\.open/.test(chat), '챗봇에 카카오·접수 전송·회사 전화·새 창이 없다');

// 대수 — 실내기만 센다. 확정 대수(숫자만)는 수가 하나로 읽힐 때뿐, '이상'·어림·범위·모름·실외기 2대 이상은 추천하지 않는다(2026-12-10 챗봇 경로 점검)
const pu = ctx.parseUnits;
// 주 목록은 화면과 같은 값(아파트·삼성을 고른 손님)으로 읽는다 — 브랜드를 안 넘기면 'LG4'가 삼성 4실로 읽혀 화면(상담)과 달랐다
const inst = { ...home };
assert.equal(ctx.nodes['install.units'].text, '실내기(천장 에어컨) 몇 대인가요?');
for (const [raw, want] of [['4', '4'], ['4대', '4'], ['6대 이상', '6대 이상'], ['6대이상', '6대 이상'], ['7대 넘어요', '7대 이상'],
  ['실내기 4대 + 실외기 1대', '4'], ['실내기 6대 실외기 2대', '6대 · 실외기 2대'], ['실외기 2대', '실외기 2대'], ['실외기2대 실내기5대', '5대 · 실외기 2대'],
  ['잘 모름', '모름'], ['모르겠어요', '모름'], ['몰라요', '모름'], ['약 20대', '약 20'], ['10~20대', '10~20대'], ['없음', null], ['0', null]]) {
  assert.equal(pu(raw, inst), want, `대수 '${raw}'`);
}
// 수가 확실할 때만 추천, 애매하면 손님 말 그대로 상담으로 — 지어낸 값('2~2대')·틀린 상품 대신(2026-12-10 운영 점검. 답 512개 + 새 답 524개를 운영 챗봇과 대어 봄)
// ① 수 사이 잇는 말(~ - , / · x × * 또는·이나·에서·부터·내지·or)은 대수 아닌 수를 지우기 전에 본다 — '2~3층'·'3x2'는 상담
// ② 대수가 아닌 수를 지운다: 평형·평대·㎡·m2·m²·way·웨이·방향·타입·베이·bay·개월·군데·식구·가족 앞의 수, 평·층·년·동·호·월·일·시·달·명·주가 붙은 수(띄어 쓰면
//    그 글자로 낱말이 끝날 때만 — '4 동시'는 4), '3인 가족', 층 F('3F')와 뒤에 붙은 초반·말·식·차·전·뒤·후·짜리, 'B동', 영문 뒤 두 자리 이상이거나 영문이 다시 이어지는 수
//    (AR60F·Q9000 — 'LG4'·'x4'는 4). 바로 앞의 '총'도 같이. '4요'·'4입니다'·'4ea'는 운영 챗봇처럼 4. 넓이·층·동·호가 아닌 수만 적은 답('3월'·'4군데'·모델명)은 상담
// ③ 상담(손님 말 그대로): 씩·마다·층당·방당·층별·층수·each·세대당·한 층에·'각', 수 바로 옆의 이하·미만·이내·내로·까지·안쪽·안에·최소·최대·적어도·많아야·max(따옴표를 둘러도),
//    화살표('->'·'↑'), 수 앞의 ~, '(?)', 끝의 '+'(괄호가 이어지면 아님), 소수, 수를 못 읽은 방 이름(낱말 속 방 — 냉난방·방법·방식·방금 — 은 아님), '몇 대',
//    층 뒤의 은·는·도, 단위를 사이에 둔 곱하기, 기종 둘, 바꿔 다는 말 없는 쓰던 기간·이미 단 것, 고른 브랜드와 다른 브랜드. 실외기 2대 이상·실외기만·포함·까지·
//    실내 실외 합쳐·실외기 뒤의 총도 상담. 방 수만 적은 답은 방별 대수로 더한다('거실1 방3' → 4 — 묻는 말이 실내기 몇 대인가요). 'N대'가 없는데 집 설명이 같이 있으면
//    상담('25평 방2 거실1'). 방별 수에 '대'가 붙은 것과 안 붙은 것이 섞이면(안 붙은 쪽은 집 설명 — '방 셋 있는데 거실에 2대') 상담
// ④ 수가 둘 이상: 방별 수는 같은 방 이름 두 번·빼고·포함이 있으면 더하지 않는다. 방별 수 바로 뒤의 '만'·'인데'도 상담('방 3개인데 다 해주세요').
//    '총 N'은 나머지 둘 이상의 합이 N일 때만. 'N대' 하나 + 방별 수는 방 둘 이상의 합이 같거나('거실1 방3 4대') '+'로 바로 이어질 때('3대 + 거실 1대' → 4)만.
//    방별 수와 같이 쓴 '포함', 대수 뒤의 '방 이름 빼고'('다섯 대 아 거실 빼고요')도 상담. 수 없는 방 이름은 'N대' 하나가 맨 뒤에서 묶을 때만('거실이랑 안방 2대' → 2)
//    방별 수를 읽고 남은 띄어쓰기만 둔 두 수('3 4대'), 그 밖('위층 2 아래층 2'·'2+2대')은 상담
// ⑤ 남는 말 검사: 읽은 것을 다 지우고 남은 글자가 허용 낱말(하겠다는 말·제품·집·때·인사·조사)로만 이어질 때만 추천. 모르는 낱말이 섞이면 상담('4인 가족이에요')
// ⑥ 띄어 쓰거나 붙여 쓴 우리말 대수('네 대요'·'다섯대')와 방 이름 뒤 하나·둘·셋·넷('방 셋'), 답 전체가 우리말 수 하나('셋이요')는 숫자로 읽는다(음성 입력).
//    대·개 뒤가 다른 낱말이면('네 대면 상담요'·'네 대구요' — 네는 '예') 읽지 않는다. 붙여 쓴 '세대'·어림 수('한두 대'·'네 다섯 대')는 상담 — 다시 묻지 않는다
// ⑦ (2026-12-11 네 번째 점검) 수가 맞는지·충분한지·해야 하는지 묻는 말('25평이면 2대인가요?'·'4대면 될까요'), 옮겨 달기, 이미 있는 실외기, 다른 호·동과 같이,
//    수가 붙은 가게, 방 수 + 그 안의 방 이름, 이름 수와 다른 대수, 대수 뒤의 '방 이름 별도·따로'는 상담. 두 브랜드에 수가 따로 붙으면 상담(고른 브랜드로 바꾸는 말은 그 수).
//    교체 설치를 고른 손님의 쓰던·노후된 말과 앞 글자에 붙은 ~('네~ 4대요')는 그 수. 주 목록은 화면과 같은 값(아파트·삼성)으로 부른다
// 어림(대략·대충·아마·얼추·남짓·거의·'한 3대'·'10여 대' — 대수 바로 옆일 때만)·'이상'은 카드에 '약 N대'·'N대 이상'. 입력칸은 200자 — 20자에서 잘려 '서재 1대'가 빠지던 것
const uv = (raw) => ctx.unitValue(pu(raw, inst));   // 입력 → 분기와 /quote/ 에 넘기는 값
// 어림말은 확정으로 팔지 않는다 — 카드에 '약 N대', 추천 없이 상담
const approx = [['대략 4대', '약 4대'], ['대충 3대', '약 3대'], ['아마 4대', '약 4대'], ['얼추 4대', '약 4대'], ['4대 남짓', '약 4대'], ['4대 언저리', '약 4대'],
  ['한 3대', '약 3대'], ['거의 4대', '약 4대'], ['10여 대', '약 10대'], ['4대 설치 정도 생각 중', '약 4대'], ['한 4대 정도', '약 4대'],
  // 대수 바로 뒤 맨 끝의 대략·대충·얼추·아마·거의도 어림('4대 아마 다음 주에 설치'는 때를 꾸미므로 4 — 추천 목록)
  ['4대 대략', '약 4대'], ['4대 대충요.', '약 4대'], ['4대요, 아마도', '약 4대'], ['4대 대략적으로', '약 4대'],
  // 방 목록 안 어디든(맨 앞·항목 뒤) 어림말이 있으면 합도 어림, 띄어 쓴 어림말('정 도'), 대수와 떨어진 대략·대충(값 말 옆이 아니면)
  ['거실 1대, 방은 2대 정도요', '약 3대'], ['거실 1대 방 3대 정도', '약 4대'], ['방 2대 정도 거실 1대', '약 3대'], ['안방 1대 작은방 2대쯤', '약 3대'],
  ['거실 한 대 방 두 대 정도', '약 3대'], ['대략 거실 1대 방 2대', '약 3대'], ['거실 2대 방 2대 정도 해서 4대', '약 4대'], ['거실 1대 방 2대 정도', '약 3대'],
  ['거실1 방3 대충', '약 4대'], ['네 대 정 도', '약 4대'], ['세 대 정 도요', '약 3대'], ['4 대 정 도', '약 4대'], ['4대 쯤 요', '약 4대'], ['4대 가 량', '약 4대'],
  ['대략 실내기 4대', '약 4대'], ['4대요 대충', '약 4대'], ['대충 실내기 4대 설치', '약 4대'],
  // 아마는 뒤에 때 말이 없으면 어디 있어도 어림('4대 아마 다음 주에 설치'는 4 — 추천 목록)
  ['아마 실내기 4대', '약 4대'], ['실내기 아마 4대', '약 4대'], ['아마 거실1 방3', '약 4대'],
  // 2026-12-11 여섯 번째 점검 — 정도·쯤은 대수와 떨어져 있어도 어림('4대 생각 정도'). 값·때·넓이 바로 뒤('4대 얼마 정도 해요?'·'33평 정도 4대')는 그 말을 꾸민다(추천 목록)
  ['4대 생각 정도', '약 4대'], ['에어컨 4대요 정도', '약 4대'], ['4대, 정도', '약 4대'], ['4대 해주세요 정도', '약 4대'], ['4대요 정도', '약 4대']];
const offered = [
  '4', '4대', '4요', '4 요', '4입니다', '4예요', '4ea', '4EA', '4세트', '4 생각중', '음..4대', '4때', '실내기 4대 실외기 1대', '실내4 실외1', '4대+실외기1', '실외기 하나 실내기 4대',
  // 흔한 말투 — 하겠다는 말·제품·집·때·인사·조사만 섞인 답은 추천을 지킨다(남는 말 검사)
  '4대 설치하려구요', '4대 설치해 주세요', '4대 필요합니다', '4대 하려고요', '4대 설치할게요', '4set', '4조', '모델로 4대', '비스포크 4대', '4대 달 거예요',
  '4대 문의드려요', '신규로 4대', '여기 4대요', '4대 생각 중이에요', '4대 설치 가능할까요', '4대 얼마예요?', '안녕하세요 4대 견적 부탁드립니다', '4대 ㅎㅎ', '4대요 😊', '4개여',
  '33평형대 4대', '30평대 초반 4대', '전용면적 84㎡에 4대', '84타입 4대', 'B동 4대', '15년 쓴 거 4대 교체', '2016년식 4대', '12월 말 입주 예정 4대', '실외기 빼고 4대', '4(사)대',
  '33평 4대', '33평형 4대', '30평대 4대', '33 평 4 대', '2층 4대', '2층 주택 4대', '1way 4대', 'AR60F 4대', 'AR60F4대', '5동 4대', '7호 4대',
  '거실 1대 방 3대', '거실 1대 안방 1대 작은방 1대 서재 1대', '거실 1대 + 안방 1대 + 작은방 2대', '거실1 방3 설치', '거실1 방3에 달아 주세요', '방은 3개 거실 1개 4대',
  '총 4대', '거실1 방3 총 4대', '4대 (거실1 방3)', '4대 (거실1+방3)', '거실1 방3 4대', '3대 + 거실 1대', '거실 1대 + 3대', '4대 (거실 포함)',
  // 띄어 쓴 우리말 대수와 방 이름 뒤 하나·둘·셋·넷(음성 입력), 사람·베이·기간·군데·층(F)은 대수가 아니다
  '네 대요', '네 대 설치할게요', '18평인데 네 대요', '다음 달 15일 입주, 네 대요', '거실 하나 방 셋 총 4대', '방 셋 거실 하나 4대', '3인 가족인데 네 대 해 주세요',
  '4인 가족 4대', '34평 4베이 4대', '3군데에 4대', '3F 4대', '3개월 뒤 입주 4대', '1주일 안에 4대',
  // 운영 챗봇이 바로 추천하던 답 — 낱말 속 '방'(냉난방·방식·방법·방금·방송·방지), 수 바로 옆이 아닌 제한말, 영문 뒤 한 자리 수, 띄어 쓴 한 글자 단위, '+' 뒤 괄호
  '냉난방기 4대', '시스템 냉난방기 4대', '냉방 전용 4대', '난방도 되는 걸로 4대', '멀티 방식 4대', '설치 방법 문의 4대', '방금 견적 받았는데 4대',
  '최대한 빨리 4대 설치 원해요', '4대 최소한의 비용으로', '한 달 이내 설치 4대', 'x4', '에어컨 x4',
  '4 동시 설치', '4 동일 모델로', '4 평일 오전 설치 희망', '4대 + (실외기 1대)', '총 4대 실외기 1대', '3월에 4대', '12월 4대', '1층 2층 합쳐서 4대',
  // 흔한 말투 2 — 값 물음·하겠다는 말·때·수가 붙지 않은 집·식구 말·끝말·배관. 수 바로 옆이 아닌 어림말은 다른 말을 꾸민다(입주 전후·얼마 정도·33평 정도)
  '4대 넣어주세요', '4대 설치비', '4대 설치 비용 궁금해요', '4대요 얼마인가요', '4대 기준', '4대 견적 얼마 나와요', '4대 가격 알려주세요', '4대 할인 가능해요?', '4대면 돼요', '4대면 될 것 같아요', '4대면 얼마예요', '4대이면 얼마예요', '4대라면 얼마예요', '4대면 견적 부탁드려요', '할부 되나요 4대요',
  '이사 전에 4대 해주세요', '신혼집 4대요', '부모님 댁 4대', '타운하우스 4대', '단층 주택 4대', '4대임', '4대 기존 배관 그대로', '선행 배관 있어서 4대', '전 4대요', '4대 견적 좀 주세요',
  '입주 전후 4대', '이사 전후로 4대 설치', '4대 얼마 정도 해요?', '4대 대략 얼마예요?', '4대 설치비 정도', '33평 정도 4대', '4대 여름 전에',
  // 낱말 속 방·지명('방배동'·'지방'), '동시'의 동, 건물 높이('3층 건물'·'지하1층 지상2층')는 대수도 방도 층 고름도 아니다
  '방배동 4대', '방화동 4대', '방이동 아파트 4대', '방학동 4대', '지방이라 4대', '4동시 설치', '3층 건물 1층만 4대', '20층 아파트 15층에 4대', '3층 오피스텔 2층 4대', '지하1층 지상2층 4대', '1way×4',
  // 흔한 말투 3 — 값 물음·요청·딱 그 수·진행 중·상품·급함·어디서 보고 왔는지(2026-12-10 두 번째 점검). '견적 받았는데'는 운영처럼 4
  '4대 가격 인가요', '4대 견적서 받을 수 있나요', '4대 어떻게 되나요', '4대 설치 신청합니다', '4대 접수할게요', '4대로 바꿀게요', '4대 사려고요',
  '4대 부탁드릴께요', '4대 넣을게요', '4대 했으면 좋겠어요', '딱 4대요', '최종 4대', '4대로 정했어요', '4대 확실해요', '4대 꼭 해주세요', '4대 잘 부탁드려요',
  '4대 검토 중', '리모델링 중이라 4대', '이사 전 4대', '4실 상품', '4대 패키지', '4대 세트', '삼성전자 4대', '4대 급해요', '오늘 4대 가능한가요', '4대짜리', '4실짜리',
  '방송 보고 연락드려요 4대', '블로그 보고 연락드려요 4대', '인스타 보고 4대 문의', '4대 아마 다음 주에 설치', '4대 다음 주 정도', '4️⃣대요', '반갑습니다 4대요', '4대 수고하십니다',
  '사장님 4대요', '4대 견적 내주세요', '4대 금요일', '4대 싸게 해주세요', '4대 공동구매', '4대 설치하는 데 얼마나 걸려요', '4대 실외기 별도', '4대 좋아요', '응 4대',
  '오래된 거 4대 교체해 주세요', '4대 사용 중인데 바꾸려고요', '쓰던 배관 그대로 4대', '기존 에어컨 철거하고 새로 4대 설치하려고 해요', '기존 4대 철거 후 신규 설치', '기존 배관 이용 4대', '기존 배관 사용 4대', '기존 실외기실 이용 4대', '기존 4대 사용 중인데 새로',
  '4대 실외기는 별도', '실외기실 있어요 4대', '4대 할껀데요', '4대 하구요', '4대 깎아주세요', '4대 추가금 있나요', '4대 배관 포함 얼마예요',
  '4대 일정 잡아주세요', '4대 견적 비교 중이에요', '4대 적당할 것 같아요', '4대 좋을 것 같아요', '네이버 카페 보고 4대', '원웨이 4대 원웨이로', '4대 최대한 빨리', '네 대임',
  // 방 수만 적은 답은 방별 대수로 더한다(묻는 말이 '실내기 몇 대인가요?'). 방 이름만 늘어놓고 끝에 'N대' 하나면 그 수
  '거실1 방3', '거실 1 방 3', '거실1 안방1 작은방2', '방 셋 거실 하나', '거실 하나 방 셋', '거실 하나 방 3개',
  '거실1 방3 총 4', '방 4개 모두', '방 4개 다', '방 4개 전부요', '드레스룸 빼고 방 4개', '방 4개 (드레스룸 제외)', '거실 안방 작은방 서재 4대',
  // 붙여 쓴 우리말 대수·답 전체가 우리말 수 하나·숫자 키캡
  '네대', '네대요', '넷이요', '넷', '네 개요',
  // 2026-12-11 세 번째 점검 — 운영 챗봇이 바로 추천하던 말투: 값 물음 끝말·때·까닭·고르는 기준·방 범위·더 안 늘림·층을 묶은 합·같은 수를 괄호로 한 번 더·
  // 이미 있는 다른 에어컨·앞일의 '전에'·수를 조건으로 건 할인 물음·'이사 전후로'(때)·값 말 옆의 대략
  '4대 얼마나 하나요', '4대 가격이 어떻게 되나요', '4대 견적 어떻게 돼요', '4대 할인 받을 수 있나요', '4대 설치 시 가격', '이사할 때 4대 설치하려고요', '방학 때 4대',
  '4대 필요할 것 같습니다', '4대 설치할 수 있나요', '4대 알아보는 중이에요', '방학 김에 4대', '더위를 많이 타서 4대요', '가성비로 4대', '좋은 걸로 4대요', '싼 걸로 4대요',
  '최저가 4대', '보급형 4대 얼마예요', '일반형 4대', '무풍으로 4대', '방 전부 4대', '방마다 다 4대', '애들 방까지 해야 해서 4대', '더 늘릴 계획 없이 4대만요', '할인 되나요? 4대요',
  '위층 아래층 다 해서 4대', '위아래 합쳐서 4대', '4대(네 대)', '네 대 (4)', '사(4)대', '이사 가기 전 4대', '여름 오기 전에 4대', '방학 전에 4대', '연말 전까지 4대', '결혼 전에 4대요', '배관은 그대로 살려서 4대',
  '4대면 할인 되나요', '4대라면 할인 있나요', '4대 하면 할인 되나요', '4대 설치하면 할인 되나요', '4대 이사 전후로 설치하려고요', '4대 대략 얼마예요', '대략적인 견적 4대',
  // 2026-12-11 네 번째 점검 — 운영·배포본이 추천하던 말투를 되살린다: 인사 끝의 ~(앞 글자에 붙은 ~는 최대가 아니다), 정한 일·지난 이사, 바꿔 다는 고장,
  // 설치돼 있는 배관, 오래된 건물, 실외기 뒤의 실내기 총수, 되는지·때·값·결제를 묻는 말('면 되나요'라도 수 바로 뒤가 아니면 — '4대 카드로 하면 되나요')
  '네~ 4대요', '안녕하세요~ 4대 설치하려구요', '감사합니다~ 4대', '네~4대요', '이사했는데 4대 설치하려고요', '이사했어요 4대', '4대 하기로 했어요', '4대 하기로 결정했어요',
  '고장난 4대 교체해주세요', '고장나서 4대 교체', '고장 난 4대 새로', '선행 배관 설치되어 있어요 4대', '오래된 아파트라 4대', '노후된 아파트 4대', '오래된 집이라 4대',
  '실외기 1대 실내기 총 4대', '이사 가게 돼서 4대', '아마 다음 주에 4대', '4대 가격인가요',
  '4대 설치 되나요', '4대 해도 되나요', '4대 언제 되나요', '4대 할부 되나요', '4대 얼마일까요', '4대 설치 가능한가요', '4대 카드로 하면 되나요',
  '4대하면 괜찮아요', '4대면 적당해요', '4대 하면 맞아요', '4대면 적당할 것 같아요', '실외기 위치 4대', '거실 별도 4대', '거실은 따로 할게요 4대',
  // 2026-12-11 다섯 번째 점검 — 운영이 추천하던 말투를 되살린다: 띄어 쓴 인사 끝의 ~('네 ~ 4대요' — 수에 붙은 ~·글자 아닌 것 뒤의 ~만 최대), 우리말 기간('한 달 뒤'·'석 달 안에'),
  // 물음표 없는 ok('4대 ok' — 물음표가 붙으면 묻는 말), 실외기 자리('4대 실외기는 베란다' — 이미 있는 실외기 '실외기는 베란다에 있어요'는 상담), 방·침실 뒤의 '마다 다'
  '네 ~ 4대요', '안녕하세요 ~ 4대요', '음 ~ 4대', '감사합니다 ～ 4대', '한 달 뒤 4대', '두 달 후 4대', '석 달 뒤에 4대', '두 달 안에 4대', '석 달 이내 4대', '일주일 뒤 4대', '한 주 후에 4대', '4대 한 달 안에', '4대 일주일 이내 설치 가능?',
  '4대 ok', '4대 OK', '4대 오케이', '4대 실외기는 베란다', '4대 실외기 베란다', '침실마다 다 4대', '방 마다 다 4대',
  // 방 수만 적은 답의 남는 말은 방 목록 전용 낱말(조사·하겠다는 말·인사·제품)로 본다 — 이 말들은 그 안이다
  '네 거실1 방3', '안녕하세요 방3 거실1', '방3 거실1 해주세요', '방3 거실1 설치 부탁드려요', '방 3개 거실 1개 견적', '거실1 방3에 달아 주세요', '방3 거실1 전부요', '애들방 3 거실 1', '아이 방 3 거실 1',
  '새집 와서 4대', '4대 할까 생각 중이에요',
  // 2026-12-11 여섯 번째 점검 — 지금 운영이 추천하던 답을 되살린다: 방 목록 + 설치·달다(남는 말을 다른 답처럼 본다), 방 수와 따로 적은 대수('방 4개 있는 집이라 4대요' —
  // '방 N개 있'은 집 설명), 건물 높이 뒤의 은·는, 우리말 수 + '가 필요'·'가 있어야', '가게 되어'. 아래는 넓힌 규칙이 건드리지 않는 말(지킴이)
  '방 3개 거실 1개 설치하고 싶어요', '방 3개 거실 1개 설치 예정이에요', '방 3개 거실 1개 설치 문의합니다', '방3 거실1 달고 싶어요', '방3 거실1 천장형으로 설치',
  '거실1 방3 다음 주 설치', '방3 거실1 설치 얼마예요', '방 4개 있는 집이라 4대요', '방 3개 있고 거실 1개 총 4대', '2층 집은 4대', '단독 2층 집은 4대', '3층 건물은 4대',
  '네 대가 필요해요', '네 대가 있어야 돼요', '이사 가게 되어 4대', '이사 가게 되어서 4대 설치',
  '4대 얼마 정도 해요?', '33평 정도 4대', '4대 다음 주 정도', '4대 설치비 정도', '4대 언제쯤 가능해요', '4대 비싼 걸로', '선행 배관 있어서 4대', '부모님 댁 4대', '부모님 4대',
  '거실이랑 부모님 방 4대', '4대 설치 가능할까요?',
];
const asTyped = [
  '3,4대', '3, 4대', '3/4대', '3또는4대', '3 또는 4대', '3이나 4대', '4나 5대', '3에서 4대', '3부터 5대', '3 내지 4대', '3 아니면 4대', '3 혹은 4대', '3 or 4대', '4 아님 5대',
  '3—4대', '3−4대', '3ㅡ4대', '3-5대', '3~5대', '33평 3~5대', '3 4대', '2 3대',
  '총 5대 중 3대 교체', '총 6대 중 2대만 설치', '3대만 (총 5대)', '총 2개 층 6대', '거실1 방3 총 5대', '방3 거실1 총 3대',
  '위층 2 아래층 2', '앞 2 뒤 2', '2+2대', '2대 + 1', '1+3대', '4+1', '2층에 2대씩', '층당 2대 3층', '2층 집 층마다 2대', '4대씩 2층', '방마다 1대씩 4대', '방3개 각 1대', '각방 1대씩 3대',
  '거실 1 방 2~3', '시스템 3대 벽걸이 1', '방 3개 화장실 2개', '최소 4대', '적어도 4대', '4대 이하', '4대 미만', '최대 4대', '4대 이내', '4+', '4대+',
  '3대 거실1대', '3대 거실 하나', '3대 (거실1+방1)', '4대 + 거실1 방3', '거실이랑 방3', '방3개+거실', '4.5', '4.5대', '3.4대',
  // 방별 합은 답 전체가 방 목록일 때만 — 같은 방 이름 두 번(번호·고쳐 말함), 좁히기·빼기 말이 섞이면 합이 손님 뜻과 다르다
  '침실1 침실2 침실3', '작은방1 작은방2', '방1 방2 방3', '방이 3개인데 거실 1대만', '방이 4개인데 방 2개만', '거실1 방3 아니 방2', '거실 1대 방 2대 아니 3대',
  '방 3개 거실 1개, 거실은 빼고', '방 3개, 그중 안방 1대만',
  // 지운 수 앞의 '총'('총 1층 2대 2층 2대'), '총 N' 옆 수 하나, 대수 아닌 수를 지우기 전의 연결어('2~3층'·'3x2'), 실외기만·실외기 포함, 층·세대별, 위 끝('까지'·'많아야')
  '총 1층 2대 2층 2대', '총 2대 + 2대', '총 2대 2대', '2~3층', '3x2', '실외기만 2대', '실외기 포함 4대', '실외기까지 4대', '총 4대 (실외기 1대 포함)',
  '층별 2대', '한 층에 2대', '세대당 2대', '4대까지', '많아야 4대', '4대 안쪽',
  // 남는 말 검사 — 처음 보는 답에서 운영 챗봇이 틀린 상품을 내던 말(가족 수·기간·평면·위 끝·빼기·방 목록을 좁히는 말·아직 안 정함·실외기까지·단가)과 모르는 낱말
  '4인 가족이에요', '3주 안에 설치돼야 해요', '34평 4베이', '많아야 3대', '4대까지만요', '3대+알파', '5대요 아 하나 빼주세요', '4대에서 하나 뺄게요',
  '방 3개 거실 1개인데 몇 대 필요해요?', '방 3개짜리 빌라예요', '방 3개인데 다 해주세요', '방 2개만', '일단 3대요, 바뀔 수도 있어요', '교체 2대, 추가는 아직 고민중',
  '실외기까지 5대요', '실외기까지 합쳐서 5대', '1대당 얼마예요?', '2대 추가', '4대는 적어도 필요해요', '적어도 이번달 안에 4대', '3대 내로', '4달 안에',
  '4대 결로 방지 되는 걸로', '3월', '2019년', 'AR60F',
  // 방 수만 적은 답에 집 설명(평·아파트·빌라·주택·구조·집)이 있으면 상담. 방별 수에 '대'가 붙은 것과 안 붙은 것이 섞이면(안 붙은 쪽은 집 설명) 상담.
  // 방 하나와 같은 수의 'N대'는 내역인지 더하는지 모른다. 방 이름 뒤에 'N대'가 오고 그 뒤에 또 방 이름이 오면 상담
  '빌라 20평 방2 거실1이에요', '25평 방2 거실1', '전원주택이고 방 4개예요', '방 3개 거실 1개 아파트 설치 예정', '방3 거실1 설치된 집', '1층 거실 2층 방 둘', '방3 4대',
  '방 셋 있는데 거실에 2대 놓을 거예요', '방 4개 아파트 거실 2대', '거실 2대, 2층에 2대요', '1층 거실에 2대, 2층에 2대 총 얼마예요', '거실은 2대 안방도', '거실 1대 방 3개',
  '방 3개 + 거실 포함', '방 3개랑 거실도 포함', '다섯 대 아 거실 빼고요', '4대 (거실 제외)',
  // 이미 단 것·쓰던 것·떼는 것(바꿔 다는 말이 없으면) — 새로 다는 대수가 아니다
  '4대 철거', '고장난 4대', '기존 4대 이용', '기존 에어컨 4대 사용할게요', '있던 거 4대 이용해서', '4대 기존 거 쓰고', '기존 실외기 이용 실내기 4대', '벽걸이 4대 있어요', '4대 벽걸이 있어요', '스탠드 4대 있어요', '벽걸이는 4대 그대로 두고', '벽걸이 4대 빼고', '벽걸이 네 대 있어요', '작년에 4대 설치했어요', '2016년식 2대 철거만 해주세요', '34평 2대 철거만', '2023년 4대 설치했는데 고장', '3년 전에 2대 설치했는데 고장',
  '10년 된 4대 있어요', '2년째 4대 사용 중', '10년 정도 된 4대', '방 3개 거실 1개 설치되어 있어요', '4대 설치돼 있어요', '오래된 4대 있어요', '4대 사용 중이에요',
  '쓰던 4대', '노후된 4대', '4대 철거만', '철거 4대', '4대 실외기', '4대 점검', '예산 5', '시세 4', '4대 교체 말고 철거만요', '4대 쓰고 있어요',
  // 실제 매장(카페)·묻는 꼴('적당할까요')·끝의 제한말('4대 최대한')·'추가'와 비용이 섞인 답('2대 추가, 비용은?' — 2대를 더 단다는 말일 수 있다)
  '카페 4대', '4대 카페', '4대 적당할까요?', '4대 최대한', '4대 적어도', '2대 추가 비용은?',
  // 되묻는 답·우리말 어림 수·대·개 뒤가 다른 낱말인 우리말 수(네 = 예)·키캡 뒤 화살표 같은 표시
  '34평이면 몇 대 필요해요?', '30평대면 보통 몇 대 하나요', '한두 대', '세네 대', '네 다섯 대', '네다섯 대', '대여섯 대', '너댓 대', '예닐곱 대', '두어 대',
  '네 대면 상담요', '네 대구요', '네 대방동이요', '네 대로 해주세요', '네 대만', '세대', '4대↑', '~4대', '4대(?)', '4대 안에', '최대한 4대', '101동 1503호',
  // 층 뒤의 은·는·도, 단위를 사이에 둔 곱하기, 기종 둘, 실외기 뒤의 총·다 해서
  '1층은 2대', '2층은 3대', '2층도 2대요', '1층에는 2대', '1층 2대 2층 동일', '1층 2대 2층 같아요', '1층 2층 모두 2대', '101동 102동 2대',
  '2대×2층', '2층 * 2대', '방 2개 x 2층', '1층 2층 x 2대', '2대 x 2', '2대 곱하기 2', '1way 3대 4way', '9평형 3대랑 18평형', '4way 2대 원웨이', '6평형 3대 13평형',
  '실외기 한 대 총 다섯 대', '실외기 1대 다 해서 네 대',
  // 대수 아닌 수만 남는 답(사람·베이·기간·군데)·붙여 쓴 우리말 수('세대'는 가구일 수도)·제한말·층마다·실내 실외 합침·화살표
  '5인 가족 30평', '4군데', '3bay', '3주 뒤 설치', '세대요', '두세 대', '서너 대', 'max 3대', 'MAX 4', '"최대" 5대', '실내 실외 합쳐 4대', '4대 -> 하나 빼고',
  '2대 each floor', '2대 x 층수',
  // 같은 층·동·호를 둘 이상 말하고 총·합쳐·전체가 없으면 층마다인지 합인지 모른다. 층·동·호 옆 곱하기·더하기, 평형·way 옆 더하기
  '1층 2대 2층도', '1층에 2대 2층에도', '1층 2대랑 2층', '1층 2층 2대', '1층과 2층 4대', '201호 2대 202호도', '101동 2대 102동도', '101동 아파트 102동 4대',
  '2층 x 2대', '3층 × 2대', '2층*2대', '2층 x2', '2동 x 2대', '2대 x 2층', '2개 x 2층', '2층 * 2', '3대 + 2층', '9평형 3대 + 18평형', '4way 2대 + 1way',
  // 실외기를 실내기와 합친 수, '이전'(옮겨 달기)·'예전', 확인을 바라는 끝말
  '실외기 1대 합쳐서 5대', '실외기 1대 넣어서 5대', '1층 실외기1 2층 실외기1 실내기4', '이전에 4대', '예전에 4대', '4대 이전에 얼마예요',
  '4대일까요',
  // 2026-12-11 세 번째 점검 — 운영 챗봇도 상담하던 답에 틀린 상품을 내지 않는다: 집이 둘(총이 있어도)·때가 둘(전과 후, 대수 뒤의 '…후에도')·
  // 혼자 쓴 그대로·재사용·살려서(쓰던 에어컨)·지난 일의 '전에'·실외기와 합친 수('넣으면')·실외기 두 번·동·호 둘(총이 있어도)·대수 뒤의 '2층 집도'·99보다 큰 수
  '저희 집 3대랑 부모님 댁 1대 총 4대 견적 부탁드려요', '친정 2대 시댁 2대 총 4대', '신혼집 3대 부모님 댁 2층도', '신혼집 25평 2대 부모님 댁 33평도', '우리 집 2대 가게 2대 총 4대',
  '이사 전에 2대 1년 뒤에', '입주 전 2대 3개월 후에도', '이사 전에 2대 1년 뒤에 2대 총 4대', '2대 내년에도', '두 대 나중에도',
  '10년 된 실내기 4대 그대로 쓰고 싶어요', '7년 된 에어컨 3대 재사용하려구요', '3년 된 실내기 4대 살려서', '실내기 4대 그대로 쓰고 싶어요', '에어컨 3대 재사용하려구요',
  '실내기 4대 살려서 쓸게요', '4대 활용', '얼마 전에 4대 설치했어요', '한 달 전에 4대 설치', '며칠 전에 4대',
  '실외기 1대 넣으면 5대', '실외기 1대 넣고 5대', '실외기 1대 아니 실외기 2대', '4대 실외기 1대 2층 실외기 1대',
  '1층 2대 2층도 전체 견적 부탁드려요', '101동 2대 102동도 전체', '201호 2대 202호 2대 총 4대', '101동 2대 102동 2대 합쳐서 4대', '1층 2대 2층 집도', '지하 1층 2대 지상 1층도', '1F 2대 2F도',
  '01012345678', '1234567890123456789012345', '150대',
  // 지킴이 — '총'을 대수 아닌 수와 같이 지우지 않으면 '총 2대'로 읽혀 2실이 나온다(손님은 층마다 2·1·1 = 4대). '세대별'을 빼면 실외기만 읽어 '실외기 2대'가 된다
  '총 3층 2대 1대 1대', '총 3층 1층 2대 2층 1대 3층 1대', '세대별 실외기 2대',
  // 2026-12-11 네 번째 점검 — 틀린 상품을 내지 않는다. 방 수(방·침실)와 그 안의 방 이름(내역·빼기), 이름 수와 다른 대수
  '방 3개 (안방 1, 작은방 2)', '방 3개 안방 하나 작은방 둘', '거실1 방2(안방1 작은방1)', '방3 안방1 작은방2', '안방 1 작은방 2 (방 3개)', '방 3개 서재 1개', '방 3개 (드레스룸 1개)',
  '방 4개 안방 빼고', '거실 큰방 작은방 2대', '거실 안방 작은방 4대', '안방 1 방 2', '방 2 안방 1', '방 3개 (안방 1, 작은방 2) 6대',
  // 수가 맞는지·충분한지·해야 하는지 묻는 말(혼자 쓴 인가요·인지·지요·죠·들어가·추천은 허용 낱말이 아니다. ok·오케이는 물음표가 붙으면 묻는 말).
  // '4대 들어가요'는 물음표가 없어도 상담 — 말로는 '-요'가 묻는 말일 수 있고('4대 들어가요?' = 그 넓이에 4대가 맞나), 정한 말로 읽을 근거가 없다
  '25평이면 2대인가요?', '33평 4대 들어가요?', '34평 4대 추천해요?', '34평 4대 ok?', '4대인가요', '4대 들어가요', '4대 ok?', '4대죠', '33평 4대면 될까요', '4대면 되나요',
  '4대로 하면 될까요', '4대 맞나요', '4대 할까요', '4대 해야 할까요', '4대 필요한가요', '4대 괜찮아요?', '4대 적당한가요', '4대 어때요', '4대 되죠?', '4대 설치할까요',
  // 옮겨 달기, 대수 뒤의 '방 이름 별도·따로', 다른 호·동과 같이, 집이 둘, 가게(수가 붙은 곳), 집 설명(댁·타운하우스·명)이 있는 방 목록
  '15년 된 4대 위치 바꿀게요', '4대 자리 옮겨 주세요', '4대 위치 변경', '실내기 4대 + 거실 18평형 별도', '4대 거실 별도', '4대 거실은 따로',
  '201호랑 같이 4대 할게요', '201호하고 같이 4대', '101동이랑 4대', '201호도 4대', '33평 집이랑 시댁 같이 4대', '가게 15평이랑 집 같이 4대', '가게 20평 4대', '가게 20평 4대 급해요',
  '가게 4대', '부모님 댁 방3 거실1', '타운하우스 방3 거실1', '친정 거실1 시댁 방2', '시댁 방 3개', '4명 방3 거실1',
  // 설치 말고 다른 일(입주청소·사전점검), 이미 있는 실외기, 동·호·층이 둘인 값 물음.
  // 실외기만 읽었는데 실내기 수를 못 읽은 말이 남으면 카드에 실외기만 적지 않는다('네 대랑'의 네는 '예'일 수 있다 — 바로 앞이 실내기·에어컨이면 4: 아래 우리말 표)
  '에어컨 4대 입주청소 같이 해주세요', '에어컨 4대 사전점검', '실외기는 있어요 실내기 4대', '실외기 1대 있어요 실내기 4대', '실외기는 베란다에 있어요 4대', '4대 실외기는 베란다에 있어요',
  '실내기 여러 대랑 실외기 한 대', '네 대랑 실외기 한 대', '실내기 몇몇 대 실외기 1대', '201호 202호 4대 총 얼마예요', '1층 2층 4대 총 얼마예요',
  // 지킴이 — 곱하기 규칙(단위를 사이에 둔 x)을 빼면 뒤의 층(F)·평형·way 수가 지워져 2실이 나오고, '랑·및·+ 뒤의 평형' 규칙을 빼면 3실·4실이 나온다
  '2대 x 2F', '2대 x 2평형', '2대 x 2way', '2개 x 2F', '3대랑 18평형', '4대 및 18평형', '4대 + 18평형', '3대랑 4way', '4대랑 18평',
  // 2026-12-11 다섯 번째 점검 — 지금 운영(deb4001f)이 상담하던 답에 틀린 상품을 내지 않는다. 짧은 허용 낱말이 붙어 새 뜻이 된 말('어'+'때'+'요' = 어때요,
  // '과'+'하는데' = 과하는데, '함'+'께요' = 함께요)은 혼자 넣지 않고 통째 구절로만('이사 때'·'방학 때'·'방마다 다'·'할까 해요')
  '33평 4대 생각인데 어때요?', '4대 어때?', '4대 어때', '4대 어떻게 생각하세요', '4대 과하는데', '4대는 과할까', '4대 좀 과한가', '4대 해야 해?', '4대 할까', '4대 함께요',
  // 넓이(평·㎡·타입)와 물음표 — 그 넓이에 그 수가 맞는지 묻는 말. 값을 묻는 말('33평 4대 얼마예요?')은 그 수(추천 목록 위)
  '25평이면 2대?', '33평 4대 맞아?', '33평 4대 할까?', '33평 4대 과한가요?', '33평 4대요?', '84㎡ 4대 되나요?', '84타입 4대 정도?',
  // 마다는 방·침실 뒤의 '마다 다'만 묶는 말. 다른 층·집과 같이, 다른 집에 붙은 도
  '2층마다 다 2대', '집마다 다 2대', '아파트마다 다 2대', '거실마다 다 2대', '방마다 4대', '2층이랑 같이 4대', '1층하고 같이 4대', '지하이랑 4대', '옥탑까지 4대', '2층이랑 4대',
  '부모님 댁이랑 같이 4대', '시댁이랑 같이 4대', '본가랑 같이 4대', '시댁이랑 4대', '부모님 댁도 4대', '친정에도 4대', '4대 같이 설치해주세요',
  // 방 수만 적은 답('대' 없음)은 방 목록 전용 낱말 밖의 말이 남으면 상담 — 집 설명·일정·있다는 말·대수 아닌 수
  '방3 거실1 확장형', '방3 거실1 넓어요', '방3 거실1 입주 예정', '방3 거실1 리모델링 중', '방3 거실1 20년', '방 3개 넓어요', '거실1 방3 다음 달 입주', '방3 거실1 방학 때',
  // 이미 있는 방·대수(새로 다는 대수가 아니다 — 교체 설치를 고르면 대수는 그 수, 아래 유형 표)
  '거실1 있고 방3', '거실 1대 있고 방 3대', '방 3개 있어요', '기존 두 대가 있어요', '세 대가 있는데요', '기존 4대 있는데', '있던 4대', '4대 있어요', '원래 4대',
  // 집이 여럿인 건물, 다른 브랜드로 바꾸는 말(삼성을 고른 손님)
  '다가구 주택 전체 4대', '다세대 4대', '빌라 전체 4대', '원룸 건물 4대', '삼성 4대 LG로 바꿀게요', '4대 엘지로 바꿔 주세요',
  // 2026-12-11 여섯 번째 점검 — 지금 운영(deb4001f)이 상담하던 답에 틀린 상품을 내지 않는다.
  // 우리말 기간도 때 두 번('이사 전에 2대 한 달 뒤'), 방 수만 적은 답의 우리말 기간·물음표·이/은 집 설명(설치·달·대가 없으면)
  '이사 전에 2대 한 달 뒤', '입주 전 2대 두 달 뒤', '인테리어 전 3대 석 달 뒤', '입주 전 2대 일주일 뒤', '이사 전에 2대 넉 달 후', '공사 전 2대 한 해 뒤',
  '방3 거실1 한 달 뒤', '두 달 뒤 방3 거실1', '방2 거실1 석 달 뒤', '거실 하나 방 둘 일주일 뒤', '방3 거실1 한 달 안에 설치',
  '방 3개?', '방3 거실1?', '방 셋 거실 하나?', '방 3개 거실 1개 설치?', '방3 거실1 설치비 얼마예요?',
  '방이 3개예요', '방이 3개고 거실이 1개예요', '방은 3개고 거실은 1개예요', '방은 3개 거실 1개', '방 3개, 거실은 1개', '방이 셋이에요', '거실이 하나고 방이 셋',
  // 물음표 + 괜찮다·좋다·적당하다·맞다·될까(수와 떨어져도), 그 수가 많다·비싸다·크다·부담된다
  '4대 하려는데 괜찮아요?', '4대로 하려는데 좋아요?', '4대 견적 받았는데 적당해요?', '4대 설치하려는데 맞나요?', '괜찮을까요? 4대', '4대 할 건데 좋을까요?',
  '4대는 많아서', '5대는 많아서요', '4대는 비싼 것 같아요', '4대는 좀 많고 적당한 걸로', '4대가 많아서요', '4대면 비싸서', '4대는 부담돼서', '5대는 너무 많고',
  // 배관·선행·실측·매립만, 선행 공사 — 실내기를 다는 설치가 아니다
  '배관만 4대', '선행배관만 4대', '4대 실측만', '매립만 4대', '선행 공사 4대', '배관 공사만 4대', '4대 배관만 해주세요', '선행 시공 4대',
  // 집·댁 없이 부모님·친정·시댁과 같이, 우리말 수의 범위(뒤 수가 더 크면 — '네~ 4대요'는 4), 가게 되면·가게 4대 되면
  '부모님도 4대', '부모님이랑 4대', '저희랑 부모님 4대', '저희랑 시댁 4대', '부모님하고 4대',
  '세 ~ 네대요', '네 ~ 다섯대요', '세 ~4대요', '세~네 대요', '세~4대요', '네-다섯 대',
  '가게 되면 4대', '가게 4대 되면 얼마예요', '이사 가게 되면 4대', '이사 가게 됐는데 4대', '가게 됩니다 4대',
];
for (const [raw, want] of [
  ...offered.map((raw) => [raw, '4대']), ['24평 3대', '3대'], ['5대(34평)', '5대'], ['84㎡ 3대', '3대'], ['84m2 3대', '3대'], ['84.5㎡ 3대', '3대'], ['4방향 3대', '3대'], ['거실은 빼고 3대', '3대'],
  ['33평 4대 정도', '약 4대'], ['4 정도', '약 4대'], ['4쯤', '약 4대'], ['33평 6대 이상', '6대 이상'], ['7 이상', '7대 이상'], ['모르겠어요', '모름'],
  ['4대 실외기 2대', '4대 · 실외기 2대'], ['실내 4 실외 2', '4대 · 실외기 2대'], ['실내기 4 실외기는 2', '4대 · 실외기 2대'], ['실내기 5대 실외기 두 대', '5대 · 실외기 2대'],
  ['실외기는 2대', '실외기 2대'], ['실외기가 2대예요', '실외기 2대'], ['실외기를 2대', '실외기 2대'], ['실내기 4대 실외기 둘이요', '4대 · 실외기 2대'], ['4대 전후', '약 4대'],
  ['18평인데 두 대요', '2대'], ['다음 달 15일 입주, 여섯 대요', '6대'], ['3인 가족인데 두 대 해 주세요', '2대'], ['세 대 설치할게요', '3대'], ['방 둘 거실 하나 3대', '3대'],
  ['방 하나 거실 하나 2대', '2대'], ['빌라 20평 방2 거실1 3대요', '3대'], ['실외기 두 대 실내기 네 대', '4대 · 실외기 2대'],
  ['2대 넣어주세요', '2대'], ['3대요 얼마인가요', '3대'], ['6대 할인 가능해요?', '6대'], ['할부 되나요 5대요', '5대'], ['이사 전에 3대 해주세요', '3대'], ['신혼집 2대요', '2대'], ['3대임', '3대'],
  ['방 3개 다', '3대'], ['방 3개 전부요', '3대'], ['드레스룸 빼고 방 3개', '3대'], ['방 3개 (드레스룸 제외)', '3대'], ['안방1 작은방2', '3대'],
  ['거실이랑 안방 2대', '2대'], ['안방 거실 2대요', '2대'], ['거실 안방 작은방 3대', '3대'], ['두대요', '2대'], ['다섯대', '5대'], ['여섯대', '6대'], ['셋이요', '3대'],
  ['다섯이요', '5대'], ['네, 다섯 대요', '5대'], ['방 3개에 3대', '3대'], ['방 2개 2대', '2대'], ['5️⃣대', '5대'], ['아마도 4대', '약 4대'], ['대략적으로 4대', '약 4대'], ['4대 견적 대략적으로', '4대'],
  // 2026-12-11 — 4 말고 다른 수의 흔한 말투(때·까닭·방 범위·더 안 늘림·괄호로 한 번 더·이미 있는 다른 에어컨·앞일의 '전에'·고르는 기준)
  ['2대 공사 전후로 해주세요', '2대'], ['집이 넓어서 5대요', '5대'], ['방에만 3대요', '3대'], ['거실만 빼고 3대', '3대'], ['추가 없이 3대로', '3대'], ['이벤트 있나요 3대', '3대'],
  ['3대 (세 대)', '3대'], ['벽걸이는 있고 천장형 3대', '3대'], ['스탠드는 그대로 두고 2대', '2대'], ['이사 들어가기 전에 2대', '2대'], ['입주하기 전에 3대요', '3대'],
  ['프리미엄으로 3대', '3대'], ['1층 2층 다 해서 4대', '4대'],
  // 2026-12-11 네 번째 점검 — 우리말 대수 뒤의 가·면·에·하고·고·인데('두 대가 필요해요' — 배포본은 추천, 세 번째 커밋은 상담이었다)
  ['두 대가 필요해요', '2대'], ['세 대면 얼마예요', '3대'], ['두 대에요', '2대'], ['두 대에 얼마예요', '2대'], ['두 대고요', '2대'], ['세 대인데요', '3대'],
  ['두 대하고 실외기 한 대', '2대'], ['두 대가 좋겠어요', '2대'],
  ['실내기 네 대랑 실외기 한 대', '4대'], ['실내기 네 대로 해주세요', '4대'], ['에어컨은 네 대만', '4대'],
  // 방·침실이 하나면 다른 방을 품는 합이 아니다 — 더한다. 드레스룸·알파룸은 보통 방 수 밖이라 더한다(방 수 뒤 괄호 안이면 내역 — 상담 목록)
  ['아이방1 침실1 거실1', '3대'], ['안방 1대 방 1대 총 2대', '2대'], ['거실1 방2 드레스룸1', '4대'], ['방3 거실1 알파룸1', '5대'], ['방 3개 드레스룸 1개', '4대'],
  // 방 수가 이름 붙은 방을 품을 수 있어도 합과 같은 대수를 따로 적었으면 더한다(내역이면 '총 2대'라고 한다)
  ['안방 1 방 2 총 3대', '3대'], ['안방 1대 방 2대 3대', '3대'],
  // 2026-12-11 여섯 번째 점검 — 방 수와 따로 적은 대수, 방 목록 + 설치, 우리말 수 + '가 필요'
  ['방 3개 있어서 3대 필요해요', '3대'], ['방 2개 있고 거실 1개 해서 3대', '3대'], ['방 2개 거실 1개 설치해 주세요', '3대'], ['세 대가 필요해요', '3대'],
  // '네' 뒤가 숫자면 인사 — 범위가 아니다('네 ~ 다섯대요'·'세 ~4대요'는 범위, 상담 목록)
  ['네 ~ 5대요', '5대'], ['네~ 6대요', '6대'], ['네 ～ 5대', '5대'],
  ...approx,
  ...asTyped.map((raw) => [raw, raw]),
]) assert.equal(uv(raw), want, `대수 '${raw}' → 카드 '${want}'`);
assert.equal(pu('33평', inst), null, '넓이만 적으면 대수를 다시 묻는다');
assert.equal(pu('84타입이요', inst), null, "타입(넓이)만 적으면 대수를 다시 묻는다 — 운영 챗봇은 '84대'");
// 남는 말 검사 — 이 말들은 허용 낱말로 짜 맞춰지지 않는다(대수 앞뒤 어디에 붙어도 상담)
for (const w of ['까지', '많아야', '안쪽', '이하', '미만', '빼', '뺄', '빼고', '알파', '몇', '고민', '아직', '바뀔', '중', '그중', '인', '명', '가족', '주', '개월', '베이',
  '포함', '아니', '당', '추가', '더', '하나', '일단', '적어도', '벽걸이', '스탠드', '사무실', '이전', '세대', 'max', '층수', 'each', '->',
  '철거', '고장', '했어요', '했는데', '됐는데', '되었는데', '받았는데', '세척', '청소', '분해', '수', '내', '현재', '우선',
  '그대로', '살려서', '재사용', '활용', '전에', '전까지', '마다', '없이', '때', '같이', '함께', '어때', '할까', '어떻게', '다세대', '다가구']) {
  for (const raw of [`4대 ${w}`, `${w} 4대`, `4대${w}`]) assert.equal(pu(raw, inst), raw, `'${raw}' — '${w}'는 허용 낱말이 아니다`);
}
assert.equal(pu('짜리 4대', inst), '짜리 4대', "'짜리'는 대수 바로 뒤('4대짜리'·'4실짜리')일 때만");
// 고른 브랜드와 다른 브랜드를 말하면 상담 — 삼성을 고르고 'LG로 4대'면 삼성 4실이 아니다. 같은 브랜드·lib.ANY_BRAND은 그 수
for (const [raw, 브랜드, want] of [['LG로 4대', '삼성', 'LG로 4대'], ['엘지 4대', '삼성', '엘지 4대'], ['휘센 4대', '삼성', '휘센 4대'], ['LG로 4대', 'LG', '4'],
  ['삼성 4대', 'LG', '삼성 4대'], ['무풍 4대', 'LG', '무풍 4대'], ['비스포크 4대', 'LG', '비스포크 4대'], ['삼성 4대', '삼성', '4'], ['LG로 4대', lib.ANY_BRAND, '4'],
  ['LG4', '삼성', 'LG4'], ['LG4개', '삼성', 'LG4개'], ['LG4', 'LG', '4'], ['LG4개', 'LG', '4'],
  // 2026-12-11 네 번째 점검 — 고른 브랜드로 바꾸는 말·비교는 그 수, 두 브랜드에 수가 따로 붙으면(섞어 달기) 총이 있어도 상담
  ['기존 엘지 4대 삼성으로 교체', '삼성', '4'], ['기존 휘센 4대 삼성으로 바꿀게요', '삼성', '4'], ['삼성 4대 엘지랑 비교 중', '삼성', '4'], ['기존 삼성 4대 LG로 교체', 'LG', '4'],
  ['엘지 2대 삼성 2대 총 4대', '삼성', '엘지 2대 삼성 2대 총 4대'], ['삼성 2대 엘지 2대 총 4대', 'LG', '삼성 2대 엘지 2대 총 4대'], ['엘지 두 대 삼성 두 대', '삼성', '엘지 두 대 삼성 두 대'],
  // 2026-12-11 다섯 번째 점검 — 고른 브랜드에서 다른 브랜드로 바꾸는 말, lib.ANY_BRAND이어도 두 브랜드에 수가 따로 붙으면 섞어 달기
  ['삼성 4대 LG로 바꿀게요', '삼성', '삼성 4대 LG로 바꿀게요'], ['LG 4대 삼성으로 바꿀게요', 'LG', 'LG 4대 삼성으로 바꿀게요'], ['삼성으로 할지 LG로 할지 4대', '삼성', '삼성으로 할지 LG로 할지 4대'],
  ['엘지 2대 삼성 2대 총 4대', lib.ANY_BRAND, '엘지 2대 삼성 2대 총 4대'], ['삼성 두 대 엘지 두 대', lib.ANY_BRAND, '삼성 두 대 엘지 두 대'], ['엘지 4대', lib.ANY_BRAND, '4'],
  // 2026-12-11 여섯 번째 점검 — 우리말 기간의 때 두 번·부모님과 같이는 LG 를 골라도 상담
  ['이사 전에 2대 한 달 뒤', 'LG', '이사 전에 2대 한 달 뒤'], ['부모님이랑 4대', 'LG', '부모님이랑 4대']]) {
  assert.equal(pu(raw, { 공간: ctx.HOME_SPACE, 브랜드 }), want, `${브랜드} 고르고 '${raw}'`);
}
// 설치 유형(신축·교체)은 묻지 않는다(2026-12-22) — 쓰던·노후된·고장난·철거와 같이 적은 대수는 새로 다는 대수인지 몰라 손님 말 그대로
for (const [raw, want] of [['노후된 4대'], ['쓰던 4대'], ['10년 된 4대'], ['오래된 4대 있어요'], ['고장나서 4대'], ['철거하고 4대'], ['기존 4대 있는데'], ['4대 철거만'],
  ['거실1 있고 방3'], ['거실 1대 있고 방 3대'], ['입주 전 2대 두 달 뒤'], ['2대 세척해주세요'], ['벽걸이 2대'], ['방 4개 있는 집이라 4대요', '4'], ['고장난 4대 교체해주세요', '4']]) {
  assert.equal(pu(raw, inst), want ?? raw, `'${raw}'`);
}
assert.equal(go({ ...home, 대수: ctx.unitValue(pu('LG로 4대', home)) }), 'install.browse', "삼성 고르고 'LG로 4대' → 상품 목록");
assert.match(chat, /const value = parseUnits\(raw, data\);/, '대수 칸은 지금까지 고른 값(브랜드)을 같이 넘긴다');
assert.match(chat, /toast\(\/평\|㎡\|m2\|m²\|타입\/i\.test\(raw\) \? '평수 말고 에어컨\(실내기\) 대수를 적어 주세요\. 예: 4' : '에어컨\(실내기\) 대수만 숫자로 적어 주세요\. 예: 4'\)/,
  "다시 물을 때 — 넓이를 적은 손님에게만 '평수 말고', 그 밖('2층'·'0'·'네')은 대수만 숫자로");
for (const raw of ['2층', '3F', '0대', '0']) assert.equal(pu(raw, inst), null, `'${raw}' → 다시 묻기(운영 챗봇은 '2층'·'3F'를 2실·3실로)`);
assert.equal(pu('네', inst), null, "숫자도 우리말 대수도 없으면 다시 묻는다('네'는 대답)");
assert.equal(pu('3F 빌라', inst), null, '층(3F)만 적으면 대수를 다시 묻는다 — 운영 챗봇은 3실');
for (const raw of offered) assert.equal(go({ ...home, 대수: uv(raw) }), 'install.offer', `'${raw}' → 추천`);
for (const raw of ['33평 4대 정도', '4 정도', '7 이상', '모르겠어요', '4대 실외기 2대', '실내 4 실외 2', '실외기는 2대', ...approx.map(([raw]) => raw), ...asTyped]) assert.notEqual(go({ ...home, 대수: uv(raw) }), 'install.offer', `'${raw}' → 상품 하나로 추천하지 않는다`);
assert.match(chat, /data-chat-input[^>]*maxlength="200"/, '입력칸은 200자 — 40자면 긴 질문이 잘린다');
// 손님 말풍선은 입력 그대로 — 해석한 대수는 data 에만. 손님이 쓰지 않은 숫자를 손님 말로 보이지 않는다
assert.match(chat, /handler\(value, raw\);/, '입력 원문을 같이 넘긴다');
assert.match(chat, /data\[spec\.key\] = unitValue\(v\);\s*bubble\(raw, 'user'\);/, '말풍선 = 입력 그대로, 분기 = 해석한 값');
// 누른 이름이 그대로 대수가 되고 '잘 모르겠어요'만 '모름'이다. 숫자를 적어도 이 선택지는 닫힌다(goto 의 optionGroup)
assert.deepEqual(Array.from(ctx.nodes['install.units'].options(home), (o) => o.set.대수), ['1대', '2대', '3대', '4대', '5대', '6대', '7대 이상', '모름']);
assert.match(chat, /if \(optionGroup\) settleGroup\(optionGroup\);/, '입력으로 답하면 같이 뜬 선택지를 닫는다');
// 챗봇이 비키는 자리 — 사례 상세의 상품 카드(단추가 화살표를 덮는다)와 /cases/ 지도(빠른 단추가 표식을 덮는다). 그 화면의 이름이 바뀌면 다시 덮는다
for (const [sel, file, mark] of [['.case-price__cards', 'pages/cases/[id].astro', 'class="case-price__cards"'], ['[data-lm]', 'components/cases/LiveMap.astro', 'data-lm>']])
  assert.ok(chat.includes(`document.querySelector('${sel}')`) && readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8').includes(mark), `${sel}: 챗봇이 비키는 자리`);
// 주거 값은 lib 한 곳(챗봇이 불러 쓴다)
assert.match(chat, /import \{[^}]*\bCHAT_HOME_SPACE as HOME_SPACE\b[^}]*\} from '\.\.\/lib\/install-combos\.ts';/, '챗봇이 주거 값을 lib 에서 불러 쓴다');
assert.ok(!/const HOME_SPACE =/.test(chat), '챗봇 안에 주거 값을 따로 적지 않는다');

// ── 화면(--dist): 빌드된 사례 페이지가 규칙대로 그려졌는지 ──────────
// 카드 목록·순서 · 제목 · 배지·평형·'이 현장 실 수' · 7실 이상 줄 · 금액 0건 · 옛 문구 0건 · 자리(본문·사진·질문 뒤, 관련 안내 앞) · 쿠폰이 맨 끝
// · 당부 한 줄(본문·기록 칩 줄 앞 1개, 카드 없으면 0개) · 브랜드·공간 표기가 규칙 값과 조금 다른 사례
// · 맨 아래 CtaBand 의 주 버튼은 하나 — 세척 사례는 세척 상품, 상업 공간은 /quote/, 나머지는 설치 상품(2026-12-22 대표). 사례 글 안에 채팅 접수 버튼·'견적 문의' 없음 · 위쪽 줄은 단지 기록 칩만, 칩이 없으면 줄도 없다(2026-12-17 대표)
// · 사이트 전체 'tel:' — 회사 번호는 푸터·처리방침에만, 챗봇은 제조사 서비스센터 두 번호만(2026-12-17 대표)
let pages = 0, priced = 0, couponLast = 0, chipPages = 0, telPages = 0, spotCoupons = 0;
const notes = { two: 0, rest: 0 };   // 당부 쿠폰 말 — 2실 사례 · 나머지(둘 다 있음)
const bands = { clean: 0, quote: 0, install: 0 };
// 시크릿 쿠폰 줄 — 그 현장 대수의 금액. 쿠폰이 없는 1대만 전체 안내 문장
const couponLine = (u) => { const won = SITE_CONFIG.SECRET_COUPON_AMOUNTS[Math.min(u, 6)]; return won ? `${u > 6 ? '6대 이상' : `${u}대`} 설치 ${won}` : SITE_CONFIG.SECRET_COUPON_TEXT; };
if (process.argv.includes('--dist')) {
  const dir = new URL('../dist/cases/', import.meta.url);
  assert.ok(existsSync(dir), 'dist/cases 가 없다 — 먼저 npm run build');
  const spec = (html, k) => html.match(new RegExp(`<dt[^>]*>${k}</dt>\\s*<dd[^>]*>([^<]*)</dd>`))?.[1];
  const coupon = shopHref(SITE_CONFIG.SECRET_COUPON_PATH);
  for (const id of readdirSync(dir)) {
    const file = new URL(`${encodeURIComponent(id)}/index.html`, dir);
    if (!existsSync(file)) continue;
    const html = readFileSync(file, 'utf8');
    if (!html.includes('case-detail__specs')) continue;   // 단지·지역 목록 화면
    pages++;
    const units = Number(spec(html, '대수')?.replace('대', ''));
    const [job, brand, space] = ['작업', '브랜드', '공간'].map((k) => spec(html, k));
    const want = caseRows(SITE_CONFIG.SHOP_INSTALL_COMBOS, { type: job, brand, space, units });
    const wantCards = want.rows.map((r) => ({ ...r, href: shopHref(productPath(r.idx)) })).filter((r) => r.href);
    // 마크업 위치는 class="…" 로 찾는다 — 같은 이름이 <head> 의 인라인 CSS 에도 있다
    const at = (needle) => html.indexOf(needle);
    const iSec = at('<section class="case-price"');
    const block = iSec < 0 ? '' : html.slice(iSec, html.indexOf('</section>', iSec));
    const hrefs = [...block.matchAll(/<a[^>]*class="case-price__card[^"]*"[^>]*href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    const here = (block.match(/class="case-price__here"[^>]*>이 현장 실 수</g) ?? []).length;
    const wantHere = wantCards.filter((r) => r.same).length;
    const more = /<a[^>]*class="case-price__row"[^>]*href="\/quote\/"[^>]*>\s*<span[^>]*>7실 이상/.test(block);
    const asks = [...html.matchAll(/<div class="case-detail__ask"[^>]*>([\s\S]*?)<\/div>/g)];
    const where = `cases/${id}`;
    // 맨 아래 CtaBand — 주 버튼 하나. 사례 글(<article>) 안에는 채팅 접수 버튼·'견적 문의'·전화 칩이 없다
    const iArt = at('<article class="bd-section case-detail'), iBand = at('<section class="bd-section v2-cta');
    const art = iArt < 0 ? '' : html.slice(iArt, html.indexOf('</article>', iArt));
    const band = iBand < 0 ? '' : html.slice(iBand, html.indexOf('</section>', iBand));
    if (!art) fails.push(`${where}: 사례 글(<article class="bd-section case-detail">)을 못 찾았다`);
    const artBtns = art.match(/<[a-z]+[^>]*data-chat-tree[^>]*>/g) ?? [];
    if (artBtns.length) fails.push(`${where}: 사례 글 안에 채팅 접수 버튼 ${artBtns.length}개 (${artBtns[0].slice(0, 80)})`);
    if (/견적 문의/.test(art.replace(/<[^>]+>/g, ' '))) fails.push(`${where}: 사례 글 안에 '견적 문의' 글자가 있다`);
    if (art.includes('tel:')) fails.push(`${where}: 사례 글 안에 전화(tel:) 링크가 있다`);
    const kind = job === '세척' ? 'clean' : HOME_SPACES.has(space) ? 'install' : 'quote';
    const go = { clean: shopHref(SITE_CONFIG.SHOP_CLEAN_PATH), install: shopHref(SITE_CONFIG.SHOP_INSTALL_PATH), quote: '/quote/' }[kind];
    const mains = [...band.matchAll(/<a[^>]*class="bd-cta[^"]*"[^>]*href="([^"]*)"/g)].map((m) => m[1]);
    if (iBand < 0 || iBand < iArt || mains.join() !== go || /data-chat-tree|<button/.test(band)) fails.push(`${where}: 사례 글 뒤 CtaBand 주 버튼이 ${mains.join(', ') || '없음'} (${job}·${space} 기대 ${go})`);
    else bands[kind]++;
    if (band.includes('tel:') || band.includes('v2-cta__phone')) fails.push(`${where}: CtaBand 에 전화번호 줄이 있다`);
    // 위쪽 줄 — 단지 기록 칩 하나만. 칩이 없으면 줄(div)을 그리지 않는다
    const iChip = art.indexOf('class="case-detail__cta"');
    if (iChip >= 0) {
      const row = art.slice(iChip, art.indexOf('</div>', iChip));
      const links = row.match(/<a\b[^>]*>/g) ?? [];
      if (links.length !== 1 || !/href="\/cases\/apt\/[^"]+\/"/.test(links[0]) || !/기록 \d+건/.test(row) || /<button/.test(row)) fails.push(`${where}: 위쪽 줄에 단지 기록 칩 말고 다른 것이 있다 (${row.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)})`);
      else chipPages++;
    }
    // 표기가 조금 다른 값('LG전자'·'아파트 ' 등) — 카드 규칙은 글자가 같아야 붙어서, 다르면 카드가 조용히 빠진다
    const near = (v, exact, re) => !!v && !exact.includes(v) && re.test(v);
    if (job === '설치' && (near(brand, Object.keys(SITE_CONFIG.SHOP_INSTALL_COMBOS), /삼성|samsung|lg|엘지/i) || near(space, [...HOME_SPACES], /아파트|주택|빌라|오피스텔/))) fails.push(`${where}: 브랜드·공간 표기 '${brand}'·'${space}' 가 카드 규칙 값(삼성·LG / ${[...HOME_SPACES].join('·')})과 조금 다르다 — 표기를 맞추거나 규칙을 고친다`);
    // 옛 가격표 문구가 남지 않게(제목 '… 실 수별 가격', 표시 '이 사례와 실내기 대수가 같아요')
    const old = html.match(/이 사례와 실내기 대수가 같아요|실[  ]수별 가격/);
    if (old) fails.push(`${where}: 옛 가격표 문구 '${old[0]}' 가 남았다`);
    if (hrefs.join() !== wantCards.map((r) => r.href).join()) fails.push(`${where}: 상품 카드 ${hrefs.length}장 (기대 ${wantCards.length}장 ${wantCards.map((r) => `${r.brand}${r.n}`).join(' ')})`);
    if (here !== wantHere) fails.push(`${where}: '이 현장 실 수' ${here}장 (기대 ${wantHere})`);
    if (more !== (want.more && wantCards.length > 0)) fails.push(`${where}: '7실 이상' 줄 ${more ? '있음' : '없음'} (대수 ${units})`);
    if (!wantCards.length) {
      if (iSec >= 0) fails.push(`${where}: 카드가 없어야 하는 사례에 상품 카드 묶음이 있다`);
      if (asks.length) fails.push(`${where}: 카드가 없는 사례에 당부 한 줄이 있다`);
      continue;
    }
    priced++;
    const title = block.match(/<h2[^>]*>([^<]*)<\/h2>/)?.[1];
    if (title !== '우리 집 실 수로 가격 보기') fails.push(`${where}: 상품 카드 제목 '${title}' (기대 '우리 집 실 수로 가격 보기')`);
    // 카드 한 장씩 — 배지(쇼핑몰 홈과 같다) · 평형 줄 · '이 현장 실 수'는 사례와 같은 실 수에만
    for (const [, inner] of block.matchAll(/<a[^>]*class="case-price__card[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
      const n = Number(inner.match(/class="case-price__n"[^>]*>(\d+)실</)?.[1]);
      const iB = inner.indexOf('class="case-price__badges"');
      const badges = iB < 0 ? [] : [...inner.slice(iB, inner.indexOf('class="case-price__n"')).matchAll(/<span[^>]*>([^<]+)<\/span>/g)].map((m) => m[1]);
      if (badges.join() !== (BADGES[n] ?? []).join()) fails.push(`${where}: ${n}실 카드 배지 '${badges.join('·')}' (기대 '${(BADGES[n] ?? []).join('·')}')`);
      if (!inner.includes(`>${SITE_CONFIG.SHOP_INSTALL_SIZES[n]}평형</span>`) || !inner.includes('>실외기 1대</span>')) fails.push(`${where}: ${n}실 카드 평형 줄이 '${SITE_CONFIG.SHOP_INSTALL_SIZES[n]}평형 · 실외기 1대' 가 아니다`);
      if (inner.includes('class="case-price__here"') !== (n === units)) fails.push(`${where}: ${n}실 카드의 '이 현장 실 수' 표시가 대수(${units}대)와 맞지 않다`);
    }
    // 금액 — 카드에는 적지 않는다(맨 끝 쿠폰 줄의 금액은 쿠폰 안내라 뺀다). 옛 가격표의 기준·다배관 문장도 없어야 한다
    const iCoupon = block.indexOf('class="case-price__coupon"');
    const cardsText = (iCoupon < 0 ? block : block.slice(0, iCoupon)).replace(/<[^>]+>/g, ' ');
    if (/\d[\d,]*\s*(?:만\s*)?원/.test(cardsText)) fails.push(`${where}: 상품 카드 묶음에 금액이 있다 (${cardsText.match(/\d[\d,]*\s*(?:만\s*)?원/)[0]})`);
    if (/단배관 기준|VAT|다배관/.test(cardsText)) fails.push(`${where}: 상품 카드 묶음에 옛 가격표 안내(단배관 기준·VAT·다배관)가 남았다`);
    // 자리 — 본문·사진·'이 현장 질문' 다음, 관련 안내 앞
    const after = ['class="case-detail__body', 'class="case-detail__photos', 'class="case-detail__qa'].filter((k) => at(k) >= 0);
    const late = after.filter((k) => at(k) > iSec);
    if (!after.includes('class="case-detail__body') || late.length) fails.push(`${where}: 상품 카드가 ${late.join('·') || '본문'} 보다 앞에 있다 — 사례를 다 본 뒤(맨 아래)에 둔다`);
    if (!(iSec < at('aria-label="관련 안내"'))) fails.push(`${where}: 상품 카드가 관련 안내 뒤에 있다`);
    // 쿠폰 — 마지막 카드(7실 이상 줄) 뒤, 묶음 맨 끝
    const iLast = Math.max(block.lastIndexOf('class="case-price__card'), block.lastIndexOf('class="case-price__row"'));
    if (!coupon || !new RegExp(`href="${coupon}" data-coupon="case"[^>]*>${SECRET_CTA} <`).test(block)) fails.push(`${where}: '${SECRET_CTA}' 링크(${coupon}, data-coupon="case")가 없다`);
    else if (!(iCoupon > iLast)) fails.push(`${where}: 쿠폰이 마지막 카드 뒤(맨 끝)에 있지 않다`);
    else if (!block.slice(iCoupon).includes(`</strong>${couponLine(units)}</p>`)) fails.push(`${where}: 쿠폰 줄에 ${units}대 금액('${couponLine(units)}')이 없다`);
    else couponLast++;
    // 당부 한 줄 — 요약 표 아래, 단지 기록 칩 줄(있을 때)·본문 앞에 하나
    // 화면 글자를 줄 단위로 읽는다 — <br>·</p> 에서 끊고 태그를 뗀다. 기대: 두 줄 + 쿠폰 줄(있을 때 '시크릿 쿠폰'은 <strong>) 끝에 '맨 아래로 가기 ↓'
    const note = caseNote(wantCards.find((r) => r.same)?.n, !!coupon);
    const wantAsk = [...note.lines, `${note.coupon ? '시크릿 쿠폰도 있습니다. ' : ''}맨 아래로 가기 ↓`].join(' / ');
    const askHtml = asks[0]?.[1] ?? '';
    const gotAsk = askHtml.replace(/<br[^>]*>|<\/p>/g, '\n').replace(/<[^>]+>/g, '').split('\n').map((l) => l.trim()).filter(Boolean).join(' / ');
    if (asks.length !== 1) fails.push(`${where}: 당부 ${asks.length}개 (기대 1)`);
    else if (gotAsk !== wantAsk) fails.push(`${where}: 당부가 다르다 — '${gotAsk}' (기대 '${wantAsk}')`);
    else if (note.coupon !== /<strong[^>]*>시크릿 쿠폰<\/strong>/.test(askHtml)) fails.push(`${where}: 당부 쿠폰 줄의 '시크릿 쿠폰' 강조(<strong>)가 없다`);
    else if (!/<a[^>]*class="case-detail__ask-go"[^>]*href="#case-price-title"/.test(askHtml) || !block.includes('id="case-price-title"')) fails.push(`${where}: '맨 아래로 가기'가 상품 카드 제목(#case-price-title)으로 가지 않는다`);
    else if (!(asks[0].index > at('class="case-detail__specs') && (at('class="case-detail__cta') < 0 || at('class="case-detail__cta') > asks[0].index) && at('class="case-detail__body') > asks[0].index)) fails.push(`${where}: 당부 한 줄이 요약 표 아래·기록 칩 줄·본문 앞에 있지 않다`);
    // 당부의 쿠폰 말은 따로 한 번 더 — 시크릿 쿠폰은 설치 2대부터 나오므로 2실 사례에도 있다(2026-12-22 대표).
    // 위 기대 문장도 caseNote 로 만들어서, 그 규칙이 틀어지면 여기서 잡는다
    const two = wantCards.find((r) => r.same)?.n === MIN_ROOMS, ask = gotAsk;
    if (!ask.includes('시크릿 쿠폰도 있습니다')) fails.push(`${where}: 당부 — '시크릿 쿠폰도 있습니다'가 없다 ('${ask}')`);
    else notes[two ? 'two' : 'rest']++;
  }
  assert.ok(pages > 0, 'dist 에 사례 상세 화면이 없다');
  // 브라우저로 나가는 스크립트에 정규식 뒤돌아보기가 없어야 한다 — 빌드가 그대로 내보내, iOS 16.4 전 사파리는 그 스크립트 전체(챗봇)를 문법 오류로 못 돌린다(2026-12-10)
  const js = new URL('../dist/_astro/', import.meta.url);
  for (const f of readdirSync(js).filter((f) => f.endsWith('.js'))) if (readFileSync(new URL(f, js), 'utf8').includes('(?<')) fails.push(`dist/_astro/${f}: 정규식 '(?<' — iOS 16.4 전 사파리에서 이 스크립트가 통째로 멈춘다`);
  // Astro 가 작은 스크립트는 HTML 에 바로 넣는다(SiteHeader 등) — 그 <script> 본문도 본다. JSON(구조화 데이터)은 스크립트가 아니라 뺀다
  const dist = new URL('../dist/', import.meta.url), inline = [];
  for (const f of readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    for (const [, attrs, body] of readFileSync(new URL(f, dist), 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!/type\s*=\s*["']?application\/(?:ld\+)?json/i.test(attrs) && body.includes('(?<')) { inline.push(f); break; }
    }
  }
  if (inline.length) fails.push(`dist HTML ${inline.length}개의 인라인 <script>에 정규식 '(?<' (예: ${inline.slice(0, 3).join(', ')}) — iOS 16.4 전 사파리에서 그 스크립트가 멈춘다`);
  // 시크릿 쿠폰 링크는 아래 화면마다 정해진 문구로 한 번씩 표시한다. 시공사례를 묶어 소개하는 가이드에는 쿠폰 금액을 쓰지 않는다.
  const cleanCoupon = shopHref(SITE_CONFIG.SECRET_COUPON_CLEAN_PATH), topbar = SITE_CONFIG.COUPON_SLIDES.map((s) => shopHref(SITE_CONFIG[s.to]));
  const spots = [
    [/^cases\/index\.html$/, coupon, SECRET_CTA],
    [/^install\/index\.html$/, coupon, SITE_CONFIG.COUPON_NOTE_INSTALL],
    [/^care\/index\.html$/, cleanCoupon, SITE_CONFIG.COUPON_NOTE_CLEAN],
    [/^blog\/(?:system-aircon-(?:ceiling|occupied-home|piping|pipe-reuse)|lg-whisen-mnv-muv|living-room-18-pyeong|system-aircon-additional-installation-cost|samsung-four-room-price|lg-system-aircon-four-installation-time)\/index\.html$/, coupon, '바람대로 콘텐츠를 보고 오신 분들을 위한 시크릿 쿠폰팩 쿠폰 받기'],
    [/^blog\/[^/]+\/index\.html$/, coupon, `바람대로 콘텐츠를 보고 오신 분들을 위한 ${SITE_CONFIG.SECRET_COUPON_TOTAL} 쿠폰팩 쿠폰 받기`],
  ];
  for (const f of readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    const where = f.split(sep).join('/'), html = readFileSync(new URL(where.split('/').map(encodeURIComponent).join('/'), dist), 'utf8');
    if (html.includes('<title>Redirecting to:')) continue;
    // 맨 위 띠는 모든 화면에 같은 두 줄(3D 뷰어만 띠가 없다) — 주소와 순서가 config 그대로인지 여기서 보고, 아래 자리별 검사에서는 뺀다
    const bar = [...html.matchAll(/<a\b[^>]*\bdata-coupon="topbar-[^>]*>/g)].map(([a]) => /\bhref="([^"]*)"/.exec(a)?.[1]);
    if (!where.startsWith('3d/') && bar.join() !== topbar.join()) fails.push(`dist/${where}: 맨 위 띠 링크 '${bar.join("', '")}' (기대 '${topbar.join("', '")}')`);
    const links = [...html.matchAll(/<a\b[^>]*\bhref="([^"]*\/secretcoupon[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].filter(([a]) => !a.includes('data-coupon="topbar-'))   // 꼬리표(?utm_…)는 떼고 본다
      .map(([, href, body]) => `${href.replace(/^([^?#]*)\?[^#]*/, '$1')} ${body.replace(/<[^>]+>/g, ' ').replace('→', '').replace(/\s+/g, ' ').trim()}`);
    const spot = spots.find(([re]) => re.test(where));
    const want = spot ? `${spot[1]} ${spot[2]}` : `${coupon} ${SECRET_CTA}`;
    if (links.some((l) => l !== want)) fails.push(`dist/${where}: 시크릿 쿠폰 링크 '${links.join("', '")}' (기대 '${want}')`);
    if (spot) { if (links.length !== 1) fails.push(`dist/${where}: 시크릿 쿠폰 링크 ${links.length}개 (기대 1)`); else spotCoupons++; }
  }
  // 'tel:' — 회사 번호 링크는 푸터(<footer>)·처리방침(/privacy/)에만. 그 밖에 남는 건 Base 의 phone_click 집계 한 줄(indexOf('tel:'))뿐
  const company = SITE_CONFIG.PHONE.replace(/\D/g, '');
  for (const f of readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(new URL(f, dist), 'utf8');
    if (!html.includes('tel:')) continue;
    const foot = [...html.matchAll(/<footer\b[\s\S]*?<\/footer>/g)].map((m) => [m.index, m.index + m[0].length]);
    const privacy = f.split(sep).join('/') === 'privacy/index.html';
    let bad = '';
    for (const m of html.matchAll(/tel:/g)) {
      const near = html.slice(Math.max(0, m.index - 30), m.index + 30);
      if (html.startsWith("indexOf('tel:')", m.index - 9)) continue;   // phone_click 집계(Base.astro) — 링크가 아니다
      const link = html.startsWith(`href="tel:${company}"`, m.index - 6);
      if (link && (privacy || foot.some(([a, b]) => m.index > a && m.index < b))) { telPages++; continue; }
      bad = near.replace(/\s+/g, ' ');
      break;
    }
    if (bad) fails.push(`dist/${f}: 'tel:' 이 푸터·처리방침 밖에 있다 (…${bad}…) — 전화는 푸터 사업자 정보와 처리방침에만`);
  }
  // 브라우저 스크립트(dist/_astro) — 'tel:' 은 챗봇의 제조사 서비스센터 두 번호(tel:"…")와 그 칩을 만드는 한 줄(`tel:${…}`)만. 회사 번호는 어디에도 없다
  const centers = [];
  for (const f of readdirSync(js).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(new URL(f, js), 'utf8');
    if (company && src.includes(company)) fails.push(`dist/_astro/${f}: 회사 전화번호(${SITE_CONFIG.PHONE})가 스크립트에 있다 — 챗봇·버튼에 전화를 다시 넣었다`);
    for (const m of src.matchAll(/tel:/g)) {
      const q = src.slice(m.index + 4).match(/^"(\d+)"/);
      if (q) centers.push(q[1]);
      else if (!(f.startsWith('Chatbot') && src.startsWith('`tel:${', m.index - 1))) fails.push(`dist/_astro/${f}: 'tel:' (…${src.slice(Math.max(0, m.index - 40), m.index + 30)}…) — 챗봇 서비스센터 번호 말고 전화 링크가 있다`);
    }
  }
  if (centers.sort().join() !== '15447777,15883366') fails.push(`dist/_astro: 챗봇 'tel:' 번호가 서비스센터 두 개(삼성 1588-3366·LG 1544-7777)가 아니다 — ${centers.join(', ') || '없음'}`);
}

const scope = `규칙·값·챗봇 배선${pages ? ` — 사례 화면 ${pages}개 중 상품 카드 ${priced}개(당부 쿠폰 말: 2실 ${notes.two}개 · 나머지 ${notes.rest}개, 그 현장 대수의 쿠폰 금액이 맨 끝 ${couponLast}개), 사례 첫 화면·설치·세척·가이드 쿠폰 링크 ${spotCoupons}개, 끝 밴드 설치 ${bands.install} · 세척 ${bands.clean} · 상업용 ${bands.quote}개(기록 칩 줄 ${chipPages}개 · 없음 ${pages - chipPages}개), 회사 전화 링크는 푸터·처리방침 ${telPages}곳만` : ''}`;
if (fails.length) {
  console.error(fails.slice(0, 30).map((f) => `  FAIL ${f}`).join('\n') + (fails.length > 30 ? `\n  … 외 ${fails.length - 30}건` : '') + `\n  (검사한 범위: ${scope})`);
  process.exit(1);
}
console.log(`install combos: ${scope} 통과`);
