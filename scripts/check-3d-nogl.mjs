// WebGL 이 없는 브라우저(크롬 '그래픽 가속 사용' 끔)의 3D 칸 검사 — 실행: npm run build && node scripts/check-3d-nogl.mjs
// 브라우저 없이 가짜 window 로 빌드본(dist)의 인라인 스크립트를 돌린다(check-press.mjs 와 같은 방식). 화면은 실제 크롬으로 따로 본다.
//   ① lib/webgl.ts 의 측정: 없으면 __gl=false + <html class="nogl">, 있으면 잰 컨텍스트를 바로 놓는다, 한 페이지에서 한 번만
//   ② 홈 Hero3D: 없으면 iframe 을 만들지 않고 집 그림만 — 20초가 지나도 실패 문구·'불러오는 중'이 없다. 있으면 예전 그대로(iframe → 2.5초 그림 → 15초 문구)
//   ③ 분해 3D(Exploded): 없으면 iframe 을 떼어 받지 않는다
//   ④ 3D 칸에 data-gl 이 붙고, 전역 CSS 가 .nogl [data-gl] 을 숨긴다(/commercial/·/install/ 은 섹션째)
import { readFileSync, readdirSync } from 'node:fs';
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

function makeEnv({ gl }) {
  let now = 0, seq = 0; const timers = [];
  const el = (tag = 'div', id = '') => {
    const attrs = new Map(), cls = new Set();
    return {
      tagName: tag.toUpperCase(), id, dataset: {}, style: { setProperty() {} }, hidden: false, textContent: '', innerHTML: '',
      children: [], lastElementChild: null, scrollLeft: 0, scrollWidth: 0, clientWidth: 0, offsetWidth: 0, offsetTop: 0, offsetHeight: 0,
      classList: { add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)), contains: (c) => cls.has(c),
        toggle(c, on) { if (on === undefined) on = !cls.has(c); if (on) cls.add(c); else cls.delete(c); return on; } },
      setAttribute(k, v) { attrs.set(k, String(v)); }, getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute(k) { attrs.delete(k); }, hasAttribute: (k) => attrs.has(k),
      toggleAttribute(k, on) { if (on === undefined) on = !attrs.has(k); if (on) attrs.set(k, ''); else attrs.delete(k); return !!on; },
      addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], contains: () => false, closest: () => null,
      appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
      remove() { this.removed = true; if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); },
      getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }), focus() {}, scrollBy() {},
      contentWindow: tag === 'iframe' ? { postMessage() {}, addEventListener() {} } : undefined,
    };
  };
  const byId = new Map();
  const $ = (id) => { if (!byId.has(id)) byId.set(id, el('div', id)); return byId.get(id); };
  $('failBox').hidden = true;   // 마크업 그대로(hidden)
  const root = el('html');
  const canvas = { got: [], lost: 0, getContext(t) { this.got.push(t); return gl && t === gl ? { getExtension: () => ({ loseContext: () => { canvas.lost++; } }) } : null; } };
  const document = {
    documentElement: root, visibilityState: 'visible', activeElement: null, addEventListener() {},
    getElementById: $, querySelector: (s) => (s === '.h3-kicker' ? $('kicker') : null), querySelectorAll: () => [],
    createElement: (t) => (t === 'canvas' ? canvas : el(t)),
  };
  const ctx = {
    document, innerHeight: 800, navigator: {}, CSS: { escape: (s) => s }, Event: class { constructor(t) { this.type = t; } },
    performance: { now: () => now }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    ResizeObserver: class { observe() {} }, IntersectionObserver: class { observe() {} },
    getComputedStyle: () => ({ translate: 'none' }), addEventListener() {}, dispatchEvent() {},
    setTimeout: (fn, ms = 0) => { timers.push({ at: now + ms, fn, id: ++seq }); return seq; },
    clearTimeout: (id) => { const k = timers.findIndex((t) => t.id === id); if (k >= 0) timers.splice(k, 1); },
    requestAnimationFrame: (fn) => ctx.setTimeout(() => fn(now), 16),
  };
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
  assert.ok(!e.$('failBox').hidden, 'WebGL 있음: 15초 안에 ready 가 없으면 실패 판(네트워크 실패용)');
  assert.match(e.$('failT').textContent, FAIL);
}

// ③ 분해 3D
for (const [gl, kept] of [[null, false], ['webgl', true]]) {
  const e = makeEnv({ gl });
  const frame = e.$('home-exploded-frame'), panel = e.$('home-exploded-panel');
  panel.appendChild(frame);
  e.run(PROBE); e.run(EXPLODED);
  e.advance(20000);
  assert.equal(!frame.removed, kept, `분해 3D iframe ${kept ? '남김' : '뗌'} (gl=${gl})`);
  assert.ok(!panel.hasAttribute('data-fail'), `분해 3D: 보이기 전에는 실패로 찍지 않는다 (gl=${gl})`);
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
assert.match(home, /id="home-exploded"(?![^>]*data-gl)/, '홈 분해 3D: 설명이 있어 섹션은 남긴다');
assert.match(home, /class="ex-row[^"]*" data-gl/, '홈 분해 3D: 3D·사진 칸은 숨긴다');
for (const p of ['care/index.html', 'commercial/index.html']) assert.match(html(p), /id="[a-z]+-exploded" data-gl/, `${p}: 제목뿐인 분해 3D 는 섹션째`);

console.log('check-3d-nogl: ok');
