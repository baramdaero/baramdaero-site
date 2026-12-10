// 실행: npm run build && node scripts/check-commercial.mjs
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const chat = readFileSync('src/components/Chatbot.astro', 'utf8');
const start = chat.indexOf('  const L =');
const end = chat.indexOf('  /* ---------- 렌더 프리미티브');
assert.ok(start > 0 && end > start);
// 주거 선택지 값은 lib/install-combos.ts 한 곳 — 챗봇이 HOME_SPACE 로 불러 쓴다
const { CHAT_HOME_SPACE: HOME } = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync('src/lib/install-combos.ts', 'utf8'))));
const context = { SITE_CONFIG: { BRANDS_INSTALL: ['테스트 브랜드'], WELCOME_MESSAGE: '' }, shopHref: () => '', HOME_SPACE: HOME };   // 쇼핑몰 주소 없음 = 추천의 쿠폰 칩이 빠진 상태
vm.runInNewContext(stripTypeScriptTypes(chat.slice(start, end)) + '\nglobalThis.nodes = NODES; globalThis.parseUnits = parseUnits;', context);
const nodes = context.nodes;
const spaces = nodes['install.space'].options;
assert.deepEqual(Array.from(spaces, (o) => o.label), ['아파트·빌라·주택·오피스텔', '상업공간·오피스', '관공서·공공시설']);
for (const option of spaces) {
  const data = { ...option.set };
  const next = nodes['install.place'].input.next(data);
  assert.equal(next, data.공간 === HOME ? 'install.live' : 'install.operating');
  assert.ok(nodes[next], `${option.label}: next node exists`);
  assert.match(nodes['install.place'].text(data), data.공간 === HOME ? /아파트\(건물\)명/ : /건물명/);
}
// 대수 입력 — 정확한 대수를 모르는 표현을 받아야 한다 (숫자만 받으면 '약 20대'에서 멈춘다)
const parseUnits = context.parseUnits;
assert.equal(parseUnits('2'), '2');
assert.equal(parseUnits('20대'), '20');
assert.equal(parseUnits('약 20대'), '약 20');
assert.equal(parseUnits('20대쯤'), '약 20');
assert.equal(parseUnits('20여대'), '약 20');
assert.equal(parseUnits('10~20대'), '10~20대');   // 범위는 손님 말 그대로(지어낸 범위 대신, 2026-12-10)
assert.equal(parseUnits('없음'), null);
assert.equal(parseUnits('0'), null);

assert.deepEqual(Array.from(nodes['install.operating'].options, (o) => o.set.운영상태), ['운영 중', '개업·입주 준비 중', '공사 중']);
for (const option of nodes['install.operating'].options) assert.equal(option.next, 'install.end');

const registry = JSON.parse(readFileSync('src/content/site/image-slots.json', 'utf8'));
for (const id of ['home-service-install', 'commercial-building', 'commercial-cafe']) {
  const entry = registry.slots[id];
  assert.ok(entry.alt.trim());
  assert.doesNotMatch(entry.alt, /AI/);
  assert.ok(statSync(`public${entry.src}`).size < 200_000, `${id}: web image under 200kB`);
}

const page = readFileSync('dist/commercial/index.html', 'utf8');
const home = readFileSync('dist/index.html', 'utf8');
assert.match(home, /id="commercial"/);
assert.match(home, /home-service-install\.webp/);
assert.match(page, /<link rel="canonical" href="https:\/\/baramdaero.com\/commercial\/"/);
assert.doesNotMatch(page, /AI로 만든 공간 예시입니다/);
assert.doesNotMatch(home, /AI로 만든 공간 예시입니다/);
assert.match(page, /매장·상가/);
assert.match(page, /대형빌딩/);
// AS 정책 문장 — 상업용 페이지와 챗봇 AS 트리가 같은 말을 해야 한다
assert.match(page, /바람대로에서 시공·관리를 받은 고객의 AS 안내/);
assert.ok(nodes['as.q1'].options.some((o) => o.next === 'as.nonclient'));
assert.match(nodes['as.nonclient'].text, /AS는 바람대로 시공·관리 고객 대상/);
for (const tree of ['install', 'clean', 'as']) {
  const buttons = Array.from(page.matchAll(/<button\b[^>]*>/g), (m) => m[0]).filter((b) => b.includes(`data-chat-tree="${tree}"`));
  assert.ok(buttons.length > 0, `${tree}: entry exists`);
  assert.ok(buttons.every((b) => /\bdisabled\b/.test(b) && /aria-describedby="chat-unavailable"/.test(b)), `${tree}: no-JS fallback preserved`);
}
console.log('commercial regression: 3 space routes, units parser, 3 operating states, 3 image assets/alts and no duplicate overlay, rendered links and CTA fallbacks passed');
