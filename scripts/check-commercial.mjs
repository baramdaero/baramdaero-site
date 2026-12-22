// 실행: npm run build && node scripts/check-commercial.mjs
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import { SITE_CONFIG, shopHref } from '../src/config.js';

const chat = readFileSync('src/components/Chatbot.astro', 'utf8');
const start = chat.indexOf('  const L =');
const end = chat.indexOf('  /* ---------- 렌더 프리미티브');
assert.ok(start > 0 && end > start);
// 주거·브랜드 미정 선택지 값은 lib/install-combos.ts 한 곳 — 챗봇이 불러 쓴다
const { CHAT_HOME_SPACE: HOME, ANY_BRAND } = await import('data:text/javascript,' + encodeURIComponent(
  stripTypeScriptTypes(readFileSync('src/lib/install-combos.ts', 'utf8'))));
const context = { SITE_CONFIG: { BRANDS_INSTALL: ['테스트 브랜드'], WELCOME_MESSAGE: '', CLEAN_PRICES: [] }, shopHref: () => '', HOME_SPACE: HOME, ANY_BRAND };   // 쇼핑몰 주소 없음
vm.runInNewContext(stripTypeScriptTypes(chat.slice(start, end)) + '\nglobalThis.nodes = NODES; globalThis.parseUnits = parseUnits;', context);
const nodes = context.nodes;
const spaces = nodes['install.space'].options;
assert.deepEqual(Array.from(spaces, (o) => o.label), ['아파트·빌라·주택·오피스텔', '상업공간·오피스', '관공서·공공시설']);
for (const option of spaces) {
  const data = { ...option.set };
  // 상업 공간·공공시설은 바로 견적 접수로 — 구분은 '상업용 설치', 고른 공간이 내용에 남는다(2026-12-22 대표: 상업용만 견적으로)
  assert.equal(option.next, data.공간 === HOME ? 'install.brand' : 'install.quote');
  assert.ok(nodes[option.next], `${option.label}: next node exists`);
  if (data.공간 === HOME) continue;
  const quotes = Array.from(nodes['install.quote'].options(data)).filter((o) => o.quote);
  assert.equal(quotes.length, 1, `${option.label}: 견적 접수 버튼 하나`);
  assert.equal(quotes[0].quote.kind, '상업용 설치');
  assert.ok(JSON.stringify(quotes[0].quote).includes(data.공간), `${option.label}: 고른 공간이 접수 내용으로 넘어간다`);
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
// A/S 정책 문장 — 상업용 페이지와 챗봇 A/S 트리가 같은 말을 해야 한다
assert.match(page, /바람대로에서 시공·관리를 받은 고객의 A\/S 안내/);
assert.ok(nodes['as.q1'].options.some((o) => o.next === 'as.nonclient'));
assert.match(nodes['as.nonclient'].text, /A\/S는 바람대로 시공·관리 고객 대상/);
// 본문 버튼 — 설치·정기 관리는 /quote/, 매장·사무실 세척은 세척 상품. 모두 링크라 스크립트가 없어도 된다. 채팅을 여는 버튼은 없다
const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
assert.ok(main.length > 1000, '<main> 을 찾는다');
assert.doesNotMatch(main, /data-chat-tree/);
const links = Array.from(main.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g), (m) => [m[1], m[2].replace(/<[^>]+>/g, '').trim()]);
const clean = shopHref(SITE_CONFIG.SHOP_CLEAN_PATH) || '/quote/';
assert.ok(links.filter(([h, t]) => h === '/quote/' && t.startsWith('상업용 견적 접수')).length >= 2, '상업용 견적 접수 — 맨 위와 맨 아래');
assert.ok(links.filter(([h, t]) => h === clean && t.startsWith('매장·사무실 세척 예약하기')).length >= 1, '매장·사무실 세척 예약하기');
console.log('commercial regression: 3 space routes (2 to /quote/), units parser, 3 image assets/alts and no duplicate overlay, rendered links passed');
