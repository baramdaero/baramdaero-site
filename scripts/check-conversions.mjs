// 전환 측정 회귀 검사 — Base.astro 의 클릭 수집을 가짜 DOM 으로 실제 돌리고, 접수 전환(quote_submit)이 성공한 접수에만 한 번 세어지는지 본다.
// 카카오톡 채팅과 챗봇 접수는 없앴다(2026-12-22 대표) — kakao_open·chat_intake 는 더 세지 않고, 화면에도 카카오로 가는 곳이 없다.
// 실행: npm run test:conv
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { SITE_CONFIG } from '../src/config.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const base = read('src/layouts/Base.astro');
const body = base.match(/<script is:inline define:vars=\{\{ gaId:[^\n]*>\n([\s\S]*?)<\/script>/)?.[1];
assert.ok(body, 'Base.astro 의 GA 스크립트를 찾지 못했다');

const PHONE = SITE_CONFIG.PHONE.replace(/\D/g, ''); // 번호는 config.js 한 곳에서만 읽는다
function boot(hostname) {
  const events = [];
  let listener = null;
  let capture = null;
  const window = {};
  const document = {
    createElement: () => ({}),
    head: { appendChild() {} },
    addEventListener: (type, fn, opt) => { assert.equal(type, 'click'); listener = fn; capture = opt; },
  };
  new Function('window', 'document', 'location', 'gaId', 'phone', 'dataLayer', `var gtag; ${body.replace('window.gtag = function', 'gtag = window.gtag = function')}`)(
    window, document, { hostname }, 'G-TEST', PHONE, (window.dataLayer = []),
  );
  if (window.gtag) {
    const real = window.gtag;
    window.gtag = (...a) => { if (a[0] === 'event') events.push(a); return real(...a); };
  }
  return { window, listener, capture, events, data: window.dataLayer };
}
const el = ({ href = '', chat = false, coupon = null }) => {
  const node = {
    getAttribute: (k) => (k === 'href' ? href : k === 'data-coupon' ? coupon : null),
    hasAttribute: (k) => k === 'data-coupon' && coupon !== null,
    closest: (s) => (s === 'a,button' ? node : s === '[data-chat-root]' && chat ? {} : null),
  };
  return node;
};

const off = boot('localhost');
assert.equal(off.listener, null, '운영 주소가 아니면 수집하지 않는다');

const on = boot('baramdaero.com');
assert.equal(on.capture, true, '버튼의 stopPropagation 에 막히지 않게 캡처로 듣는다');
const fire = (opts) => {
  const before = on.data.length;
  on.listener({ target: el(opts) });
  return on.data.slice(before).map((a) => [...a]);
};
const one = (opts, name, where) => {
  const got = fire(opts);
  assert.equal(got.length, 1, JSON.stringify(opts));
  assert.deepEqual(got[0], ['event', name, { cta_location: where, transport_type: 'beacon' }]);
};
one({ href: `tel:${SITE_CONFIG.PHONE}` }, 'phone_click', 'page');
one({ href: `tel:${PHONE}`, chat: true }, 'phone_click', 'chatbot');
for (const where of ['topbar-1', 'topbar-2', 'ticket']) one({ href: 'https://shop.baramdaero.com/couponpack', coupon: where }, 'coupon_click', where);
// 맨 위 띠는 줄마다 제 링크와 번호를 갖고(넘어가도 번호가 바뀌지 않는다), 오른쪽 아래 티켓은 ticket 으로 센다. 둘 다 모든 화면의 틀(Base.astro)에 한 번씩 있다
const bar = read('src/components/CouponBar.astro'), ticket = read('src/components/CouponTicket.astro');
const links = (src) => [...src.matchAll(/<a [\s\S]*?<\/a>/g)].map((m) => m[0]);
assert.match(bar, /SITE_CONFIG\.COUPON_SLIDES\.map\(\(\{[^}]*\}, i\) => \{[\s\S]*?n: i \+ 1,[\s\S]*?href: shopHref\(SITE_CONFIG\[to\]\)/, '띠 줄의 번호와 갈 곳은 config 순서대로');
assert.equal(links(bar).length, 1, '띠 줄은 한 틀로만 그린다');
assert.match(links(bar)[0], /href=\{href\} data-coupon=\{`topbar-\$\{n\}`\}/, '띠 줄마다 data-coupon(topbar-번호)');
assert.equal(links(ticket).length, 1, '티켓 링크는 하나');
assert.match(links(ticket)[0], /href=\{href\} data-coupon="ticket"/, '티켓에 data-coupon');
for (const src of [bar, ticket]) assert.doesNotMatch(src, /(set|remove)Attribute\('data-coupon'|dataset\.coupon/, '번호를 스크립트가 바꾸지 않는다');
for (const tag of ['<CouponBar />', '<CouponTicket />']) assert.equal(base.split(tag).length, 2, `Base.astro 에 ${tag} 한 번`);
// 번호마다 가는 곳 — to 가 틀리면 그 줄이 화면에서 조용히 빠진다
assert.deepEqual(SITE_CONFIG.COUPON_SLIDES.map((s) => SITE_CONFIG[s.to]), ['/couponpack', '/secretcoupon#clean-guide'], 'topbar-1 은 쿠폰팩, topbar-2 는 세척 절차');
assert.equal(fire({ href: 'tel:15883366', chat: true }).length, 0, '제조사 서비스센터 번호는 회사 전화가 아니다');
assert.equal(fire({ href: 'https://shop.baramdaero.com/' }).length, 0);
assert.equal(fire({}).length, 0);
assert.doesNotThrow(() => on.listener({ target: {} }), 'closest 가 없는 대상');

// 카카오톡으로 여는 곳·옛 이벤트가 소스 어디에도 없다(처리방침의 수탁자 이름은 링크가 아니라 글자)
const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((f) => /\.(astro|ts|js|json)$/.test(f) && !f.startsWith('legacy'));
for (const f of files) assert.doesNotMatch(read(`src/${f}`), /pf\.kakao\.com|KAKAO_CHANNEL|data-kakao|kakao_open|chat_intake/, `src/${f}: 없앤 카카오톡 채팅·접수 이벤트`);

// 접수 전환 — /quote/ 에서 서버가 접수했다고 답한 때(r.ok) 한 번, 구분만 보낸다(이름·연락처·내용은 보내지 않는다)
const quote = read('src/pages/quote/index.astro');
assert.equal(quote.match(/'quote_submit'/g).length, 1);
assert.match(quote, /if \(r\.ok\) \{\s*(?:\/\/[^\n]*\s*)*\(window as any\)\.gtag\?\.\('event', 'quote_submit', \{ inquiry_type: v\.kind \}\);/);

console.log(`conversions: 통과 — 전화·쿠폰(띠 두 줄·티켓) 판정, 다른 번호 제외, 운영 주소 한정, 접수 전환은 성공했을 때 구분만, 카카오 0곳(소스 ${files.length}개)`);
