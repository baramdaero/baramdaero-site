// 실 수별 설치 상품 회귀 검사 — src/lib/install-combos.ts(사례 가격표 줄 고르기·챗봇 추천)와 config.js SHOP_INSTALL_COMBOS.
// 실행: npm run test:chat (규칙 + 값) · npm run test:shop (빌드 뒤 --dist: 사례 화면이 규칙대로 그려졌는지까지)
// 상품 번호(idx)가 빈 구성은 화면에서 조용히 빠지므로 여기서 실패로 잡는다.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { SITE_CONFIG, shopHref } from '../src/config.js';

const lib = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync(new URL('../src/lib/install-combos.ts', import.meta.url), 'utf8'))));
const { caseRows, chatOffers, won, productPath, MIN_ROOMS, MAX_ROOMS } = lib;

// ── 규칙: 가짜 값으로 ─────────────────────────────────────────
// 1·7·8실 값도 넣어 둔다 — 범위(2~6) 밖을 값이 없어서가 아니라 규칙이 막는지 본다
const full = (base) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, { idx: base + n, price: n * 1_000_000 }]));
const C = { 삼성: full(100), LG: full(200) };
const rows = (brand, units, space = '아파트', type = '설치', combos = C) => {
  const r = caseRows(combos, { type, brand, space, units });
  return { ns: r.rows.map((x) => x.n), same: r.rows.filter((x) => x.same).map((x) => x.n), more: r.more, idx: r.rows.map((x) => x.idx) };
};
// 대수 2·4·6·7, 브랜드 삼성·LG·기타
assert.deepEqual(rows('삼성', 2), { ns: [2, 3, 4, 5], same: [2], more: false, idx: [102, 103, 104, 105] }, '2대 사례는 2실을 더한다');
assert.deepEqual(rows('삼성', 4), { ns: [3, 4, 5], same: [4], more: false, idx: [103, 104, 105] });
assert.deepEqual(rows('LG', 6), { ns: [3, 4, 5, 6], same: [6], more: false, idx: [203, 204, 205, 206] }, '6대 사례는 6실을 더한다');
assert.deepEqual(rows('LG', 7), { ns: [3, 4, 5, 6], same: [], more: true, idx: [203, 204, 205, 206] }, '7대 이상은 6실까지 + 견적 문의');
assert.deepEqual(rows('삼성', 19).more, true);
assert.deepEqual(rows('LG', 1), { ns: [3, 4, 5], same: [], more: false, idx: [203, 204, 205] }, '1대 사례는 같은 구성 표시 없이 3·4·5실');
assert.deepEqual(rows('캐리어', 4).ns, [], '삼성·LG 밖 브랜드는 가격표가 없다');
assert.deepEqual(rows('기타', 7), { ns: [], same: [], more: false, idx: [] }, '가격표가 없으면 견적 문의 줄도 없다');
assert.deepEqual(rows('삼성', 4, '상가').ns, [], '상업공간 사례는 가격표가 없다');
assert.deepEqual(rows('삼성', 4, '공장').ns, []);
assert.deepEqual(rows('LG', 4, '오피스텔').ns, [3, 4, 5]);
assert.deepEqual(rows('삼성', 4, '아파트', '세척').ns, [], '세척 사례는 가격표가 없다');
// 상품 번호·판매가가 빈 구성은 줄을 그리지 않는다(죽은 링크 금지)
const holes = { 삼성: { ...full(100), 4: { idx: null, price: 5_480_000 }, 5: { idx: 105, price: 0 } } };
assert.deepEqual(rows('삼성', 4, '아파트', '설치', holes), { ns: [3], same: [], more: false, idx: [103] }, '번호·값이 빈 줄이 그려진다');
assert.deepEqual(rows('삼성', 4, '아파트', '설치', { 삼성: { 4: { idx: 1.5, price: 1 } } }).ns, [], '정수가 아닌 번호가 통과한다');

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
// 챗봇 주거 선택지의 네 곳 = 사례 가격표를 다는 공간(오피스텔 사례에는 가격표가 붙는데 챗봇 선택지에 없던 것, 2026-12-10 점검)
for (const s of home.공간.split('·')) assert.deepEqual(rows('삼성', 4, s).ns, [3, 4, 5], `챗봇 주거 '${s}': 사례 가격표 공간이 아니다`);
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
    if (!(Number.isInteger(idx) && idx > 0)) fails.push(`${brand} ${n}실: 상품 번호가 비었다 — 사례 가격표·챗봇 추천에서 이 줄이 빠진다`);
    // 화면 확인용 임시 번호(900번대)로 병합되지 않게. ponytail: 실제 상품 번호가 900번대에 이르면 임시 범위를 옮긴다
    else if (idx >= 900 && idx < 1000) fails.push(`${brand} ${n}실: 상품 번호 ${idx} 는 화면 확인용 임시 번호(900번대)다 — 실제 상품 번호로`);
    else if (seen.has(idx)) fails.push(`${brand} ${n}실: 상품 번호 ${idx} 가 ${seen.get(idx)} 과 같다 — 붙여 넣기 실수인지 확인(한 상품을 옵션으로 나눠 팔면 이 검사를 고친다)`);
    else seen.set(idx, `${brand} ${n}실`);
    if (!(Number.isInteger(price) && price > 0)) fails.push(`${brand} ${n}실: 판매가가 비었다`);
    else if (price <= prev) fails.push(`${brand} ${n}실: 판매가 ${won(price)} 가 한 실 적은 구성(${won(prev)})보다 높지 않다 — 자릿수를 확인`);
    prev = price || prev;
  }
}
// 회원 쿠폰 안내도 경로·문구가 비면 화면에서 조용히 빠진다 — 여기서 잡는다
if (!SITE_CONFIG.SECRET_COUPON_PATH?.startsWith('/') || !SITE_CONFIG.SECRET_COUPON_TEXT) fails.push('회원 쿠폰 안내: SECRET_COUPON_PATH·SECRET_COUPON_TEXT 가 비었다 — 사례 가격표 아래 쿠폰 받기가 빠진다');
// 챗봇 배선 — 상태 머신 정의를 그대로 돌려(check-commercial.mjs 와 같은 방식) 대수 다음 분기와 추천 화면을 실제로 부른다
const chat = readFileSync(new URL('../src/components/Chatbot.astro', import.meta.url), 'utf8');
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

// 대수 — 실내기만 센다. 확정 대수(숫자만)는 숫자 하나일 때뿐, '이상'·범위·모름·실외기 2대 이상은 상담으로(2026-12-10 챗봇 경로 점검)
const pu = ctx.parseUnits;
assert.equal(ctx.nodes['install.units'].text, '실내기(천장 에어컨) 몇 대인가요?');
for (const [raw, want] of [['4', '4'], ['4대', '4'], ['6대 이상', '6대 이상'], ['6대이상', '6대 이상'], ['7대 넘어요', '7대 이상'],
  ['실내기 4대 + 실외기 1대', '4'], ['실내기 6대 실외기 2대', '6대 · 실외기 2대'], ['실외기 2대', '실외기 2대'], ['실외기2대 실내기5대', '5대 · 실외기 2대'],
  ['잘 모름', '모름'], ['모르겠어요', '모름'], ['몰라요', '모름'], ['약 20대', '약 20'], ['10~20대', '10~20'], ['없음', null], ['0', null]]) {
  assert.equal(pu(raw), want, `대수 '${raw}'`);
}
for (const units of ['6대 이상', '모름', '6대 · 실외기 2대', '실외기 2대', '약 4', '3~5대']) assert.equal(go({ ...home, 대수: units }), 'install.place', `대수 '${units}' → 상담`);
// 숫자가 둘인 답 — '33평 4대'가 '4~33대' 범위로 바뀌어 추천을 건너뛰던 것(2026-12-10 운영 점검). 넓이(평·㎡)·층처럼 다른 단위가 붙은 수는 대수가 아니다.
// '대'가 붙은 수가 하나면 그 수, '총 N대'는 N, 방 이름별 수만 있으면 더한다. 진짜 범위·'이상'·모름·실외기 2대 이상은 그대로 상담으로.
// 그래도 하나로 못 읽으면 손님 말 그대로 카드에 남긴다(지어낸 범위 대신)
// 대수와 방별 수가 섞이면(같은 날 추가 점검) 합이 같을 때('4대 (거실1 방3)')와 '+'로 바로 이어질 때('3대 + 거실 1대' → 4)만 읽는다.
// 그 밖('3대 거실1대' — 3인지 4인지)·소수('4.5')·수를 못 읽은 방 이름('거실 하나 방 3개')은 손님 말 그대로 — 틀린 상품 대신 상담.
// '거실 포함'·'거실 빼고'는 방 수가 아니라 대수를 꾸미는 말이라 읽는다(운영 중인 챗봇도 '4대 (거실 포함)'을 4로 읽는다)
const uv = (raw) => ctx.unitValue(pu(raw), '대');   // 입력 → 접수 카드·분기 값(입력칸 단위 '대')
const asTyped = ['3대 거실1대', '3대 거실 하나', '3대 (거실1+방1)', '4대 + 거실1 방3', '거실 하나 방 3개', '4.5', '4.5대'];
for (const [raw, want] of [
  ['33평 4대', '4대'], ['24평 3대', '3대'], ['5대(34평)', '5대'], ['33평형 4대', '4대'], ['84㎡ 3대', '3대'], ['84m2 3대', '3대'], ['30평대 4대', '4대'], ['2층 4대', '4대'],
  ['4대 (거실1 방3)', '4대'], ['거실1 방3', '4대'], ['거실 1대 방 3대', '4대'], ['거실1 안방1 작은방2', '4대'], ['총 4대', '4대'], ['거실1 방3 총 4대', '4대'],
  ['3대 + 거실 1대', '4대'], ['거실 1대 + 3대', '4대'], ['4대 (거실1+방3)', '4대'], ['4방향 3대', '3대'], ['84.5㎡ 3대', '3대'], ['4대 (거실 포함)', '4대'], ['거실은 빼고 3대', '3대'],
  ['4', '4대'], ['33평 4대 정도', '약 4대'], ['33평 6대 이상', '6대 이상'], ['33평 3~5대', '3~5대'], ['3-5대', '3~5대'], ['3~5대', '3~5대'],
  ['4대 실외기 2대', '4대 · 실외기 2대'], ['방마다 1대씩 4대', '방마다 1대씩 4대'], ['모르겠어요', '모름'], ...asTyped.map((raw) => [raw, raw]),
]) assert.equal(uv(raw), want, `대수 '${raw}' → 카드 '${want}'`);
assert.equal(pu('33평'), null, '넓이만 적으면 대수를 다시 묻는다');
assert.equal(pu('거실 하나 방 셋'), null, '숫자가 하나도 없으면 다시 묻는다');
for (const raw of ['33평 4대', '24평 3대', '4대 (거실1 방3)', '거실1 방3', '5대(34평)', '총 4대', '3대 + 거실 1대', '4대 (거실1+방3)', '4방향 3대', '4대 (거실 포함)']) assert.equal(go({ ...home, 대수: uv(raw) }), 'install.offer', `'${raw}' → 추천`);
for (const raw of ['3-5대', '6대 이상', '모르겠어요', '4대 실외기 2대', '방마다 1대씩 4대', ...asTyped]) assert.equal(go({ ...home, 대수: uv(raw) }), 'install.place', `'${raw}' → 상담`);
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
let pages = 0, priced = 0;
if (process.argv.includes('--dist')) {
  const dir = new URL('../dist/cases/', import.meta.url);
  assert.ok(existsSync(dir), 'dist/cases 가 없다 — 먼저 npm run build');
  const spec = (html, k) => html.match(new RegExp(`<dt[^>]*>${k}</dt>\\s*<dd[^>]*>([^<]*)</dd>`))?.[1];
  for (const id of readdirSync(dir)) {
    const file = new URL(`${encodeURIComponent(id)}/index.html`, dir);
    if (!existsSync(file)) continue;
    const html = readFileSync(file, 'utf8');
    if (!html.includes('case-detail__specs')) continue;   // 단지·지역 목록 화면
    pages++;
    const units = Number(spec(html, '대수')?.replace('대', ''));
    const want = caseRows(SITE_CONFIG.SHOP_INSTALL_COMBOS, { type: spec(html, '작업'), brand: spec(html, '브랜드'), space: spec(html, '공간'), units });
    const wantHrefs = want.rows.map((r) => shopHref(productPath(r.idx))).filter(Boolean);
    const block = html.match(/<section[^>]*class="case-price[^"]*"[\s\S]*?<\/section>/)?.[0] ?? '';
    const hrefs = [...block.matchAll(/<a[^>]*class="case-price__row[^"]*"[^>]*href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    const sameN = (block.match(/이 사례와 실내기 대수가 같아요/g) ?? []).length;
    const wantSame = want.rows.some((r) => r.same) && wantHrefs.length ? 1 : 0;
    const more = /data-chat-tree="install"[^>]*>\s*<span[^>]*>7실 이상/.test(block);
    if (hrefs.join() !== wantHrefs.join()) fails.push(`cases/${id}: 가격 줄 ${hrefs.length}개 (기대 ${wantHrefs.length}개 ${wantHrefs.join(' ')})`);
    if (sameN !== wantSame) fails.push(`cases/${id}: '이 사례와 실내기 대수가 같아요' ${sameN}개 (기대 ${wantSame})`);
    if (more !== (want.more && wantHrefs.length > 0)) fails.push(`cases/${id}: '7실 이상' 줄 ${more ? '있음' : '없음'} (대수 ${units})`);
    if (wantHrefs.length) {
      priced++;
      if (!block.includes('단배관 기준 · VAT·기본 설치 포함')) fails.push(`cases/${id}: 표 위 기준(단배관·VAT·기본 설치)이 없다`);
      const coupon = shopHref(SITE_CONFIG.SECRET_COUPON_PATH);
      if (!coupon || !block.includes(`href="${coupon}" data-coupon="case"`)) fails.push(`cases/${id}: 쿠폰 받기 링크(${coupon}, data-coupon="case")가 없다`);
    }
  }
  assert.ok(pages > 0, 'dist 에 사례 상세 화면이 없다');
}

const scope = `규칙·값·챗봇 배선${pages ? ` — 사례 화면 ${pages}개 중 가격표 ${priced}개` : ''}`;
if (fails.length) {
  console.error(fails.slice(0, 30).map((f) => `  FAIL ${f}`).join('\n') + (fails.length > 30 ? `\n  … 외 ${fails.length - 30}건` : '') + `\n  (검사한 범위: ${scope})`);
  process.exit(1);
}
console.log(`install combos: ${scope} 통과`);
