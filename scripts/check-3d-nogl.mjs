// WebGL 이 없는 브라우저(크롬 '그래픽 가속 사용' 끔)의 3D 칸 검사 — 실행: npm run build && node scripts/check-3d-nogl.mjs
// 브라우저 없이 가짜 window 로 빌드본(dist)의 인라인 스크립트를 돌린다(check-press.mjs 와 같은 방식). 화면은 실제 크롬으로 따로 본다.
//   ① lib/webgl.ts 의 측정: 없으면 __gl=false + <html class="nogl">, 있으면 잰 컨텍스트를 바로 놓는다, 한 페이지에서 한 번만
//   ② 홈 Hero3D: 없으면 iframe 을 만들지 않고 집 그림만 — 20초가 지나도 실패 문구·'불러오는 중'이 없다. 있으면 예전 그대로(iframe → 2.5초 그림 → 15초 문구)
//   ②-2 '3D로 보는 방법' 안내: 없을 때만 보이고, 팝업은 눌러야 열리며, 브라우저에 맞는 절차 하나만 나온다
//   ②-3 '오늘 하루 보지 않기': 체크하고 닫으면 그날만 숨는다. 저장소가 막혀도 안내는 나온다
//   ③ 분해 3D(Exploded): 없으면 iframe 을 떼고 분해한 그림을 띄운다. 토글하면 그림도 바뀐다. 있으면 그림을 받지 않고, 15초 실패에만 띄웠다가 ready 에 걷는다
//   ④ 공간 3D 칸에 data-gl 이 붙고, 전역 CSS 가 .nogl [data-gl] 을 숨긴다(/commercial/·/install/ 은 섹션째). 분해 3D 는 안 숨기고, 페이지가 쓰는 그림이 다 있다
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = (p) => readFileSync(`dist/${p}`, 'utf8');
const home = html('index.html');
// 인라인 <script> 하나를 통째로 꺼낸다(표시 글자가 들어 있는 것)
const scriptWith = (page, mark) => {
  const i = page.indexOf(mark); assert.ok(i > 0, `script with ${mark}`);
  const a = page.indexOf('>', page.lastIndexOf('<script', i)) + 1;
  return page.slice(a, page.indexOf('</script>', i));
};
const PROBE = scriptWith(home, '__gl === undefined');
const HERO = scriptWith(home, 'const SPACES');
const EXPLODED = scriptWith(home, 'const id = "home-exploded"');

const GUIDES = ['gl-chrome', 'gl-edge', 'gl-other'];

// store: localStorage 대신 쓰는 Map(null 이면 막힌 저장소 — 읽기만 해도 던진다) · day: 손님 기기 날짜
function makeEnv({ gl, ua = '', store = new Map(), day = '2026-12-21' }) {
  let now = 0, seq = 0; const timers = [];
  const el = (tag = 'div', id = '') => {
    const attrs = new Map(), cls = new Set(), on = {};
    return {
      tagName: tag.toUpperCase(), id, dataset: {}, style: { setProperty() {} }, hidden: false, textContent: '', innerHTML: '',
      children: [], lastElementChild: null, scrollLeft: 0, scrollWidth: 0, clientWidth: 0, offsetWidth: 0, offsetTop: 0, offsetHeight: 0,
      classList: { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c),
        toggle(c, on) { if (on === undefined) on = !cls.has(c); if (on) cls.add(c); else cls.delete(c); return on; } },
      setAttribute(k, v) { attrs.set(k, String(v)); }, getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute(k) { attrs.delete(k); }, hasAttribute: (k) => attrs.has(k),
      toggleAttribute(k, on) { if (on === undefined) on = !attrs.has(k); if (on) attrs.set(k, ''); else attrs.delete(k); return !!on; },
      addEventListener(t, fn) { (on[t] = on[t] || []).push(fn); }, fire(t, e = {}) { (on[t] || []).forEach((fn) => fn(e)); },
      querySelector: () => null, querySelectorAll: () => [], contains: () => false, closest: () => null,
      appendChild(c) { this.children.push(c); c.parentNode = this; return c; }, append(...c) { c.forEach((x) => this.appendChild(x)); },
      remove() { this.removed = true; if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); },
      getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }), focus() { this.focused = true; }, scrollBy() {},
      contentWindow: tag === 'iframe' ? { postMessage() {}, addEventListener() {} } : undefined,
    };
  };
  const byId = new Map();
  const $ = (id) => { if (!byId.has(id)) byId.set(id, el('div', id)); return byId.get(id); };
  for (const id of ['failBox', 'glBox', ...GUIDES]) $(id).hidden = true;   // 마크업 그대로(hidden — ④ 에서 확인)
  const dlg = $('glDlg'); dlg.opened = 0; dlg.showModal = () => { dlg.opened++; dlg.open = true; }; dlg.close = () => { dlg.open = false; dlg.fire('close'); };
  const root = el('html');
  const canvas = { got: [], lost: 0, getContext(t) { this.got.push(t); return gl && t === gl ? { getExtension: () => ({ loseContext: () => { canvas.lost++; } }) } : null; } };
  const document = {
    documentElement: root, visibilityState: 'visible', activeElement: null, addEventListener() {},
    getElementById: $, querySelector: (s) => (s === '.h3-kicker' ? $('kicker') : null), querySelectorAll: () => [],
    createElement: (t) => (t === 'canvas' ? canvas : el(t)),
  };
  const ctx = {
    document, innerHeight: 800, navigator: { userAgent: ua }, CSS: { escape: (s) => s }, Event: class { constructor(t) { this.type = t; } },
    performance: { now: () => now }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    ResizeObserver: class { observe() {} }, IntersectionObserver: class { observe() {} },
    getComputedStyle: () => ({ translate: 'none' }), addEventListener() {}, dispatchEvent() {},
    setTimeout: (fn, ms = 0) => { timers.push({ at: now + ms, fn, id: ++seq }); return seq; },
    clearTimeout: (id) => { const k = timers.findIndex((t) => t.id === id); if (k >= 0) timers.splice(k, 1); },
    requestAnimationFrame: (fn) => ctx.setTimeout(() => fn(now), 16),
  };
  Object.defineProperty(ctx, 'localStorage', { get() {
    if (!store) throw new Error('SecurityError');
    return { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); } };
  } });
  ctx.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [`${day}T12:00:00`])); } };
  ctx.window = ctx;
  vm.createContext(ctx);
  const run = (code) => vm.runInContext(code, ctx);
  const advance = (ms) => {
    const end = now + ms;
    for (;;) { timers.sort((a, b) => a.at - b.at || a.id - b.id); const t = timers[0]; if (!t || t.at > end) break; timers.shift(); now = t.at; t.fn(); }
    now = end;
  };
  return { ctx, run, advance, $, root, canvas };
}

// ① 측정
{
  const e = makeEnv({ gl: null });
  e.run(PROBE); e.run(PROBE);
  assert.equal(e.ctx.__gl, false);
  assert.ok(e.root.classList.contains('nogl'), 'WebGL 없음 → html.nogl');
  assert.deepEqual(e.canvas.got, ['webgl2', 'webgl'], '한 번만 잰다(webgl2 없으면 webgl)');
  for (const gl of ['webgl2', 'webgl']) {
    const g = makeEnv({ gl });
    g.run(PROBE); g.run(PROBE);
    assert.equal(g.ctx.__gl, true, gl);
    assert.ok(!g.root.classList.contains('nogl'), gl);
    assert.equal(g.canvas.lost, 1, `${gl}: 잰 컨텍스트를 바로 놓는다`);
  }
}

// ② 홈 첫 화면
const FAIL = /불러오지 못했습니다/;
{
  const e = makeEnv({ gl: null });
  e.run(PROBE); e.run(HERO);
  e.advance(20000);
  const stage = e.$('stage'), hero = e.$('hero');
  assert.equal(stage.children.length, 0, 'WebGL 없음: 3D iframe 을 만들지 않는다');
  assert.ok('poster' in hero.dataset, 'WebGL 없음: 집 그림을 바로 보인다');
  assert.ok(e.$('failBox').hidden, 'WebGL 없음: 20초 뒤에도 실패 판이 없다');
  for (const id of ['failT', 'hint', 'spots', 'live']) {
    assert.doesNotMatch(e.$(id).textContent + e.$(id).innerHTML, /불러오지 못했습니다|불러오는 중/, `WebGL 없음: #${id} 에 문구가 없다`);
  }
}
{
  const e = makeEnv({ gl: 'webgl2' });
  e.run(PROBE); e.run(HERO);
  const [f] = e.$('stage').children;
  assert.equal(f?.tagName, 'IFRAME', 'WebGL 있음: 집 3D iframe 을 만든다');
  assert.equal(f.id, 'f-house');
  assert.match(f.src, /^\/3d\/house\.html\?embed/);
  e.advance(2400); assert.ok(!('poster' in e.$('hero').dataset), 'WebGL 있음: 2.5초 전에는 그림을 안 띄운다');
  e.advance(200); assert.ok('poster' in e.$('hero').dataset, 'WebGL 있음: 2.5초에 그림');
  e.advance(12500);
  for (const id of ['glBox', ...GUIDES]) assert.ok(e.$(id).hidden, `WebGL 있음: #${id} 는 실패했을 때도 안 보인다`);
  e.$('glBtn').fire('click'); assert.equal(e.$('glDlg').opened, 0, 'WebGL 있음: 팝업에 아무것도 걸지 않는다');
  assert.ok(!e.$('failBox').hidden, 'WebGL 있음: 15초 안에 ready 가 없으면 실패 판(네트워크 실패용)');
  assert.match(e.$('failT').textContent, FAIL);
}

// ②-2 '3D로 보는 방법'
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 ';
for (const [ua, want] of [
  [WIN + 'Safari/537.36', 'gl-chrome'],
  [WIN + 'Safari/537.36 Edg/159.0.0.0', 'gl-edge'],
  [WIN + 'Whale/4.30.0.0 Safari/537.36', 'gl-other'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15', 'gl-other'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0', 'gl-other'],
  ['Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36', 'gl-other'],
  ['Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36 KAKAOTALK/25.0', 'gl-other'],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.0.0 Mobile/15E148 Safari/604.1', 'gl-other'],
]) {
  const e = makeEnv({ gl: null, ua }), dlg = e.$('glDlg'), btn = e.$('glBtn');
  e.run(PROBE); e.run(HERO); e.advance(20000);
  assert.ok(!e.$('glBox').hidden, 'WebGL 없음: 안내 한 줄이 보인다');
  assert.deepEqual(GUIDES.filter((id) => !e.$(id).hidden), [want], `절차는 하나만: ${ua}`);
  assert.equal(dlg.opened, 0, '팝업이 저절로 열리지 않는다');
  btn.fire('click'); assert.ok(dlg.open, '누르면 열린다');
  const inner = { closest: () => null };
  dlg.fire('pointerdown', { target: inner }); dlg.fire('click', { target: inner }); assert.ok(dlg.open, '안쪽을 누르면 그대로');
  dlg.fire('pointerdown', { target: inner }); dlg.fire('click', { target: dlg }); assert.ok(dlg.open, '안에서 끌어 밖에서 떼면 그대로');
  dlg.fire('pointerdown', { target: dlg }); dlg.fire('click', { target: dlg }); assert.ok(!dlg.open, '바깥을 누르면 닫힌다');
  assert.ok(btn.focused, '닫히면 초점이 버튼으로 돌아온다');
}

// ②-3 '오늘 하루 보지 않기'
{
  const visit = (o) => { const e = makeEnv({ gl: null, ...o }); e.run(PROBE); e.run(HERO); e.advance(20000); return e; };
  const shut = (e, check) => { e.$('glBtn').fire('click'); e.$('glToday').checked = check; e.$('glDlg').close(); };
  const store = new Map();
  let e = visit({ store });
  shut(e, false);
  assert.ok(!e.$('glBox').hidden && store.size === 0, '체크하지 않고 닫으면 안내가 남고 아무것도 적지 않는다');
  shut(e, true);
  assert.ok(e.$('glBox').hidden, '체크하고 닫으면 안내가 바로 사라진다');
  assert.ok('poster' in e.$('hero').dataset, '집 그림은 그대로');
  assert.ok(e.$('hero-title').focused && e.$('hero-title').tabIndex === -1, '버튼이 사라지면 초점은 제목으로');
  assert.deepEqual([...store], [['bd_3dguide_closed', new Date('2026-12-21T12:00:00').toDateString()]], '날짜 하나만 적는다');
  e = visit({ store }); assert.ok(e.$('glBox').hidden && 'poster' in e.$('hero').dataset, '같은 날 다시 오면 그림만');
  e = visit({ store, day: '2026-12-22' }); assert.ok(!e.$('glBox').hidden, '다음 날이면 다시 나온다');
  e = visit({ store: null }); assert.ok(!e.$('glBox').hidden, '저장소가 막혀도 안내가 나온다');
  shut(e, true); assert.ok(e.$('glBox').hidden, '저장소가 막혀도 오류 없이 그 화면에서는 사라진다');
}

// ③ 분해 3D
const exploded = (gl, seen = true) => {
  const e = makeEnv({ gl }), $ = (x) => e.$(`home-exploded-${x}`);
  const frame = $('frame'), panel = $('panel'), box = $('still'), sw = ['0', '1'].map((k) => { const b = e.$(`sw${k}`); b.dataset.exPick = k; return b; });
  panel.appendChild(frame); frame.contentWindow = { postMessage() {}, addEventListener() {}, location: { replace() {} } };
  panel.querySelector = (s) => (s === '.ex-still' ? box : null);
  panel.closest = () => ({ querySelectorAll: () => sw });
  let msg; e.ctx.addEventListener = (t, fn) => { if (t === 'message') msg = fn; };
  e.ctx.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ isIntersecting: seen }]); } };
  e.run(PROBE); e.run(EXPLODED);
  const pic = () => { const p = box.children[0]; return p && { pc: p.children[0].srcset, phone: p.children[1].src, alt: p.children[1].alt }; };
  return { e, frame, panel, box, sw, pic, ready: () => msg({ data: { ns: 'ac3d', type: 'ready' }, source: frame.contentWindow }) };
};
const SAMSUNG = { pc: '/3d/parts/still/samsung-1way-AJ072BN1PBC1-card.webp', phone: '/3d/parts/still/samsung-1way-AJ072BN1PBC1-phone.webp', alt: '삼성 1Way 에어컨을 분해한 모습' };
const LG = { pc: '/3d/parts/still/lg-1way-RNQ0231C2SP-card.webp', phone: '/3d/parts/still/lg-1way-RNQ0231C2SP-phone.webp', alt: 'LG 1Way 에어컨을 분해한 모습' };
{
  const x = exploded(null);
  assert.ok(x.frame.removed, 'WebGL 없음: 분해 3D iframe 을 뗀다');
  assert.ok(x.panel.hasAttribute('data-still')); assert.deepEqual(x.pic(), SAMSUNG, 'WebGL 없음: 분해한 그림');
  x.sw[1].fire('click');
  assert.deepEqual(x.pic(), LG, '토글하면 그림도 그 기종으로'); assert.equal(x.box.children.length, 1);
  assert.equal(x.sw[1].getAttribute('aria-checked'), 'true'); assert.equal(x.panel.getAttribute('aria-label'), '분해 3D · LG 1Way');
  x.e.advance(20000); assert.ok(!x.panel.hasAttribute('data-fail'), 'WebGL 없음: 20초 뒤에도 실패 문구가 없다');
}
{
  const x = exploded('webgl');
  assert.ok(!x.frame.removed); x.e.advance(14900); assert.equal(x.pic(), undefined, 'WebGL 있음: 실패 전에는 그림을 받지 않는다');
  x.e.advance(200);
  assert.ok(x.panel.hasAttribute('data-fail') && x.panel.hasAttribute('data-still'), '15초 실패: 그림 위에 문구'); assert.deepEqual(x.pic(), SAMSUNG);
  x.sw[1].fire('click'); assert.deepEqual(x.pic(), LG, '실패한 채 토글해도 그림이 따라간다');
  x.ready(); assert.ok(!x.panel.hasAttribute('data-fail') && !x.panel.hasAttribute('data-still'), '뒤늦게 준비되면 문구와 그림을 걷는다');
  const z = exploded('webgl', false); z.e.advance(20000); assert.ok(!z.panel.hasAttribute('data-fail') && !z.pic(), '보이기 전에는 실패로 찍지 않는다');
  const y = exploded('webgl'); y.ready(); y.sw[1].fire('click'); y.ready(); y.e.advance(20000); assert.equal(y.pic(), undefined, 'WebGL 있음: 잘 뜨면 끝까지 그림을 받지 않는다');
}

// ④ 숨길 칸 표시와 전역 규칙
const css = readdirSync('dist/_astro').filter((f) => f.endsWith('.css')).map((f) => readFileSync(`dist/_astro/${f}`, 'utf8')).join('\n');
assert.match(css, /\.nogl \[data-gl\]\{display:none!important\}/);
const probeBefore = (page, mark) => { const p = page.indexOf('__gl === undefined'), m = page.indexOf(mark); assert.ok(p > 0 && p < m, `측정이 ${mark} 보다 앞`); };
for (const p of ['commercial/index.html', 'install/index.html']) {
  const page = html(p);
  assert.match(page, /<section[^>]*data-space3d data-gl[\s>]/, `${p}: 3D 섹션째 숨긴다`);
  probeBefore(page, 'data-space3d');
}
probeBefore(home, 'id="hero"');
assert.doesNotMatch(home, /<iframe[^>]*f-house/, '홈 집 3D iframe 은 마크업에 없다(스크립트가 WebGL 을 본 뒤 만든다)');
for (const id of ['invite', 'spaces', 'hint']) assert.match(home, new RegExp(`id="${id}"[^>]*data-gl`), `홈 #${id} 숨김 표시`);
assert.match(home, /h3-dock__row--go" data-gl/);
for (const id of ['glBox', ...GUIDES]) assert.match(home, new RegExp(`id="${id}"[^>]* hidden`), `홈 #${id} 는 숨긴 채 나간다`);
assert.match(home, /<label[^>]*>\s*<input type="checkbox" id="glToday">\s*오늘 하루 보지 않기/, '체크박스는 풀린 채 나간다');
assert.ok(home.indexOf('지원하지 않는 기기일 수 있습니다') < home.indexOf('id="glToday"'), '체크박스가 팝업 맨 아래');
assert.doesNotMatch(home, /<dialog[^>]* open/, '팝업은 닫힌 채 나간다');
for (const [p, n] of [['index.html', 2], ['care/index.html', 6], ['commercial/index.html', 2]]) {
  const page = html(p), sec = page.slice(page.lastIndexOf('<section', page.search(/id="[a-z]+-exploded"/)));
  assert.doesNotMatch(sec.slice(0, sec.indexOf('</section>')), /data-gl[\s>=]/, `${p}: 분해 3D 는 숨기지 않는다`);
  const used = JSON.parse(page.match(/const stills = (\[.*?\]);/)[1]);
  assert.equal(used.length, n, p);
  for (const u of used.flatMap((x) => [x.pc, x.phone])) assert.ok(existsSync(`dist${u}`), `${p}: ${u} 가 없다 — scripts/shoot-parts-stills.mjs 의 LIST 에 더하고 찍는다`);
  assert.doesNotMatch(page, /<(img|link|source)[^>]*parts\/still/, `${p}: 그림을 마크업에 두지 않는다(3D 가 되는 손님은 받지 않는다)`);
}

console.log('check-3d-nogl: ok');
