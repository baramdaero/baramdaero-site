/**
 * 쇼핑몰 링크 회귀 검사 — 죽은 링크 금지, 오른쪽 위에는 하나만.
 *
 *   npm run test:shop     (빌드까지 같이 돈다 — dist 가 낡으면 검사가 거짓 초록이 된다)
 *
 * config.js 의 지금 값에 맞춰 dist 를 본다.
 *   SHOP_URL 이 비었으면: '가격'은 /faq/ 의 '비용' 묶음, 오른쪽 위는 견적·A/S 접수(/quote/), '로그인'은 어디에도 없다.
 *   SHOP_URL 이 있으면: 헤더의 '스토어'와 푸터의 '바람대로 스토어'는 쇼핑몰 주소, 오른쪽 위는 '로그인' 하나(견적·A/S 접수 버튼 없음), 푸터에도 '로그인' 하나.
 *     '로그인'에는 referrerpolicy="unsafe-url"(쇼핑몰이 돌아올 화면을 리퍼러로 알아 간다).
 *   SHOP_MYPAGE_PATH 까지 있으면: 로그인한 방문자용 '마이페이지'가 같은 자리에 하나씩 더 있고(쇼핑몰 마이페이지 주소, 기본 숨김 클래스),
 *     '로그인'에는 data-shop-login(로그인한 방문자에겐 숨김)이 붙고, 화면마다 로그인 표시 스크립트(src/scripts/shop-session.js)가
 *     <header> 앞에 원본과 같은 본문으로 한 번, 숨기고 보이는 CSS 규칙이 빌드 CSS 에 있다.
 *     마이페이지 경로가 비면 위 셋(표시·스크립트·숨김)이 모두 없어야 한다 — 로그인한 방문자에게 로그인이 사라지지 않게.
 *   장바구니·검색 경로(SHOP_CART_PATH·SHOP_SEARCH_PATH)까지 있으면(2026-11-10): 로그인한 방문자용 도구가 마이페이지 옆에 — 장바구니는 쇼핑몰 장바구니로 가는 아이콘 링크 하나(기본 숨김 클래스·이름표),
 *     돋보기는 단추 하나(hidden 으로 시작) + 헤더 아래 검색 줄이 쇼핑몰 검색 폼(GET {쇼핑몰}/search, 입력 이름 keyword) 하나. 경로가 비거나 마이페이지가 없으면 둘 다 없어야 한다.
 *   끝 밴드(CtaBand, 2026-12-22 대표: 채팅 접수·견적 문의를 없애고 직접 결제로): 화면마다 주 버튼이 갈 곳이 정해져 있다(BAND). 버튼은 둘까지, 글 속 링크까지 모두 설치 상품·세척 상품·/quote/ 셋 중 하나로만 간다.
 *     쇼핑몰 경로가 비면 /quote/ 로 대신한다. 사례 상세의 밴드는 작업·공간에 따라 달라 check-install-combos.mjs --dist 가 본다.
 *   스크립트 동작은 check-shop-session.mjs, 쇼핑몰 쪽 초안은 check-shop-bridge.mjs.
 */
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { SITE_CONFIG, shopHref } from '../src/config.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** 헤더가 화면에 인라인으로 넣는 본문 — SiteHeader.astro 의 주석 줄 제거와 같은 규칙 */
const SESSION_JS = (await readFile(path.join(ROOT, 'src/scripts/shop-session.js'), 'utf8')).replace(/^\s*\/\/.*\n/gm, '');

async function walk(dir, acc = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '3d') await walk(p, acc); }   // 3d/ 는 외부 뷰어 정적 사본
    else if (e.name.endsWith('.html')) acc.push([path.relative(ROOT, p), await readFile(p, 'utf8')]);
  }
  return acc;
}

/** 블록 안의 <a> 를 { href, text, … } 로 */
const anchors = (html) => Array.from(html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g), (m) => ({
  href: (m[1].match(/\bhref="([^"]*)"/) ?? [])[1],
  text: m[2].replace(/<[^>]+>/g, '').trim(),
  reviewWash: m[2].includes('src="/media/guide/review-wash.webp"'),
  cls: ((m[1].match(/\bclass="([^"]*)"/) ?? [])[1] ?? '').split(/\s+/),
  label: (m[1].match(/\baria-label="([^"]*)"/) ?? [])[1],            // 아이콘 링크의 접근성 이름
  login: /\bdata-shop-login\b/.test(m[1]),                          // 로그인 링크 표시(로그인한 방문자에겐 숨김)
  unsafe: /\breferrerpolicy="unsafe-url"/.test(m[1]),                // 쇼핑몰이 돌아올 화면을 알아 가는 리퍼러
}));
const block = (html, tag, cls) => (html.match(new RegExp(`<${tag} class="${cls}[\\s\\S]*?</${tag}>`)) ?? [''])[0];

function check(file, html, cfg) {
  const fails = [];
  const header = block(html, 'header', 'bd-header');
  if (!header) return fails;   // 공용 틀을 안 쓰는 화면
  const shop = cfg.SHOP_URL.replace(/\/+$/, '');
  const login = shop && cfg.SHOP_LOGIN_PATH ? shop + cfg.SHOP_LOGIN_PATH : '';
  const priceHref = cfg.SHOP_URL || '/faq/#cat-비용', storeText = { 헤더: '스토어', 푸터: '바람대로 스토어' };   // 쇼핑몰로 가면 글자도 '스토어'(처음엔 '예약·구매', 2026-11-17 변경)
  const mypage = login && cfg.SHOP_MYPAGE_PATH ? shop + cfg.SHOP_MYPAGE_PATH : '';
  const cart = mypage && cfg.SHOP_CART_PATH ? shop + cfg.SHOP_CART_PATH : '';        // 도구는 로그인 표시 장치(마이페이지)가 있을 때만
  const search = mypage && cfg.SHOP_SEARCH_PATH ? shop + cfg.SHOP_SEARCH_PATH : '';

  // 로그인 표시 스크립트 — 마이페이지가 있는 화면에만, 한 번, 헤더보다 앞에(첫 그림 전에 정해져 '로그인'이 비치지 않게), 원본 본문 그대로.
  // 푸터는 이 스크립트가 정한 <html> 클래스를 따른다
  const scripts = [...html.matchAll(/<script>([^<]*bd_login=1[^<]*)<\/script>/g)];
  if (scripts.length !== (mypage ? 1 : 0)) fails.push(`${file}: 로그인 표시 스크립트 ${scripts.length}개 (기대 ${mypage ? 1 : 0})`);
  else if (scripts.length === 1) {
    if (scripts[0][1] !== SESSION_JS) fails.push(`${file}: 로그인 표시 스크립트 본문이 src/scripts/shop-session.js 와 다르다`);
    if (scripts[0].index > html.indexOf('<header class="bd-header')) fails.push(`${file}: 로그인 표시 스크립트가 헤더 뒤에 있다 — 첫 화면에 '로그인'이 잠깐 비친다`);
  }

  for (const a of anchors(html)) if (a.href === '' || /undefined|null/.test(a.href ?? '')) fails.push(`${file}: 빈 주소 링크 — "${a.text}"`);

  // 리뷰 세척 배너는 회원 쿠폰팩의 리뷰 항목으로 간다. 추적 쿼리는 # 앞에 둔다.
  const coupons = [cfg.SECRET_COUPON_PATH, cfg.SECRET_COUPON_CLEAN_PATH, cfg.COUPON_PATH].filter(Boolean).map((p) => shop + p);
  for (const a of anchors(html)) {
    if (!a.reviewWash && !/\/(secretcoupon|couponpack)\b/.test(a.href ?? '')) continue;
    const allowed = a.reviewWash ? [shop + cfg.COUPON_PATH + '#after'] : coupons;
    if (!allowed.includes(a.href?.replace(/^([^?#]*)\?[^#]*/, '$1'))) fails.push(`${file}: 쿠폰 링크 '${a.text}' 가 ${a.href} 로 간다 (갈 수 있는 곳: ${allowed.join(', ')})`);
  }

  for (const [where, list, myClass] of [['헤더', anchors(header), 'bd-header__mypage'], ['푸터', anchors(block(html, 'footer', 'bd-footer')), 'bd-footer__mypage']]) {
    const priceText = cfg.SHOP_URL ? storeText[where] : '가격';
    const price = list.filter((a) => a.text === priceText || a.text === priceText + priceText);   // 헤더는 짧은·긴 이름 두 벌
    if (price.length !== 1 || price[0].href !== priceHref) fails.push(`${file}: ${where} '${priceText}' 주소 — ${price.map((a) => a.href).join(', ') || '없음'} (기대 ${priceHref})`);
    if (list.some((a) => a.text.startsWith('가격') && cfg.SHOP_URL)) fails.push(`${file}: ${where} 쇼핑몰로 가는데 '가격' 글자가 남았다`);
    const logins = list.filter((a) => a.text === '로그인');
    if (logins.length !== (login ? 1 : 0) || logins.some((a) => a.href !== login)) fails.push(`${file}: ${where} '로그인' ${logins.length}개 — ${logins.map((a) => a.href).join(', ')}`);
    if (logins.some((a) => a.login !== Boolean(mypage))) fails.push(`${file}: ${where} '로그인'의 data-shop-login 이 ${mypage ? '없다 — 로그인한 방문자에게도 계속 보인다' : '남아 있다 — 마이페이지가 없는데 로그인한 방문자에게 로그인이 숨는다'}`);
    if (logins.some((a) => !a.unsafe)) fails.push(`${file}: ${where} '로그인'에 referrerpolicy="unsafe-url" 이 없다 — 쇼핑몰이 돌아올 화면을 모른다`);
    const my = list.filter((a) => a.text === '마이페이지');
    if (my.length !== (mypage ? 1 : 0) || my.some((a) => a.href !== mypage)) fails.push(`${file}: ${where} '마이페이지' ${my.length}개 — ${my.map((a) => a.href).join(', ')} (기대 ${mypage || '없음'})`);
    if (my.some((a) => !a.cls.includes(myClass))) fails.push(`${file}: ${where} '마이페이지'에 ${myClass} 클래스가 없다 — 방문자에게도 '로그인'과 나란히 보인다`);
  }
  // 오른쪽 위에는 하나만 — 로그인이 있으면 견적·A/S 접수 버튼은 없다
  const quote = anchors(header).some((a) => a.cls.includes('bd-header__quote') && a.href === '/quote/');
  if (quote === Boolean(login)) fails.push(`${file}: 헤더 오른쪽 위 — 견적·A/S 접수 ${quote ? '있음' : '없음'}, 로그인 ${login ? '있음' : '없음'}`);

  // 쇼핑몰 도구 — 장바구니 링크 하나, 돋보기 단추 하나 + 쇼핑몰 검색 폼 하나(로그인한 방문자에게만 보이는 기본 숨김)
  const carts = anchors(header).filter((a) => a.cls.includes('bd-header__cart'));
  if (carts.length !== (cart ? 1 : 0) || carts.some((a) => a.href !== cart)) fails.push(`${file}: 헤더 장바구니 ${carts.length}개 — ${carts.map((a) => a.href).join(', ')} (기대 ${cart || '없음'})`);
  if (carts.some((a) => !a.cls.includes('bd-header__tool') || a.label !== '장바구니')) fails.push(`${file}: 헤더 장바구니에 기본 숨김 클래스(bd-header__tool)나 이름표(aria-label="장바구니")가 없다`);
  const sbtn = Array.from(header.matchAll(/<button\b([^>]*bd-header__search-btn[^>]*)>/g), (m) => m[1]);
  const forms = Array.from(header.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g), (m) => ({ attrs: m[1], body: m[2] }));
  if (sbtn.length !== (search ? 1 : 0) || forms.length !== (search ? 1 : 0)) fails.push(`${file}: 헤더 돋보기 ${sbtn.length}개·검색 폼 ${forms.length}개 (기대 ${search ? '각 1개' : '없음'})`);
  else if (search) {
    const act = (forms[0].attrs.match(/\baction="([^"]*)"/) ?? [])[1], meth = (forms[0].attrs.match(/\bmethod="([^"]*)"/) ?? [])[1], name = (forms[0].body.match(/<input\b[^>]*\bname="([^"]*)"/) ?? [])[1];
    if (act !== search || meth !== 'get' || name !== 'keyword') fails.push(`${file}: 검색 폼 — action ${act}, method ${meth}, 입력 이름 ${name} (기대 ${search}, get, keyword — 쇼핑몰 검색 폼과 같아야 한다)`);
    if (!/\bhidden\b/.test(sbtn[0]) || !/\bbd-header__tool\b/.test(sbtn[0])) fails.push(`${file}: 돋보기가 기본 숨김(hidden·bd-header__tool)이 아니다 — 스크립트가 안 돌 때 눌러도 안 열리는 단추가 보인다`);
    if (!/aria-controls="site-search"/.test(sbtn[0]) || !/\bid="site-search"/.test(header)) fails.push(`${file}: 돋보기와 검색 줄(site-search)이 이어지지 않는다`);
  }
  return fails;
}

/** 끝 밴드(CtaBand) — 홈·/install/ 만 주 버튼이 쇼핑몰 설치 상품, 문의는 보조(DESIGN.md §5 예외). 다른 화면은 문의가 주 버튼 */
const BAND = [   // [화면, 주 버튼이 가는 곳] — 위에서부터 처음 맞는 줄
  [/^care\/index\.html$/, 'SHOP_CLEAN_PATH'],
  [/^commercial\/index\.html$/, ''],
  [/^((install|faq|cases|blog)\/)?index\.html$|^cases\/(apt|region|log)\/|^blog\//, 'SHOP_INSTALL_PATH'],
];
function checkBand(file, html, cfg) {
  const rel = file.replace(/\\/g, '/').replace(/^dist\//, '');
  const band = (html.match(/<section class="bd-section v2-cta[\s\S]*?<\/section>/) ?? [''])[0];
  const rule = BAND.find(([re]) => re.test(rel));
  if (!band) return rule && /^(care|commercial|install|faq|cases|blog)?\/?index\.html$/.test(rel) ? [`${file}: 끝 밴드(CtaBand)가 없다`] : [];
  const url = (p) => (cfg.SHOP_URL && cfg[p] ? cfg.SHOP_URL.replace(/\/+$/, '') + cfg[p] : '');
  const links = anchors(band), btns = links.filter((a) => a.cls.includes('bd-cta') || a.cls.includes('br-pill')), mains = btns.filter((a) => a.cls.includes('bd-cta'));
  const fails = [];
  if (/<button\b|data-chat-tree|data-kakao/.test(band)) fails.push(`${file}: 끝 밴드에 채팅 접수 버튼이 있다`);
  if (btns.length > 2 || mains.length !== 1 || btns[0] !== mains[0]) fails.push(`${file}: 끝 밴드 버튼 ${btns.length}개(주 ${mains.length}) — 둘까지, 첫 번째가 주 버튼 하나`);
  const ok = [url('SHOP_INSTALL_PATH'), url('SHOP_CLEAN_PATH'), '/quote/'].filter(Boolean);
  for (const a of links) if (!ok.includes(a.href)) fails.push(`${file}: 끝 밴드 '${a.text}' 가 ${a.href} 로 간다 (갈 수 있는 곳: ${ok.join(', ')})`);
  const want = rule && (url(rule[1]) || '/quote/');
  if (want && mains.length && mains[0].href !== want) fails.push(`${file}: 끝 밴드 주 버튼 '${mains[0].text}' ${mains[0].href} (기대 ${want})`);
  return fails;
}

/** 빌드 CSS — 마이페이지 기본 숨김 → 회원에게만 보임, 회원에게 로그인 숨김. 순서도 본다(마이페이지 숨김이 '로그인' 표시 규칙 뒤에 와야 이긴다) */
function checkCss(css, tools = false) {
  const need = [
    [/\.bd-header__mypage[^{]*\{display:none\}/, '헤더 마이페이지 기본 숨김'],
    [/html\.bd-member \.bd-header__mypage[^{]*\{display:inline-flex\}/, '회원에게 헤더 마이페이지 표시'],
    [/html\.bd-member \.bd-header__login[^{]*\[data-shop-login\][^{]*\{display:none\}/, '회원에게 헤더 로그인 숨김'],
    [/\.bd-footer__mypage[^{]*\{display:none\}/, '푸터 마이페이지 기본 숨김'],
    [/html\.bd-member \.bd-footer__mypage[^{]*\{display:revert\}/, '회원에게 푸터 마이페이지 표시'],
    [/html\.bd-member \.bd-footer__nav[^{]*\[data-shop-login\]\{display:none\}/, '회원에게 푸터 로그인 숨김'],
    // 장바구니·돋보기·검색 줄(경로가 있을 때) — 방문자에게는 안 보이고 로그인한 방문자에게만 보인다
    ...(tools ? [
      [/(^|[},])\.bd-header__tool(\[[^\]]*\])?\{display:none[;}]/, '헤더 도구(장바구니·돋보기) 기본 숨김'],
      [/html\.bd-member \.bd-header__tool[^{]*:not\(\[hidden\]\)[^{]*\{display:inline-flex\}/, '회원에게 헤더 도구 표시'],
      [/(^|[},])\.bd-search(\[[^\]]*\])?\{display:none[;}]/, '검색 줄 기본 숨김'],
      [/html\.bd-member \.bd-search[^{]*\{display:block\}/, '회원에게 검색 줄 표시'],
    ] : []),
  ];
  const fails = need.filter(([re]) => !re.test(css)).map(([, why]) => `빌드 CSS 에 규칙이 없다 — ${why}`);
  const loginShow = css.search(/\.bd-header__login\[[^{]*\{display:inline-flex/);
  const myHide = css.search(/(^|\})\.bd-header__mypage[^{]*\{display:none\}/);
  if (loginShow >= 0 && myHide >= 0 && myHide < loginShow) fails.push("빌드 CSS 에서 마이페이지 기본 숨김이 '로그인' 표시 규칙보다 앞이라 덮인다 — 방문자에게도 마이페이지가 보인다");
  return fails;
}

// 자체 점검 — 검사가 죽어 있으면 통과가 의미 없다
{
  const keep = SITE_CONFIG.SHOP_URL;
  SITE_CONFIG.SHOP_URL = '';
  assert.equal(shopHref('/login'), '', '쇼핑몰 주소가 비면 빈 값');
  SITE_CONFIG.SHOP_URL = 'https://s.example/';
  assert.equal(shopHref('/login'), 'https://s.example/login', '끝 빗금이 겹치지 않는다');
  assert.equal(shopHref(''), '', '경로가 비면 빈 값');
  SITE_CONFIG.SHOP_URL = keep;

  const off = { SHOP_URL: '', SHOP_LOGIN_PATH: '/login' };
  const noMy = { ...off, SHOP_URL: 'https://s.example' };                      // 마이페이지 경로 없음
  const on = { ...noMy, SHOP_MYPAGE_PATH: '/shop_mypage' };
  const S = `<script>${SESSION_JS}</script>`;                                   // 로그인 표시 스크립트(원본 본문)
  const page = (h, f, s = '', after = '') => `${s}<header class="bd-header">${h}</header><footer class="bd-footer">${f}</footer>${after}`;
  const P = (href, t = '가격') => `<a href="${href}">${t}</a>`, PS = (href) => P(href, '스토어'), PF = (href) => P(href, '바람대로 스토어');   // 헤더 · 푸터
  const A = (extra = '') => `<a href="https://s.example/login" referrerpolicy="unsafe-url"${extra}>로그인</a>`;
  const L = A(' data-shop-login');                                              // 마이페이지가 있을 때의 로그인
  const L1 = A();                                                               // 마이페이지가 없을 때의 로그인
  const MH = '<a href="https://s.example/shop_mypage" class="bd-header__quote bd-header__login bd-header__mypage">마이페이지</a>';
  const MF = '<a href="https://s.example/shop_mypage" class="bd-footer__mypage">마이페이지</a>';
  const Q = '<a href="/quote/" class="bd-header__quote">견적·A/S 접수</a>';
  const U = on.SHOP_URL;
  const tools = { ...on, SHOP_CART_PATH: '/shop_cart', SHOP_SEARCH_PATH: '/search' };   // 장바구니·돋보기까지
  const CT = '<a href="https://s.example/shop_cart" class="bd-header__tool bd-header__cart" rel="noopener" aria-label="장바구니"></a>';
  const SB = '<button type="button" class="bd-header__tool bd-header__search-btn" aria-label="상품 검색" aria-expanded="false" aria-controls="site-search" hidden></button>';
  const SF = '<div class="bd-search" id="site-search" inert><form class="bd-search__form" action="https://s.example/search" method="get" role="search"><input id="site-search-input" type="search" name="keyword"><button type="submit">검색</button></form></div>';
  const n = (h, f, cfg, s, after) => check('x', page(h, f, s, after), cfg).length;

  assert.equal(n(P('/faq/#cat-비용') + Q, P('/faq/#cat-비용'), off), 0);
  assert.equal(n(P('/faq/#cat-비용') + Q, P('/faq/#cat-비용') + L1, off), 1, '빈 값인데 남은 로그인을 못 잡는다');
  assert.equal(n(P('/faq/#cat-비용'), P('/faq/#cat-비용'), off), 1, '빈 값인데 사라진 견적·A/S 접수를 못 잡는다');
  assert.equal(n(P('/faq/#cat-비용') + Q + MH, P('/faq/#cat-비용'), off), 1, '빈 값인데 남은 마이페이지를 못 잡는다');

  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF, on, S), 0);
  assert.equal(n(PS(U) + L + MH, PS(U) + L + MF, on, S), 1, "푸터 글자가 '바람대로 스토어'가 아닌 것을 못 잡는다");
  assert.equal(n(PS(U) + L + MH + Q, PF(U) + L + MF, on, S), 1, '오른쪽 위에 둘이 있는 것을 못 잡는다');
  assert.ok(n(P(U) + L + MH, PF(U) + L + MF, on, S) >= 1, "쇼핑몰로 가는데 글자가 '가격'인 것을 못 잡는다");
  assert.equal(n(PS(U) + L + MH + P('/x', '가격 안내'), PF(U) + L + MF, on, S), 1, "쇼핑몰로 가는데 남은 '가격' 글자 규칙이 죽어 있다");   // 다른 규칙에 안 걸리게 그 규칙만 건드린다
  assert.equal(n(PS(U) + PS(U) + L + MH, PF(U) + L + MF, on, S), 1, "'스토어'가 둘인 것을 못 잡는다");
  assert.equal(n(PS('/faq/#cat-비용') + L + MH, PF(U) + L + MF, on, S), 1, "쇼핑몰로 안 가는 '가격'을 못 잡는다");
  assert.equal(n(PS(U) + L + MH, PF(U) + L.replace('/login', '/signin') + MF, on, S), 1, '흩어진 주소를 못 잡는다');
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF + '<a href="">예약</a>', on, S), 1, '빈 주소 링크를 못 잡는다');
  assert.equal(n(PS(U) + A() + MH, PF(U) + L + MF, on, S), 1, "'로그인'에서 빠진 data-shop-login 을 못 잡는다");
  assert.equal(n(PS(U) + L, PF(U) + L + MF, on, S), 1, '헤더에서 빠진 마이페이지를 못 잡는다');
  assert.equal(n(PS(U) + '<a href="https://s.example/login" data-shop-login>로그인</a>' + MH, PF(U) + L + MF, on, S), 1, "'로그인'에서 빠진 리퍼러 지정을 못 잡는다");
  assert.equal(n(PS(U) + L + MH.replace('/shop_mypage', '/mypage'), PF(U) + L + MF, on, S), 1, '엉뚱한 마이페이지 주소를 못 잡는다');
  assert.equal(n(PS(U) + L + MH.replace(' bd-header__mypage', ''), PF(U) + L + MF, on, S), 1, '헤더 마이페이지의 기본 숨김 클래스 누락을 못 잡는다');
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF.replace(' class="bd-footer__mypage"', ''), on, S), 1, '푸터 마이페이지의 기본 숨김 클래스 누락을 못 잡는다');

  // 쿠폰 링크 — 세 주소만, 꼬리표는 # 앞
  const cp = { ...on, SECRET_COUPON_PATH: '/secretcoupon#guide', SECRET_COUPON_CLEAN_PATH: '/secretcoupon#clean-guide', COUPON_PATH: '/couponpack' };
  const nc = (path) => n(PS(U) + L + MH, PF(U) + L + MF, cp, S, `<a href="${U}${path}">쿠폰</a>`);
  for (const ok of ['/secretcoupon#guide', '/secretcoupon#clean-guide', '/couponpack', '/couponpack?utm_source=a&amp;utm_content=b', '/secretcoupon?utm_source=a&amp;utm_content=b#guide']) assert.equal(nc(ok), 0, `맞는 쿠폰 링크인데 걸렸다: ${ok}`);
  for (const bad of ['/secretcoupon', '/secretcoupon#install', '/secretcoupon#guide?utm_source=a', '/couponpack#guide']) assert.equal(nc(bad), 1, `엉뚱한 쿠폰 링크를 못 잡는다: ${bad}`);

  const review = (path) => n(PS(U) + L + MH, PF(U) + L + MF, cp, S, `<a href="${U}${path}"><img src="/media/guide/review-wash.webp"></a>`);
  assert.equal(review('/couponpack?utm_source=baramdaero_guide#after'), 0);
  for (const bad of ['/couponpack', '/couponpack#after?utm_source=a', '/secretcoupon#guide']) assert.equal(review(bad), 1);
  assert.equal(nc('/couponpack#after'), 1, '일반 쿠폰 링크는 리뷰 혜택으로 바꾸지 않는다');

  // 쇼핑몰 도구(장바구니·돋보기·검색 줄)
  const T = (h) => PS(U) + L + MH + h;
  assert.equal(n(T(CT + SB + SF), PF(U) + L + MF, tools, S), 0);
  assert.equal(n(T(CT + SB + SF), PF(U) + L + MF, on, S), 2, '경로가 빈데 남은 장바구니·돋보기·검색 폼을 못 잡는다');   // 장바구니 한 건 + 돋보기·폼 한 건
  assert.equal(n(T(SB + SF), PF(U) + L + MF, tools, S), 1, '빠진 장바구니를 못 잡는다');
  assert.equal(n(T(CT + CT + SB + SF), PF(U) + L + MF, tools, S), 1, '장바구니가 둘인 것을 못 잡는다');
  assert.equal(n(T(CT.replace('/shop_cart', '/cart') + SB + SF), PF(U) + L + MF, tools, S), 1, '엉뚱한 장바구니 주소를 못 잡는다');
  assert.equal(n(T(CT.replace('bd-header__tool ', '') + SB + SF), PF(U) + L + MF, tools, S), 1, '장바구니의 기본 숨김 클래스 누락을 못 잡는다');
  assert.equal(n(T(CT.replace(' aria-label="장바구니"', '') + SB + SF), PF(U) + L + MF, tools, S), 1, '장바구니 이름표 누락을 못 잡는다');
  assert.equal(n(T(CT + SF), PF(U) + L + MF, tools, S), 1, '빠진 돋보기를 못 잡는다');
  assert.equal(n(T(CT + SB), PF(U) + L + MF, tools, S), 1, '빠진 검색 폼을 못 잡는다');
  assert.equal(n(T(CT + SB + SF.replace('/search', '/find')), PF(U) + L + MF, tools, S), 1, '엉뚱한 검색 주소를 못 잡는다');
  assert.equal(n(T(CT + SB + SF.replace('method="get"', 'method="post"')), PF(U) + L + MF, tools, S), 1, '검색이 POST 인 것을 못 잡는다');
  assert.equal(n(T(CT + SB + SF.replace('name="keyword"', 'name="q"')), PF(U) + L + MF, tools, S), 1, '쇼핑몰과 다른 검색 입력 이름을 못 잡는다');
  assert.equal(n(T(CT + SB.replace(' hidden', '') + SF), PF(U) + L + MF, tools, S), 1, '돋보기의 hidden 누락을 못 잡는다');
  assert.equal(n(T(CT + SB.replace('bd-header__tool ', '') + SF), PF(U) + L + MF, tools, S), 1, '돋보기의 기본 숨김 클래스 누락을 못 잡는다');
  assert.equal(n(T(CT + SB.replace('site-search', 'other') + SF), PF(U) + L + MF, tools, S), 1, '돋보기와 검색 줄이 안 이어진 것을 못 잡는다');
  assert.equal(n(PS(U) + L + CT + SB + SF, PF(U) + L + MF, tools, S), 1, '마이페이지 없이 도구만 있는 것은 마이페이지 규칙이 잡는다');   // 도구 규칙이 아니라 마이페이지 누락 한 건
  assert.equal(n(PS(U) + L1 + CT + SB + SF, PF(U) + L1, { ...noMy, SHOP_CART_PATH: '/shop_cart', SHOP_SEARCH_PATH: '/search' }), 2, '마이페이지 경로가 비었는데 도구가 남은 것을 못 잡는다');

  // 로그인 표시 스크립트: 있음·한 번·헤더 앞·원본 본문
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF, on, ''), 1, '로그인 표시 스크립트 누락을 못 잡는다');
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF, on, S + S), 1, '스크립트가 둘인 것을 못 잡는다');
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF, on, '', S), 1, '헤더 뒤로 밀린 스크립트를 못 잡는다');
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF, on, S.replace('bd-member', 'bd-memb')), 1, '스크립트 본문이 달라진 것을 못 잡는다');
  assert.equal(n(PS(U) + L + MH, PF(U) + L + MF, on, S.replace("addEventListener('pageshow', sync)", '0')), 1, '뒤로 가기 처리가 빠진 스크립트를 못 잡는다');

  // 마이페이지 경로가 비었을 때: 마이페이지·표시·스크립트가 모두 없어야 한다(로그인한 방문자에게 로그인이 사라지지 않게)
  assert.equal(n(PS(U) + L1, PF(U) + L1, noMy), 0);
  assert.equal(n(PS(U) + L, PF(U) + L1, noMy), 1, '마이페이지가 없는데 남은 data-shop-login 을 못 잡는다');
  assert.equal(n(PS(U) + L1, PF(U) + L1, noMy, S), 1, '마이페이지가 없는데 남은 스크립트를 못 잡는다');
  assert.equal(n(PS(U) + L1 + MH, PF(U) + L1, noMy), 1, '마이페이지가 없는데 남은 마이페이지를 못 잡는다');

  // 빌드 CSS
  const CSS = '.bd-header__login[a]{display:inline-flex;align-items:center}.bd-header__mypage[a]{display:none}html.bd-member .bd-header__mypage[a]{display:inline-flex}'
    + 'html.bd-member .bd-header__login[a][data-shop-login]{display:none}.bd-footer__mypage[b]{display:none}html.bd-member .bd-footer__mypage[b]{display:revert}'
    + 'html.bd-member .bd-footer__nav[b] [b][data-shop-login]{display:none}';
  assert.equal(checkCss(CSS).length, 0);
  const TCSS = '.bd-header__tool[a]{display:none;width:44px}html.bd-member .bd-header__tool[a]:not([hidden]){display:inline-flex}'
    + '.bd-search[a]{display:none;position:absolute}html.bd-member .bd-search[a]{display:block}';
  assert.equal(checkCss(CSS + TCSS, true).length, 0);
  assert.equal(checkCss(CSS, true).length, 4, '도구·검색 줄 규칙이 통째로 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS + TCSS.replace('.bd-header__tool[a]{display:none;width:44px}', ''), true).length, 1, '도구 기본 숨김이 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS + TCSS.replace('html.bd-member .bd-header__tool[a]:not([hidden]){display:inline-flex}', ''), true).length, 1, '회원에게 도구 표시가 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS + TCSS.replace('.bd-search[a]{display:none;position:absolute}', ''), true).length, 1, '검색 줄 기본 숨김이 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS + TCSS.replace('html.bd-member .bd-search[a]{display:block}', ''), true).length, 1, '회원에게 검색 줄 표시가 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS + TCSS.replace('{display:none;width:44px}', '{display:flex;width:44px}'), true).length, 1, '도구가 방문자에게도 보이는 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS.replace('.bd-header__mypage[a]{display:none}', '')).length, 1, '마이페이지 기본 숨김이 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS.replace('html.bd-member .bd-header__login[a][data-shop-login]{display:none}', '')).length, 1, '회원에게 로그인 숨김이 빠진 CSS 를 못 잡는다');
  assert.equal(checkCss(CSS.replace('{display:revert}', '{display:none}')).length, 1, '푸터 마이페이지 표시 규칙이 틀린 CSS 를 못 잡는다');
  assert.equal(checkCss('.bd-header__mypage[a]{display:none}.bd-header__login[a]{display:inline-flex}' + CSS.slice(CSS.indexOf('html.bd-member .bd-header__mypage'))).length, 1, '순서가 뒤집힌 CSS 를 못 잡는다');
}

{ // 끝 밴드
  const cfg = { SHOP_URL: 'https://s.example/', SHOP_INSTALL_PATH: '/28', SHOP_CLEAN_PATH: '/24' }, none = { ...cfg, SHOP_URL: '' };
  const B = (s) => `<section class="bd-section v2-cta" x>${s}</section>`;
  const main = (href) => `<a class="bd-cta" href="${href}">가기<svg></svg></a>`, sub = (href) => `<a class="br-pill" href="${href}">보조</a>`;
  const I = 'https://s.example/28', W = 'https://s.example/24', Q = '/quote/';
  const n = (file, s, c = cfg) => checkBand(file, B(s), c).length;
  for (const [f, to] of [['index.html', I], ['install/index.html', I], ['faq/index.html', I], ['cases/index.html', I], ['cases/apt/x/index.html', I], ['blog/x/index.html', I], ['care/index.html', W], ['commercial/index.html', Q]]) {
    const other = to === W ? I : W;
    assert.equal(n(`dist/${f}`, main(to)), 0, f);
    assert.equal(n(`dist/${f}`, main(to) + sub(other)), 0, f);
    assert.equal(n(`dist/${f}`, `<p>글 <a href="${Q}">견적·A/S 접수</a></p>` + main(to) + sub(other)), 0, `${f}: 글 속 링크는 버튼이 아니다`);
    assert.equal(n(`dist/${f}`, main(other) + sub(to)), 1, `${f}: 다른 곳으로 가는 주 버튼을 못 잡는다`);
    assert.equal(n(`dist/${f}`, main(to) + sub('/faq/')), 1, `${f}: 정한 셋 밖으로 가는 버튼을 못 잡는다`);
    assert.equal(n(`dist/${f}`, main(to) + sub(other) + sub(Q)), 1, `${f}: 버튼 셋을 못 잡는다`);
    assert.equal(n(`dist/${f}`, main(to) + '<button class="br-pill" data-chat-tree="install">채팅</button>'), 1, `${f}: 채팅 접수 버튼을 못 잡는다`);
    assert.equal(n(`dist/${f}`, main(Q), none), 0, `${f}: 쇼핑몰 주소가 비면 /quote/`);
    assert.equal(n(`dist/${f}`, main('/28'), none), 2, `${f}: 쇼핑몰 주소가 빈데 남은 상품 버튼을 못 잡는다`);
  }
  assert.equal(checkBand('dist/index.html', '<p>', cfg).length, 1, '밴드가 사라진 화면을 못 잡는다');
  assert.equal(checkBand('dist/privacy/index.html', '<p>', cfg).length, 0);
}

const pages = await walk(path.join(ROOT, 'dist'));
assert.ok(pages.length > 0, 'dist 에 html 이 없다 — 먼저 npm run build');
const fails = pages.flatMap(([f, html]) => [...check(f, html, SITE_CONFIG), ...checkBand(f, html, SITE_CONFIG)]);
if (SITE_CONFIG.SHOP_URL && SITE_CONFIG.SHOP_LOGIN_PATH && SITE_CONFIG.SHOP_MYPAGE_PATH) {
  const cssDir = path.join(ROOT, 'dist/_astro');
  const css = (await Promise.all((await readdir(cssDir)).filter((f) => f.endsWith('.css')).map((f) => readFile(path.join(cssDir, f), 'utf8')))).join('\n');
  fails.push(...checkCss(css, Boolean(SITE_CONFIG.SHOP_CART_PATH || SITE_CONFIG.SHOP_SEARCH_PATH)));
}
{ // 옛 /price/ 주소(리다이렉트 한 장)는 메뉴 '스토어'(쇼핑몰이 없으면 '가격')와 같은 곳으로 간다
  const old = pages.find(([f]) => /(^|[\\/])price[\\/]index\.html$/.test(f));
  const want = SITE_CONFIG.SHOP_URL || '/faq/#cat-비용';
  if (!old) fails.push('옛 /price/ 주소가 dist 에 없다 — 외부 링크가 끊긴다');
  else if (!old[1].includes(`url=${want}`)) fails.push(`/price/ 가 메뉴와 다른 곳으로 간다 (기대 ${want})`);
}
if (fails.length) {
  console.error(fails.slice(0, 40).map((f) => `  FAIL ${f}`).join('\n') + (fails.length > 40 ? `\n  … 외 ${fails.length - 40}건` : ''));
  process.exit(1);
}
console.log(`shop links: ${SITE_CONFIG.SHOP_URL ? "쇼핑몰 주소 있음 — 헤더 '스토어'·푸터 '바람대로 스토어'는 쇼핑몰, 오른쪽 위는 로그인 하나(회원에겐 마이페이지 + 장바구니·돋보기)" : "쇼핑몰 주소 빔 — '가격'은 /faq/ 비용 묶음, 오른쪽 위는 견적·A/S 접수, 로그인 0"} — 화면 ${pages.length}개 통과`);
