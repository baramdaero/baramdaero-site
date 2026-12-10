// 실 수별 설치 상품 회귀 검사 — src/lib/install-combos.ts(사례 상세 상품 카드 고르기·당부 한 줄·챗봇 추천)와 config.js SHOP_INSTALL_COMBOS.
// 실행: npm run test:chat (규칙 + 값) · npm run test:shop (빌드 뒤 --dist: 사례 화면이 규칙대로 그려졌는지까지)
// 상품 번호(idx)가 빈 구성은 화면에서 조용히 빠지므로 여기서 실패로 잡는다.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { SITE_CONFIG, shopHref } from '../src/config.js';

const lib = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync(new URL('../src/lib/install-combos.ts', import.meta.url), 'utf8'))));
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
// 결정표(지시문 4-2): 1대 3·4·5실 · 2대 2~5실 · 3~5대 3·4·5실 · 6대 3~6실 · 7대 이상 3~6실 + 견적 문의 줄
assert.deepEqual(rows('LG', 1), { cards: pair(3, 4, 5), here: [], more: false, idx: [103, 203, 104, 204, 105, 205] }, "1대 사례는 3·4·5실, '이 현장 실 수' 없음");
assert.deepEqual(rows('삼성', 2), { cards: pair(2, 3, 4, 5), here: ['삼성2', 'LG2'], more: false, idx: [102, 202, 103, 203, 104, 204, 105, 205] }, '2대 사례는 2실을 더하고 2실 두 장에 표시');
for (const n of [3, 4, 5]) assert.deepEqual(rows(n % 2 ? 'LG' : '삼성', n), { cards: pair(3, 4, 5), here: [`삼성${n}`, `LG${n}`], more: false, idx: [103, 203, 104, 204, 105, 205] }, `${n}대 사례는 3·4·5실, ${n}실 두 장에 표시`);
assert.deepEqual(rows('LG', 6), { cards: pair(3, 4, 5, 6), here: ['삼성6', 'LG6'], more: false, idx: [103, 203, 104, 204, 105, 205, 106, 206] }, '6대 사례는 6실을 더하고 6실 두 장에 표시');
assert.deepEqual(rows('LG', 7), { cards: pair(3, 4, 5, 6), here: [], more: true, idx: [103, 203, 104, 204, 105, 205, 106, 206] }, '7대 이상은 6실까지 + 견적 문의, 표시 없음');
assert.deepEqual(rows('삼성', 19).more, true);
for (const u of [1, 2, 3, 4, 5, 6, 7, 8, 12]) {
  assert.deepEqual(rows('삼성', u).cards, rows('LG', u).cards, `${u}대: 사례 브랜드와 상관없이 같은 카드(삼성·LG 둘 다)`);
  assert.ok([0, 2].includes(rows('LG', u).here.length), `${u}대: '이 현장 실 수'는 0장이나 2장`);
}
assert.deepEqual(rows('캐리어', 4).cards, [], '삼성·LG 밖 브랜드 사례에는 카드가 없다');
assert.deepEqual(rows('기타', 7), { cards: [], here: [], more: false, idx: [] }, '카드가 없으면 견적 문의 줄도 없다');
assert.deepEqual(rows('toString', 4).cards, [], '브랜드 이름은 config 의 브랜드만(객체 기본 속성 이름 제외)');
assert.deepEqual(rows('삼성', 4, '상가').cards, [], '상업공간 사례는 카드가 없다');
assert.deepEqual(rows('삼성', 4, '공장').cards, []);
assert.deepEqual(rows('LG', 4, '오피스텔').cards, pair(3, 4, 5));
assert.deepEqual(rows('삼성', 4, '아파트', '세척').cards, [], '세척 사례는 카드가 없다');
// 상품 번호·판매가가 빈 구성은 카드를 그리지 않는다(죽은 링크 금지) — 그 브랜드 그 실 수만 빠진다
const holes = { 삼성: { ...full(100), 4: { idx: null, price: 5_480_000 }, 5: { idx: 105, price: 0 } }, LG: full(200) };
assert.deepEqual(rows('삼성', 4, '아파트', '설치', holes), { cards: ['삼성3', 'LG3', 'LG4', 'LG5'], here: ['LG4'], more: false, idx: [103, 203, 204, 205] }, '번호·값이 빈 카드가 그려진다');
assert.deepEqual(rows('삼성', 4, '아파트', '설치', { 삼성: { 4: { idx: 1.5, price: 1 } } }).cards, [], '정수가 아닌 번호가 통과한다');
// 요약 표 아래 당부 한 줄(지시문 4-5) — '이 현장 실 수'가 있으면 그 실 수, 쿠폰이 없으면 쿠폰 말을 뺀다. '실 수별'은 줄바꿈 없는 공백( )
assert.equal(caseNote(4, true), '맨 아래에서 이 현장과 같은 4실을 비롯해 실 수별 상품 가격을 바로 볼 수 있고, 시크릿 쿠폰도 있습니다. 끝까지 봐 주세요.');
assert.equal(caseNote(undefined, true), '맨 아래에서 실 수별 상품 가격을 바로 볼 수 있고, 시크릿 쿠폰도 있습니다. 끝까지 봐 주세요.');
// 2실 사례는 쿠폰이 있어도 당부에 쿠폰 말 없이 — 2실 판매가가 시크릿 쿠폰 최소 주문 금액보다 낮다(2026-12-10 대표). 맨 끝 쿠폰 줄은 그대로 둔다
for (const coupon of [true, false]) assert.equal(caseNote(2, coupon), '맨 아래에서 이 현장과 같은 2실을 비롯해 실 수별 상품 가격을 바로 볼 수 있습니다. 끝까지 봐 주세요.', `2실 당부(쿠폰 ${coupon ? '있음' : '없음'})`);
for (const n of [3, 4, 5, 6]) assert.ok(caseNote(n, true).includes('있고, 시크릿 쿠폰도 있습니다'), `${n}실 당부는 쿠폰 말 그대로`);
assert.equal(caseNote(undefined, false), '맨 아래에서 실 수별 상품 가격을 바로 볼 수 있습니다. 끝까지 봐 주세요.');

// 챗봇 분기: 아파트·빌라·주택 + 삼성·LG(상담 후 결정이면 둘 다) + 정확히 2~6대일 때만 추천, 나머지는 빈 배열(= 상담으로)
const offer = (d, combos = C) => chatOffers(combos, d).map((o) => `${o.brand}${o.n}:${o.idx}:${o.price}`);
const home = { 공간: lib.CHAT_HOME_SPACE, 브랜드: '삼성' };
assert.equal(home.공간, '아파트·빌라·주택·오피스텔', '챗봇 주거 선택지(추천·접수 카드 상품 링크·위치 질문이 같이 쓰는 값)');
assert.deepEqual(offer({ ...home, 대수: '4대' }), ['삼성4:104:4000000'], '아파트+삼성+4대 → 추천');
assert.deepEqual(offer({ ...home, 브랜드: 'LG', 대수: '2대' }), ['LG2:202:2000000']);
assert.deepEqual(offer({ ...home, 대수: '6대' }), ['삼성6:106:6000000']);
assert.deepEqual(offer({ ...home, 브랜드: '상담 후 결정', 대수: '5대' }), ['삼성5:105:5000000', 'LG5:205:5000000'], '상담 후 결정 → 삼성·LG 두 줄');
assert.deepEqual(offer({ ...home, 공간: '상업공간·오피스', 대수: '4대' }), [], '상업공간 → 상담');
assert.deepEqual(offer({ ...home, 공간: '관공서·공공시설', 대수: '4대' }), [], '관공서 → 상담');
assert.deepEqual(offer({ ...home, 대수: '8대' }), [], '8대 → 상담');
assert.deepEqual(offer({ ...home, 대수: '7대' }), [], '7대 → 상담');
assert.deepEqual(offer({ ...home, 대수: '1대' }), [], '1대 → 상담');
assert.deepEqual(offer({ ...home, 대수: '약 4대' }), [], '어림 대수 → 상담');
assert.deepEqual(offer({ ...home, 대수: '3~5대' }), [], '범위 대수 → 상담');
assert.deepEqual(offer({ ...home, 브랜드: '캐리어', 대수: '4대' }), [], '다른 브랜드 → 상담');
assert.deepEqual(offer({ 공간: home.공간, 대수: '4대' }), [], '브랜드를 안 고른 채로 추천한다');
for (const old of ['아파트·주택', '아파트·빌라·주택']) assert.deepEqual(offer({ ...home, 공간: old, 대수: '4대' }), [], `예전 공간 값(${old})은 추천하지 않는다 — 챗봇과 같은 값만`);
// 챗봇 주거 선택지의 네 곳 = 사례 상품 카드를 다는 공간(오피스텔 사례에는 카드가 붙는데 챗봇 선택지에 없던 것, 2026-12-10 점검)
for (const s of home.공간.split('·')) assert.deepEqual(rows('삼성', 4, s).cards, pair(3, 4, 5), `챗봇 주거 '${s}': 사례 상품 카드 공간이 아니다`);
assert.deepEqual(offer({ ...home, 대수: '4대' }, holes), [], '번호가 빈 구성 → 상담');
assert.deepEqual(offer({ ...home, 브랜드: '상담 후 결정', 대수: '4대' }, { ...C, 삼성: holes.삼성 }), ['LG4:204:4000000'], '번호가 빈 브랜드만 빠진다');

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
  if (keys.join() !== '2,3,4,5,6') fails.push(`${brand}: 실 수가 2~6 이 아니다 (${keys.join(',')}) — 1대·7실 이상은 견적 문의로 간다`);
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
// 챗봇 배선 — 상태 머신 정의를 그대로 돌려(check-commercial.mjs 와 같은 방식) 대수 다음 분기와 추천 화면을 실제로 부른다
const chat = readFileSync(new URL('../src/components/Chatbot.astro', import.meta.url), 'utf8');
// 정규식 뒤돌아보기('(?<')는 iOS 16.4 전 사파리에서 챗봇 스크립트 전체를 멈춘다 — 빌드 없이 원문에서 먼저 본다(빌드본은 --dist 에서 한 번 더)
assert.ok(!chat.includes('(?<'), "Chatbot.astro 에 정규식 '(?<' — iOS 16.4 전 사파리에서 챗봇이 통째로 멈춘다");
assert.ok(!/(?:\|\||&&|\?\?)=/.test(chat), 'Chatbot.astro 에 논리 대입 연산자 — iOS 14 전 사파리에서 챗봇이 통째로 멈춘다(x = x || … 로)');
const ctx = { SITE_CONFIG: { ...SITE_CONFIG, SHOP_INSTALL_COMBOS: C }, shopHref, chatOffers, productPath, won, MIN_ROOMS, MAX_ROOMS, HOME_SPACE: lib.CHAT_HOME_SPACE, askedProduct: '' };
vm.runInNewContext(stripTypeScriptTypes(chat.slice(chat.indexOf('  const L ='), chat.indexOf('  /* ---------- 렌더 프리미티브')))
  + '\nObject.assign(globalThis, { nodes: NODES, parseUnits, unitValue, noShopProduct, shopCta, COPY });', ctx);
assert.equal(ctx.nodes['install.space'].options[0].set.공간, home.공간, '챗봇의 주거 공간 값과 추천 규칙(chatOffers)의 값이 같다');
const go = (d) => ctx.nodes['install.units'].input.next(d);
assert.equal(go({ ...home, 대수: '4대' }), 'install.offer', '아파트+삼성+4대 → 추천 화면');
assert.equal(go({ ...home, 공간: '상업공간·오피스', 대수: '4대' }), 'install.place', '상업공간 → 상담(위치 입력)');
assert.equal(go({ ...home, 대수: '8대' }), 'install.place', '8대 → 상담(위치 입력)');
const offerNode = ctx.nodes['install.offer'];
const say = (d) => Array.from(offerNode.text, (t) => (typeof t === 'function' ? t(d) : t)).join('\n');
const chips = (d) => Array.from(offerNode.options(d), (o) => [o.label, o.href ?? o.next, o.coupon ?? '']);
const one = { ...home, 대수: '4대' }, both = { ...home, 브랜드: '상담 후 결정', 대수: '5대' };
assert.match(say(one), /^삼성 4실 · 4,000,000원\n실내기 4대 \+ 실외기 1대\n단배관 기준 · VAT·기본 설치 포함\n추가 작업·비용은 작업 전에 안내\n실외기 2대 이상이면 상담으로\n/);
assert.ok(say(one).endsWith(`바람대로 시크릿 쿠폰\n${SITE_CONFIG.SECRET_COUPON_TEXT}`), '추천 화면의 쿠폰 안내(쇼핑몰 시크릿 쿠폰 문구)');
assert.deepEqual(chips(one), [
  ['상품 보러 가기', shopHref(productPath(104)), ''],
  ['회원가입하고 쿠폰 받기', shopHref(SITE_CONFIG.SECRET_COUPON_PATH), 'chatbot'],
  ['상담으로 계속', 'install.place', ''],
], "추천 칩: 상품 → 쿠폰(GA 위치 chatbot) → '상담으로 계속'은 원래 흐름(위치 입력)");
assert.deepEqual(chips(both).map((c) => c[0]), ['삼성 상품 보기', 'LG 상품 보기', '회원가입하고 쿠폰 받기', '상담으로 계속'], '상담 후 결정 → 브랜드별 상품 칩');
for (const line of [say(one), say(both)].join('\n').split('\n')) assert.ok([...line].length <= 25, `챗봇 한 줄 25자 초과(2-발화기준 §5): ${line}`);

// 대수 — 실내기만 센다. 확정 대수(숫자만)는 수가 하나로 읽힐 때뿐, '이상'·어림·범위·모름·실외기 2대 이상은 상담으로(2026-12-10 챗봇 경로 점검)
const pu = ctx.parseUnits;
assert.equal(ctx.nodes['install.units'].text, '실내기(천장 에어컨) 몇 대인가요?');
for (const [raw, want] of [['4', '4'], ['4대', '4'], ['6대 이상', '6대 이상'], ['6대이상', '6대 이상'], ['7대 넘어요', '7대 이상'],
  ['실내기 4대 + 실외기 1대', '4'], ['실내기 6대 실외기 2대', '6대 · 실외기 2대'], ['실외기 2대', '실외기 2대'], ['실외기2대 실내기5대', '5대 · 실외기 2대'],
  ['잘 모름', '모름'], ['모르겠어요', '모름'], ['몰라요', '모름'], ['약 20대', '약 20'], ['10~20대', '10~20대'], ['없음', null], ['0', null]]) {
  assert.equal(pu(raw), want, `대수 '${raw}'`);
}
for (const units of ['6대 이상', '모름', '6대 · 실외기 2대', '실외기 2대', '약 4', '3~5대']) assert.equal(go({ ...home, 대수: units }), 'install.place', `대수 '${units}' → 상담`);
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
// 어림(대략·대충·아마·얼추·남짓·거의·'한 3대'·'10여 대' — 대수 바로 옆일 때만)·'이상'은 카드에 '약 N대'·'N대 이상'. 입력칸은 40자 — 20자에서 잘려 '서재 1대'가 빠지던 것
const uv = (raw) => ctx.unitValue(pu(raw), '대');   // 입력 → 접수 카드·분기 값(입력칸 단위 '대')
// 어림말은 확정으로 팔지 않는다 — 카드에 '약 N대', 추천 없이 상담
const approx = [['대략 4대', '약 4대'], ['대충 3대', '약 3대'], ['아마 4대', '약 4대'], ['얼추 4대', '약 4대'], ['4대 남짓', '약 4대'], ['4대 언저리', '약 4대'],
  ['한 3대', '약 3대'], ['거의 4대', '약 4대'], ['10여 대', '약 10대'], ['4대 설치 정도 생각 중', '약 4대'], ['한 4대 정도', '약 4대'],
  // 대수 바로 뒤 맨 끝의 대략·대충·얼추·아마·거의도 어림('4대 아마 다음 주에 설치'는 때를 꾸미므로 4 — 추천 목록)
  ['4대 대략', '약 4대'], ['4대 대충요.', '약 4대'], ['4대요, 아마도', '약 4대'], ['4대 대략적으로', '약 4대']];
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
  '최대한 빨리 4대 설치 원해요', '4대 최소한의 비용으로', '한 달 이내 설치 4대', 'LG4', 'LG4개', 'x4', '에어컨 x4',
  '4 동시 설치', '4 동일 모델로', '4 평일 오전 설치 희망', '4대 + (실외기 1대)', '총 4대 실외기 1대', '3월에 4대', '12월 4대', '1층 2층 합쳐서 4대',
  // 흔한 말투 2 — 값 물음·하겠다는 말·때·수가 붙지 않은 집·식구 말·끝말·배관. 수 바로 옆이 아닌 어림말은 다른 말을 꾸민다(입주 전후·얼마 정도·33평 정도)
  '4대 넣어주세요', '4대 설치비', '4대 설치 비용 궁금해요', '4대요 얼마인가요', '4대 기준', '4대 견적 얼마 나와요', '4대 가격 알려주세요', '4대 할인 가능해요?', '4대면 돼요', '4대면 될 것 같아요', '4대면 얼마예요', '4대이면 얼마예요', '4대라면 얼마예요', '4대면 견적 부탁드려요', '할부 되나요 4대요',
  '이사 전에 4대 해주세요', '신혼집 4대요', '부모님 댁 4대', '타운하우스 4대', '단층 주택 4대', '4대임', '4대 기존 배관 그대로', '선행 배관 있어서 4대', '전 4대요', '4대 견적 좀 주세요',
  '입주 전후 4대', '이사 전후로 4대 설치', '4대 얼마 정도 해요?', '4대 대략 얼마예요?', '4대 설치비 정도', '33평 정도 4대', '4대 여름 전에',
  // 낱말 속 방·지명('방배동'·'지방'), '동시'의 동, 건물 높이('3층 건물'·'지하1층 지상2층')는 대수도 방도 층 고름도 아니다
  '방배동 4대', '방화동 4대', '방이동 아파트 4대', '방학동 4대', '지방이라 4대', '4동시 설치', '3층 건물 1층만 4대', '20층 아파트 15층에 4대', '3층 오피스텔 2층 4대', '지하1층 지상2층 4대', '1way×4',
  // 흔한 말투 3 — 값 물음·요청·딱 그 수·진행 중·상품·급함·어디서 보고 왔는지(2026-12-10 두 번째 점검). '견적 받았는데'·'4대인가요'는 운영처럼 4
  '4대 가격 인가요', '4대인가요', '4대 견적서 받을 수 있나요', '4대 어떻게 되나요', '4대 설치 신청합니다', '4대 접수할게요', '4대로 바꿀게요', '4대 사려고요', '4대 들어가요',
  '4대 부탁드릴께요', '4대 넣을게요', '4대 했으면 좋겠어요', '딱 4대요', '최종 4대', '4대로 정했어요', '4대 확실해요', '4대 ok', '4대 꼭 해주세요', '4대 잘 부탁드려요',
  '4대 검토 중', '리모델링 중이라 4대', '이사 전 4대', '4실 상품', '4대 패키지', '4대 세트', '삼성전자 4대', '4대 급해요', '오늘 4대 가능한가요', '4대짜리', '4실짜리',
  '방송 보고 연락드려요 4대', '블로그 보고 연락드려요 4대', '인스타 보고 4대 문의', '4대 아마 다음 주에 설치', '4대 다음 주 정도', '4️⃣대요', '반갑습니다 4대요', '4대 수고하십니다',
  '사장님 4대요', '4대 견적 내주세요', '4대 금요일', '4대 싸게 해주세요', '4대 공동구매', '4대 설치하는 데 얼마나 걸려요', '4대 실외기 별도', '4대 좋아요', '응 4대',
  '15년 쓴 거 4대 교체', '오래된 거 4대 교체해 주세요', '4대 사용 중인데 바꾸려고요', '쓰던 배관 그대로 4대', '기존 에어컨 철거하고 새로 4대 설치하려고 해요', '기존 4대 철거 후 신규 설치',
  '4대 실외기는 별도', '실외기실 있어요 4대', '4대 실외기는 베란다', '4대 할껀데요', '4대 하구요', '4대 깎아주세요', '4대 추가금 있나요', '4대 배관 포함 얼마예요',
  '4대 일정 잡아주세요', '4대 견적 비교 중이에요', '4대 적당할 것 같아요', '4대 좋을 것 같아요', '네이버 카페 보고 4대', '원웨이 4대 원웨이로', '4대 최대한 빨리', '네 대임',
  // 방 수만 적은 답은 방별 대수로 더한다(묻는 말이 '실내기 몇 대인가요?'). 방 이름만 늘어놓고 끝에 'N대' 하나면 그 수
  '거실1 방3', '거실 1 방 3', '거실1 안방1 작은방2', '방은 3개 거실 1개', '방 3개, 거실은 1개', '방 셋 거실 하나', '거실 하나 방 셋', '거실 하나 방 3개', '거실1 방3 다음 달 입주',
  '거실1 방3 총 4', '방 4개 모두', '방 4개 다', '방 4개 전부요', '드레스룸 빼고 방 4개', '방 4개 (드레스룸 제외)', '거실 안방 작은방 서재 4대',
  // 붙여 쓴 우리말 대수·답 전체가 우리말 수 하나·숫자 키캡
  '네대', '네대요', '넷이요', '넷', '네 개요',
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
  '4대 철거', '고장난 4대', '작년에 4대 설치했어요', '2016년식 2대 철거만 해주세요', '34평 2대 철거만', '2023년 4대 설치했는데 고장', '3년 전에 2대 설치했는데 고장',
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
  // 실외기를 실내기와 합친 수, 수 바로 뒤의 '면'(가정), '이전'(옮겨 달기)·'예전', 확인을 바라는 끝말
  '실외기 1대 합쳐서 5대', '실외기 1대 넣어서 5대', '1층 실외기1 2층 실외기1 실내기4', '4대면 할인 되나요', '4대라면 할인 있나요', '4대 하면 할인 되나요', '이전에 4대', '예전에 4대', '4대 이전에 얼마예요',
  '4대일까요',
  // 지킴이 — '총'을 대수 아닌 수와 같이 지우지 않으면 '총 2대'로 읽혀 2실이 나온다(손님은 층마다 2·1·1 = 4대). '세대별'을 빼면 실외기만 읽어 '실외기 2대'가 된다
  '총 3층 2대 1대 1대', '총 3층 1층 2대 2층 1대 3층 1대', '세대별 실외기 2대',
];
for (const [raw, want] of [
  ...offered.map((raw) => [raw, '4대']), ['24평 3대', '3대'], ['5대(34평)', '5대'], ['84㎡ 3대', '3대'], ['84m2 3대', '3대'], ['84.5㎡ 3대', '3대'], ['4방향 3대', '3대'], ['거실은 빼고 3대', '3대'],
  ['33평 4대 정도', '약 4대'], ['4 정도', '약 4대'], ['4쯤', '약 4대'], ['33평 6대 이상', '6대 이상'], ['7 이상', '7대 이상'], ['모르겠어요', '모름'],
  ['4대 실외기 2대', '4대 · 실외기 2대'], ['실내 4 실외 2', '4대 · 실외기 2대'], ['실내기 4 실외기는 2', '4대 · 실외기 2대'], ['실내기 5대 실외기 두 대', '5대 · 실외기 2대'],
  ['실외기는 2대', '실외기 2대'], ['실외기가 2대예요', '실외기 2대'], ['실외기를 2대', '실외기 2대'], ['실내기 4대 실외기 둘이요', '4대 · 실외기 2대'], ['4대 전후', '약 4대'],
  ['18평인데 두 대요', '2대'], ['다음 달 15일 입주, 여섯 대요', '6대'], ['3인 가족인데 두 대 해 주세요', '2대'], ['세 대 설치할게요', '3대'], ['방 둘 거실 하나 3대', '3대'],
  ['방 하나 거실 하나 2대', '2대'], ['빌라 20평 방2 거실1 3대요', '3대'], ['실외기 두 대 실내기 네 대', '4대 · 실외기 2대'], ['4대 실외기 1대 2층 실외기 1대', '4대 · 실외기 2대'],
  ['2대 넣어주세요', '2대'], ['3대요 얼마인가요', '3대'], ['6대 할인 가능해요?', '6대'], ['할부 되나요 5대요', '5대'], ['이사 전에 3대 해주세요', '3대'], ['신혼집 2대요', '2대'], ['3대임', '3대'],
  ['방 3개 다', '3대'], ['방 3개 전부요', '3대'], ['방이 셋이에요', '3대'], ['드레스룸 빼고 방 3개', '3대'], ['방 3개 (드레스룸 제외)', '3대'], ['안방1 작은방2', '3대'],
  ['거실이랑 안방 2대', '2대'], ['안방 거실 2대요', '2대'], ['거실 안방 작은방 3대', '3대'], ['두대요', '2대'], ['다섯대', '5대'], ['여섯대', '6대'], ['셋이요', '3대'],
  ['다섯이요', '5대'], ['네, 다섯 대요', '5대'], ['방 3개에 3대', '3대'], ['방 2개 2대', '2대'], ['5️⃣대', '5대'], ['아마도 4대', '약 4대'], ['대략적으로 4대', '약 4대'], ['4대 견적 대략적으로', '4대'],
  ...approx,
  ...asTyped.map((raw) => [raw, raw]),
]) assert.equal(uv(raw), want, `대수 '${raw}' → 카드 '${want}'`);
assert.equal(pu('33평'), null, '넓이만 적으면 대수를 다시 묻는다');
assert.equal(pu('84타입이요'), null, "타입(넓이)만 적으면 대수를 다시 묻는다 — 운영 챗봇은 '84대'");
// 남는 말 검사 — 이 말들은 허용 낱말로 짜 맞춰지지 않는다(대수 앞뒤 어디에 붙어도 상담)
for (const w of ['까지', '많아야', '안쪽', '이하', '미만', '빼', '뺄', '빼고', '알파', '몇', '고민', '아직', '바뀔', '중', '그중', '인', '명', '가족', '주', '개월', '베이',
  '포함', '아니', '당', '추가', '더', '하나', '일단', '적어도', '벽걸이', '스탠드', '사무실', '이전', '세대', 'max', '층수', 'each', '->',
  '철거', '고장', '했어요', '했는데', '됐는데', '되었는데', '받았는데', '세척', '청소', '분해', '수', '내', '현재', '우선']) {
  for (const raw of [`4대 ${w}`, `${w} 4대`, `4대${w}`]) assert.equal(pu(raw), raw, `'${raw}' — '${w}'는 허용 낱말이 아니다`);
}
assert.equal(pu('짜리 4대'), '짜리 4대', "'짜리'는 대수 바로 뒤('4대짜리'·'4실짜리')일 때만");
// 고른 브랜드와 다른 브랜드를 말하면 상담 — 삼성을 고르고 'LG로 4대'면 삼성 4실이 아니다. 같은 브랜드·'상담 후 결정'은 그 수
for (const [raw, 브랜드, want] of [['LG로 4대', '삼성', 'LG로 4대'], ['엘지 4대', '삼성', '엘지 4대'], ['휘센 4대', '삼성', '휘센 4대'], ['LG로 4대', 'LG', '4'],
  ['삼성 4대', 'LG', '삼성 4대'], ['무풍 4대', 'LG', '무풍 4대'], ['비스포크 4대', 'LG', '비스포크 4대'], ['삼성 4대', '삼성', '4'], ['LG로 4대', '상담 후 결정', '4']]) {
  assert.equal(pu(raw, { 분류: '설치', 공간: ctx.HOME_SPACE, 브랜드 }), want, `${브랜드} 고르고 '${raw}'`);
}
assert.equal(go({ ...home, 대수: ctx.unitValue(pu('LG로 4대', { 분류: '설치', ...home }), '대') }), 'install.place', "삼성 고르고 'LG로 4대' → 상담");
// 세척 흐름 — 세척·청소·분해와 고른 기종은 남는 말로 받는다(설치 흐름에서는 상담)
for (const [raw, 기종, want] of [['2대 세척해주세요', '벽걸이', '2'], ['벽걸이 2대', '벽걸이', '2'], ['분해 세척 3대요', '스탠드', '3'], ['스탠드 1대 벽걸이 2대', '벽걸이·스탠드', '스탠드 1대 벽걸이 2대'],
  ['스탠드 2대', '벽걸이', '스탠드 2대'], ['천장형 4대 청소', '천장형·시스템', '4']]) {
  assert.equal(pu(raw, { 분류: '세척', 기종 }), want, `세척(${기종}) '${raw}'`);
}
assert.match(chat, /const parsed = parseUnits\(raw, data\);/, '대수 칸은 지금까지 고른 값(브랜드·분류·기종)을 같이 넘긴다');
assert.match(chat, /toast\(\/\\d\/\.test\(raw\) \? '평수 말고 에어컨\(실내기\) 대수를 적어 주세요\. 예: 4' : '대수는 숫자로 적어 주세요\. 예: 2'\)/, '다시 물을 때 — 숫자를 적은 손님에게는 평수 말고 대수를');
assert.equal(pu('네'), null, "숫자도 우리말 대수도 없으면 다시 묻는다('네'는 대답)");
assert.equal(pu('3F 빌라'), null, '층(3F)만 적으면 대수를 다시 묻는다 — 운영 챗봇은 3실');
for (const raw of offered) assert.equal(go({ ...home, 대수: uv(raw) }), 'install.offer', `'${raw}' → 추천`);
for (const raw of ['33평 4대 정도', '4 정도', '7 이상', '모르겠어요', '4대 실외기 2대', '실내 4 실외 2', '실외기는 2대', ...approx.map(([raw]) => raw), ...asTyped]) assert.equal(go({ ...home, 대수: uv(raw) }), 'install.place', `'${raw}' → 상담`);
for (const id of ['install.units', 'clean.units']) assert.equal(ctx.nodes[id].input.max, 40, `${id}: 대수 칸 40자(위치 칸과 같게)`);
assert.equal(uv('벽걸이2 스탠드1'), '벽걸이2 스탠드1', "세척 대수 '벽걸이2 스탠드1' — 카드에 손님 말 그대로('1대' 아님)");
// 손님 말풍선은 입력 그대로 — 해석한 대수는 접수 카드(data)에만. 손님이 쓰지 않은 숫자를 손님 말로 보이지 않는다
assert.match(chat, /handler\(value, raw\);/, '입력 원문을 같이 넘긴다');
assert.match(chat, /data\[spec\.key\] = unitValue\(v, spec\.suffix\);\s*bubble\(raw, 'user'\);/, '말풍선 = 입력 그대로, 카드 = 해석한 값');
// '잘 모르겠어요' — 설치는 추천 없이 위치(상담)로, 세척은 지역으로. 숫자를 적으면 이 선택지는 닫힌다(goto 의 optionGroup)
const unsure = (id) => Array.from(ctx.nodes[id].options, (o) => [o.label, o.next, o.set.대수]);
assert.deepEqual(unsure('install.units'), [['잘 모르겠어요', 'install.place', '모름']]);
assert.deepEqual(unsure('clean.units'), [['잘 모르겠어요', 'clean.region', '모름']]);
assert.match(chat, /if \(optionGroup\) settleGroup\(optionGroup\);/, '입력으로 답하면 같이 뜬 선택지를 닫는다');
// 공간 — 빌라·오피스텔도 주거로. 위치 질문은 아파트(건물)명. 값은 lib 한 곳(챗봇이 불러 쓴다)
assert.match(chat, /import \{[^}]*\bCHAT_HOME_SPACE as HOME_SPACE\b[^}]*\} from '\.\.\/lib\/install-combos\.ts';/, '챗봇이 주거 값을 lib 에서 불러 쓴다');
assert.ok(!/const HOME_SPACE =/.test(chat), '챗봇 안에 주거 값을 따로 적지 않는다');
assert.match(ctx.nodes['install.place'].text({ 공간: ctx.HOME_SPACE }), /아파트\(건물\)명/);
// 상품에서 온 상담(?chat=install&model=…)은 추천을 건너뛴다
ctx.askedProduct = '무풍 1Way (AR60F)';
assert.equal(go(one), 'install.place', '상품에서 온 상담 → 추천 없이 상담');
ctx.askedProduct = '';
// 문의 제품은 그 문의에만 — 주소로 연 open 만 넘기고, 다른 길로 열거나 처음으로 가면 비운다
assert.match(chat, /function open\(startNode = 'home', product = ''\) \{[\s\S]{0,200}?askedProduct = product;/);
assert.match(chat, /function reset\(\) \{\s*data = \{\};\s*askedProduct = '';/);
assert.match(chat, /open\(TREE_START\[link\.tree\] \?\? 'home', link\.product\);/);
assert.equal(chat.match(/(?<!let )askedProduct = /g).length, 2, '문의 제품을 정하는 곳은 open·reset 둘뿐(선언 빼고)');
// 상품이 없는 설치 구성(상업·공공·1대·7대 이상)의 접수 카드에는 '상품 보고 바로 예약하기'를 달지 않는다
const nsp = (d) => ctx.noShopProduct({ 분류: '설치', 공간: ctx.HOME_SPACE, ...d });
for (const units of ['4대', '2대', '6대', '6대 이상', '모름', '약 4', '3~8대', '6대 · 실외기 2대', '실외기 1대']) assert.equal(nsp({ 대수: units }), false, `주거 ${units}: 쇼핑몰 링크 둔다`);
for (const units of ['1대', '7대', '7대 이상', '12대', '7~9대']) assert.equal(nsp({ 대수: units }), true, `주거 ${units}: 쇼핑몰 링크 숨김`);
assert.equal(nsp({ 공간: '상업공간·오피스', 대수: '4대' }), true, '상업 공간: 숨김');
assert.equal(nsp({ 공간: '관공서·공공시설', 대수: '4대' }), true, '공공시설: 숨김');
assert.equal(ctx.noShopProduct({ 분류: '세척', 대수: '1대' }), false, '세척·AS 카드는 그대로');
// 접수 카드 '상품 보고 바로 예약하기'가 여는 곳 — 늘 쇼핑몰 홈이던 것(2026-12-10 점검).
// 설치는 고른 브랜드·대수의 상품, 세척은 세척 상품(24), A/S 는 버튼 없음, 브랜드 '상담 후 결정'·대수가 안 정해지면 홈
const cta = (d) => ctx.shopCta(d);
const inst = { 분류: '설치', 공간: home.공간, 브랜드: '삼성' };
const shopHome = SITE_CONFIG.SHOP_URL;
assert.equal(SITE_CONFIG.SHOP_CLEAN_PATH, '/shop_view/?idx=24');
assert.equal(cta({ ...inst, 대수: '4대' }), shopHref(productPath(104)), '삼성 4대 → 삼성 4실 상품');
assert.equal(cta({ ...inst, 브랜드: 'LG', 대수: '2대' }), shopHref(productPath(202)), 'LG 2대 → LG 2실 상품');
for (const 대수 of ['모름', '약 4대', '3~5대', '6대 이상', '방마다 1대씩 4대']) assert.equal(cta({ ...inst, 대수 }), shopHome, `대수 '${대수}' → 쇼핑몰 홈`);
assert.equal(cta({ ...inst, 브랜드: '상담 후 결정', 대수: '4대' }), shopHome, '상담 후 결정 → 쇼핑몰 홈');
ctx.SITE_CONFIG.SHOP_INSTALL_COMBOS = { ...C, 삼성: holes.삼성 };   // 한 브랜드만 남아도 고르지 않았으면 홈
assert.equal(cta({ ...inst, 브랜드: '상담 후 결정', 대수: '4대' }), shopHome, '상담 후 결정 + 한 브랜드만 상품 → 쇼핑몰 홈');
assert.equal(cta({ ...inst, 대수: '4대' }), shopHome, '번호가 빈 구성 → 쇼핑몰 홈');
ctx.SITE_CONFIG.SHOP_INSTALL_COMBOS = C;
for (const d of [{ 공간: '상업공간·오피스', 대수: '4대' }, { 대수: '1대' }, { 대수: '7대' }]) assert.equal(cta({ ...inst, ...d }), '', `상품이 없는 설치 구성 ${JSON.stringify(d)} → 버튼 없음`);
assert.equal(cta({ 분류: '세척', 기종: '벽걸이', 대수: '2대' }), shopHref(SITE_CONFIG.SHOP_CLEAN_PATH), '세척 → 세척 상품');
assert.equal(cta({ 분류: '세척', 대수: '모름' }), shopHref(SITE_CONFIG.SHOP_CLEAN_PATH));
assert.equal(cta({ 분류: 'AS', 증상: '기타' }), '', 'A/S → 버튼 없음');
assert.equal(cta({}) + cta({ 분류: '기타', 대수: '4대' }), '', '설치·세척 밖 → 버튼 없음');
ctx.askedProduct = '무풍 1Way (AR60F)';
assert.equal(cta({ ...inst, 대수: '4대' }), shopHome, '상품 화면에서 온 상담(추천을 건너뜀) → 지금처럼 쇼핑몰 홈');
ctx.askedProduct = '';
ctx.SITE_CONFIG.SHOP_CLEAN_PATH = '';
assert.equal(cta({ 분류: '세척', 대수: '2대' }), '', '세척 상품 경로가 비면 버튼 없음');
ctx.SITE_CONFIG.SHOP_CLEAN_PATH = SITE_CONFIG.SHOP_CLEAN_PATH;
ctx.SITE_CONFIG.SHOP_URL = '';
assert.equal(cta({ ...inst, 대수: '4대' }) + cta({ 분류: '세척' }), '', '쇼핑몰 주소가 비면 버튼 없음');
ctx.SITE_CONFIG.SHOP_URL = SITE_CONFIG.SHOP_URL;
assert.match(chat, /const shop = shopCta\(data\);\s*if \(shop\) wrap\.appendChild\(ctaHref\('상품 보고 바로 예약하기', shop, 'ghost'\)\);/, '접수 카드 버튼은 shopCta 가 고른 곳으로');
// 말풍선이 가리키는 접수 버튼 이름 = 실제 버튼('카톡으로 접수하기') · 복사에 실패하면 실패라고 알린다
assert.ok(!chat.includes('이 내용으로 접수하기'), '없는 버튼 이름을 가리킨다');
assert.ok(ctx.COPY.as_general.includes('「카톡으로 접수하기」') && chat.includes("ctaButton('카톡으로 접수하기'"), '말풍선과 버튼 이름이 같다');
const kakaoClick = chat.slice(chat.indexOf("ctaButton('카톡으로 접수하기'"), chat.indexOf("window.open(KAKAO, '_blank', 'noopener');\n      });"));
assert.match(kakaoClick, /copyText\(text\)\.then\(\(ok\) => toast\(ok \? '복사되었습니다[^']*' : '복사에 실패했습니다[^']*'\)\)/, '카톡 접수: 복사 결과대로 알린다');

// ── 화면(--dist): 빌드된 사례 페이지가 규칙대로 그려졌는지 ──────────
// 카드 목록·순서 · 제목 · 배지·평형·'이 현장 실 수' · 7실 이상 줄 · 금액 0건 · 옛 문구 0건 · 자리(본문·사진·질문 뒤, 관련 안내 앞) · 쿠폰이 맨 끝
// · 당부 한 줄(견적 문의 줄 앞 1개, 카드 없으면 0개) · 브랜드·공간 표기가 규칙 값과 조금 다른 사례
let pages = 0, priced = 0, couponLast = 0;
const notes = { two: 0, rest: 0 };   // 당부 쿠폰 말 — 2실 사례(없음) · 나머지(있음)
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
    const more = /data-chat-tree="install"[^>]*>\s*<span[^>]*>7실 이상/.test(block);
    const asks = [...html.matchAll(/<p class="case-detail__ask"[^>]*>([^<]*)<\/p>/g)];
    const where = `cases/${id}`;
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
    // 금액 — 카드에는 적지 않는다(맨 끝 쿠폰 줄의 '최대 30만 원'은 쿠폰 안내라 뺀다). 옛 가격표의 기준·다배관 문장도 없어야 한다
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
    if (!coupon || !block.includes(`href="${coupon}" data-coupon="case"`)) fails.push(`${where}: 쿠폰 받기 링크(${coupon}, data-coupon="case")가 없다`);
    else if (!(iCoupon > iLast)) fails.push(`${where}: 쿠폰이 마지막 카드 뒤(맨 끝)에 있지 않다`);
    else couponLast++;
    // 당부 한 줄 — 요약 표 아래, 견적 문의 줄·본문 앞에 하나
    const wantAsk = caseNote(wantCards.find((r) => r.same)?.n, !!coupon);
    if (asks.length !== 1) fails.push(`${where}: 당부 한 줄 ${asks.length}개 (기대 1)`);
    else if (asks[0][1] !== wantAsk) fails.push(`${where}: 당부 한 줄이 다르다 — '${asks[0][1]}' (기대 '${wantAsk}')`);
    else if (!(asks[0].index > at('class="case-detail__specs') && at('class="case-detail__cta') > asks[0].index && at('class="case-detail__body') > asks[0].index)) fails.push(`${where}: 당부 한 줄이 요약 표 아래·견적 문의 줄 앞에 있지 않다`);
    // 당부의 쿠폰 말은 따로 한 번 더 — '이 현장 실 수'가 2실인 사례는 없이(2실 판매가가 시크릿 쿠폰 최소 주문 금액보다 낮다, 2026-12-10 대표),
    // 나머지는 그대로. 위 기대 문장도 caseNote 로 만들어서, 그 규칙이 틀어지면 여기서 잡는다. 맨 끝 쿠폰 줄은 2실 사례에도 그대로 있다(위)
    const two = wantCards.find((r) => r.same)?.n === MIN_ROOMS, ask = asks[0]?.[1] ?? '';
    if (two ? ask.includes('쿠폰') : !ask.includes('있고, 시크릿 쿠폰도 있습니다')) fails.push(`${where}: 당부 — ${two ? '2실 사례에 쿠폰 말이 있다' : "'시크릿 쿠폰도 있습니다'가 없다"} ('${ask}')`);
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
}

const scope = `규칙·값·챗봇 배선${pages ? ` — 사례 화면 ${pages}개 중 상품 카드 ${priced}개(당부 쿠폰 말: 2실 ${notes.two}개 없음 · 나머지 ${notes.rest}개 있음, 쿠폰 줄 맨 끝 ${couponLast}개)` : ''}`;
if (fails.length) {
  console.error(fails.slice(0, 30).map((f) => `  FAIL ${f}`).join('\n') + (fails.length > 30 ? `\n  … 외 ${fails.length - 30}건` : '') + `\n  (검사한 범위: ${scope})`);
  process.exit(1);
}
console.log(`install combos: ${scope} 통과`);
