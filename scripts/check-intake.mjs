// 견적·A/S 접수 검사 — src/lib/intake.ts 와 /quote/, 세척 가격이 한 곳에서만 나오는지
// 실행: npm run test:intake   (Node 22.18+: .ts 를 그대로 import 한다)
// 전송은 이 컴퓨터 안에 띄운 가짜 접수 서버로 실제로 해 본다. 진짜 접수 주소로는 보내지 않는다.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

// 모듈 불러오기 단계에서 window 를 건드리면 정적 빌드에서 깨진다 — 아래 import 가 통과하는 것 자체가 그 검사다
assert.equal(typeof window, 'undefined');
assert.equal(typeof document, 'undefined');
const { newReceiptId, intakeErrors, intakeSender, INTAKE_KINDS } = await import('../src/lib/intake.ts');
const { SITE_CONFIG } = await import('../src/config.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// ── 1. 접수번호 ─────────────────────────────────────────────
const ID_RE = /^\d{6}-[A-HJ-NP-Z2-9]{4}$/;
const kstDay = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(2).replace(/-/g, ''); // 따로 구한 한국 날짜

// 날짜는 한국시간 — 자정 경계·연말 경계. 기본값(지금)도 다른 방법으로 구한 한국 날짜와 같아야 한다
for (const [utc, day] of [
  ['2026-10-13T14:59:59Z', '261013'], // 한국 23:59:59
  ['2026-10-13T15:00:00Z', '261014'], // 한국 00:00:00
  ['2026-12-31T15:00:00Z', '270101'],
  ['2026-01-01T00:00:00Z', '260101'],
]) assert.equal(newReceiptId(new Date(utc)).slice(0, 6), day, utc);
assert.equal(newReceiptId().slice(0, 6), kstDay(new Date()));

// 형식·글자 — 1만 번. 0 O 1 I 는 나오지 않고, 32자가 네 자리 모두에서 골고루 나온다
const N = 10_000;
const ids = Array.from({ length: N }, () => newReceiptId(new Date('2026-10-13T03:00:00Z')));
for (const id of ids) assert.match(id, ID_RE, id);
const count = [0, 1, 2, 3].map(() => new Map());
for (const id of ids) [...id.slice(7)].forEach((c, i) => count[i].set(c, (count[i].get(c) ?? 0) + 1));
for (const m of count) {
  assert.equal(m.size, 32, '네 자리 모두 32자가 다 나와야 한다');
  for (const n of m.values()) assert.ok(Math.abs(n - N / 32) < 120, `한 글자가 치우쳤다: ${n}`); // 기대 312.5, 표준편차 약 17
}

// 유일성 — 뒤 4자는 32^4 = 1,048,576 가지(하루 20비트)라 같은 날 1만 번이면 겹침이 평균 48쌍 나오는 게 정상이다(생일 문제).
// '1만 번 충돌 없음'은 이 길이로는 성립하지 않는다. 여기서는 겹침이 확률 예상(≈48) 근처임을 본다 — 난수가 한곳에 몰리면 이 값이 크게 늘어난다.
// 하루 접수 수십 건에서 겹칠 확률은 n²/2,097,152 (30건 0.04%, 100건 0.5%)
const dup = N - new Set(ids).size;
assert.ok(dup < 150, `1만 번 중 겹침 ${dup}쌍 — 예상 약 48`);
// 날짜가 다르면 같은 글자여도 다른 번호다
assert.notEqual(newReceiptId(new Date('2026-10-13T03:00:00Z')).slice(0, 6), newReceiptId(new Date('2026-10-14T03:00:00Z')).slice(0, 6));

// 난수는 crypto 에서만 — Math.random 을 쓰면 여기서 터진다
{
  const real = Math.random;
  Math.random = () => { throw new Error('Math.random 사용'); };
  try { newReceiptId(); } finally { Math.random = real; }
}

// ── 2. 받는 주소 — 빈 값(배포 승인 전)이거나 웹앱 주소 형식 ────────────
const ENDPOINT_RE = /^$|^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
assert.ok(ENDPOINT_RE.test('') && ENDPOINT_RE.test('https://script.google.com/macros/s/AKfycbx-_0aZ/exec'));
for (const bad of [' ', 'https://intake.invalid/exec', 'http://script.google.com/macros/s/abc/exec', 'https://script.google.com/macros/s/abc/dev', 'https://script.google.com/macros/s//exec', 'https://script.google.com/macros/s/abc/exec?x=1', 'https://script.google.com/macros/s/abc/exec\n'])
  assert.ok(!ENDPOINT_RE.test(bad), `형식 밖이어야 한다: ${JSON.stringify(bad)}`);
assert.match(SITE_CONFIG.INTAKE_ENDPOINT, ENDPOINT_RE, 'config.js 의 INTAKE_ENDPOINT 는 빈 값이거나 https://script.google.com/macros/s/<id>/exec');

// ── 3. 필수 칸 ─────────────────────────────────────────────
const OK = { kind: 'A/S', name: '홍길동', phone: '010-1234-5678', region: '성남시 분당구', units: '', product: '', memo: '', path: '/quote/', agree: true, hp: '' };
assert.deepEqual(INTAKE_KINDS, ['상업용 설치', '상업용 관리·세척', '설치 1대·7대 이상', '가격 문의 상품', 'A/S', '주문·일정 문의'], '구분은 접수 서버가 받는 값과 같아야 한다');
for (const kind of INTAKE_KINDS) assert.deepEqual(intakeErrors({ ...OK, kind }), {}, kind);
for (const [name, bads] of Object.entries({
  kind: ['', '기타'], name: ['', '  '], phone: ['', '1234', '010-12', 'abc', '99-1234-5678'], region: ['', ' ', 'ab'], agree: [false],
})) for (const v of bads) assert.deepEqual(Object.keys(intakeErrors({ ...OK, [name]: v })), [name], `${name}=${JSON.stringify(v)}`);
for (const phone of ['01012345678', '02-123-4567', '031 123 4567', '+82 10-1234-5678', '1588-1234', '0507-1234-5678'])
  assert.deepEqual(intakeErrors({ ...OK, phone }), {}, `받아야 하는 번호: ${phone}`);
assert.deepEqual(Object.keys(intakeErrors({ kind: '', name: '', phone: '', region: '', agree: false, units: '', product: '', memo: '', path: '', hp: '' })),
  ['kind', 'name', 'phone', 'region', 'agree'], '빈 칸이 여럿이면 위에서부터 모두 알려 준다');

// ── 4. 전송 — 가짜 서버 ──────────────────────────────────────
const seen = [];
let reply = (res, body) => res.end(JSON.stringify({ ok: true, id: body.id }));
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const body = JSON.parse(raw);
    seen.push({ method: req.method, type: req.headers['content-type'], referer: req.headers.referer, cookie: req.headers.cookie, body });
    reply(res, body);
  });
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const URL_ = `http://127.0.0.1:${server.address().port}/exec`;
const json = (o) => (res) => res.end(JSON.stringify(o));

try {
  // 필수 칸이 비면 보내지 않는다
  const send = intakeSender(URL_, 300);
  let r = await send({ ...OK, phone: '' });
  assert.equal(r.ok, false); assert.equal(r.sent, false); assert.deepEqual(Object.keys(r.errors), ['phone']);
  assert.equal(seen.length, 0, '필수 칸이 비었는데 전송했다');

  // 실패 답 → 접수되지 않음. 실패를 성공으로 알리지 않는다
  for (const bad of [json({ ok: false, reason: 'limit' }), json({ ok: false, reason: 'error' }), json({ ok: 'true' }), json({}), json(null),
    (res) => res.end('<html>오류</html>'), (res) => res.end(''), (res) => { res.statusCode = 500; res.end('x'); }, (res) => res.destroy()]) {
    reply = bad;
    r = await send(OK);
    assert.equal(r.ok, false, '실패한 접수를 성공으로 알렸다'); assert.equal(r.sent, true); assert.deepEqual(r.errors, {});
  }
  // 서버가 짚은 칸은 그 칸의 오류로 보인다
  reply = json({ ok: false, reason: 'region' });
  r = await send(OK);
  assert.equal(r.ok, false); assert.deepEqual(Object.keys(r.errors), ['region']);
  // 모르는 이유·물려받은 이름(toString)은 칸 오류로 새지 않는다
  reply = json({ ok: false, reason: 'toString' });
  assert.deepEqual((await send(OK)).errors, {});

  // 시간 초과 — 답이 아예 없을 때와, 머리만 오고 본문이 안 올 때
  for (const slow of [() => {}, (res) => { res.writeHead(200); res.write('{"ok":'); }]) {
    reply = slow;
    const t = Date.now();
    r = await send(OK);
    assert.equal(r.ok, false); assert.equal(r.sent, true);
    assert.ok(Date.now() - t < 2000, '시간 초과가 걸리지 않았다');
  }

  // 다시 누르면 같은 접수번호로 간다. 성공은 { ok: true } 뿐
  reply = (res, body) => res.end(JSON.stringify({ ok: true, id: body.id }));
  r = await send({ ...OK, units: '8대', memo: '줄\n바꿈' });
  assert.equal(r.ok, true); assert.match(r.id, ID_RE);
  assert.equal(new Set(seen.map((s) => s.body.id)).size, 1, '다시 보낼 때 접수번호가 바뀌었다');
  assert.equal(seen.at(-1).body.id, r.id, '화면에 보이는 번호와 보낸 번호가 다르다');

  // 보내는 모양 — 사전 요청(OPTIONS) 없이 text/plain 한 번, 쿠키·주소 없음, 칸은 정한 것만
  for (const s of seen) {
    assert.equal(s.method, 'POST'); assert.match(s.type, /^text\/plain/); assert.equal(s.referer, undefined); assert.equal(s.cookie, undefined);
  }
  assert.deepEqual(seen.at(-1).body, { v: 2, id: r.id, ...OK, units: '8대', memo: '줄\n바꿈' });
  assert.deepEqual(Object.keys(seen.at(-1).body).sort(), ['agree', 'hp', 'id', 'kind', 'memo', 'name', 'path', 'phone', 'product', 'region', 'units', 'v']);

  // 보내는 동안 또 누르면 한 번만 간다
  const before = seen.length;
  const [a, b] = await Promise.all([send(OK), send(OK)]);
  assert.equal(a.ok, true); assert.equal(b, null); assert.equal(seen.length, before + 1, '두 번 보냈다');
  // 새로 연 화면은 새 번호
  assert.notEqual((await intakeSender(URL_)(OK)).id, r.id);
  // 받는 곳이 없으면 실패
  assert.equal((await intakeSender('http://127.0.0.1:1/')(OK)).ok, false);
} finally {
  server.closeAllConnections();
  server.close();
}
assert.match(read('src/lib/intake.ts'), /timeoutMs = 20_000/, '기다리는 시간은 20초');

// ── 5. /quote/ 화면 (소스 대조) ───────────────────────────────
const page = read('src/pages/quote/index.astro');
const script = page.slice(page.indexOf('<script>'), page.indexOf('</script>'));
// 완료 화면은 ok 일 때만 — 완료 글자는 스크립트가 아니라 template 에 있고, 넣는 자리는 if (r.ok) 안 한 곳이다
assert.equal(page.match(/접수되었습니다/g).length, 1);
assert.equal(script.match(/data-quote-done-tpl/g).length, 1);
const okAt = script.indexOf('if (r.ok) {');
assert.ok(okAt > 0 && script.indexOf('data-quote-done-tpl') > okAt && script.indexOf('return;', okAt) > script.indexOf('data-quote-done-tpl'), '완료 화면은 서버가 받았다고 답한 때만');
assert.ok(page.includes("'접수되지 않았습니다. 잠시 뒤 다시 눌러 주세요.'"));
assert.ok(page.includes('남겨 주신 연락처로 안내드리겠습니다.'));
assert.ok(/btn\.disabled = true;[\s\S]*await send\(v\);\s*btn\.disabled = false;/.test(script), '보내는 동안 버튼을 잠근다');
assert.match(page, /role="status" data-quote-done/);
// 칸마다 이름표·오류 자리·필수 표시
for (const n of ['name', 'phone', 'region']) {
  assert.match(page, new RegExp(`<label for="q-${n}">[^<]*<span class="quote-req">필수</span></label>`), n);
  assert.match(page, new RegExp(`<input id="q-${n}" name="${n}"[^>]*required[^>]*aria-describedby="err-${n}"`), n);
}
assert.match(page, /name="phone" type="tel" inputmode="tel"[^>]*autocomplete="tel"/);
assert.match(page, /id="err-kind"/); assert.match(page, /id="err-agree"/);
assert.match(page, /\[필수\] 개인정보 수집·이용에 동의합니다/);
for (const t of ['이름·상호, 연락처, 지역, 대수, 문의 내용', '견적 안내와 A/S 처리', '접수일부터 3년', '동의하지 않을 권리', 'href="/privacy/"']) assert.ok(page.includes(t), `동의 안내: ${t}`);
assert.ok(!/name="agree"[^>]*checked/.test(page), '동의는 미리 켜 두지 않는다');
// 스팸 칸은 사람·화면 읽기 프로그램·자동 완성에 걸리지 않는다
assert.match(page, /<div class="quote-hp" aria-hidden="true"><input name="hp" type="text" tabindex="-1" autocomplete="off" \/>/);
// 입력 글자 16px 이상(iOS 확대 방지)
assert.match(page, /font: inherit; font-size: 16px;/);
// 분석에는 구분만 간다 — 이름·연락처·내용은 넘기지 않는다
const ga = script.match(/gtag\?\.\(([^;]*)\);/g);
assert.deepEqual(ga, ["gtag?.('event', 'quote_submit', { inquiry_type: v.kind });"]);
// 답하는 시간·무상 약속, 사진 요구 없음
const visible = page.slice(page.lastIndexOf('---', page.indexOf('<Base')), page.indexOf('<script>')).replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
assert.ok(!/영업일|시간 안|이내에|당일|무상|사진|카카오|카톡|전화하/.test(visible), '접수 화면에 약속·사진 요구·전화 권유');
// 주소가 비면 폼 대신 이메일 — 못 받는 폼을 보여 주지 않는다. 시험 주소는 개발 서버에서만
assert.match(page, /SITE_CONFIG\.INTAKE_ENDPOINT \|\| \(import\.meta\.env\.DEV && process\.env\.INTAKE_TEST\) \|\| ''/);
assert.match(page, /\{endpoint \? \(/);
// 처리방침 — 동의 안내와 같은 항목·시기
const pv = read('src/pages/privacy/index.astro');
for (const t of ["'접수하기'를 누를 때 암호화된 통신", '견적·A/S 접수 화면에서 접수하시는 경우: 구분, 이름 또는 상호, 연락처, 지역(시·구), 대수, 문의 제품, 문의 내용', '문의를 받은 날부터 3년']) assert.ok(pv.includes(t), `처리방침: ${t}`);
assert.ok(!/카톡으로 접수하기|챗봇 접수 (기록|항목|대신)/.test(pv), '처리방침에 옛 챗봇 접수 문장');
// intake.ts 가 config.js 를 불러오면 번들에 설정 전체(법인 정보)가 남는다
assert.ok(!/config\.js/.test(read('src/lib/intake.ts').replace(/^\/\/.*$/gm, '')), 'intake.ts 는 config.js 를 불러오지 않는다');

// ── 6. 챗봇은 보내지 않는다 ────────────────────────────────────
const chat = read('src/components/Chatbot.astro');
assert.ok(!/INTAKE_ENDPOINT|recordIntake|intakeSender|fetch\(/.test(chat), '접수는 /quote/ 한 곳 — 챗봇은 고른 값만 넘긴다');

// ── 7. 세척 가격은 config.js 한 곳 ─────────────────────────────
const won = SITE_CONFIG.CLEAN_PRICES.map((c) => c.price);
assert.deepEqual(won, [65000, 85000, 115000, 115000, 115000, 170000]);
const walk = (d) => readdirSync(new URL(`../${d}`, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const forms = [...new Set(won)].flatMap((n) => [String(n), n.toLocaleString('en-US'), `${n / 10000}만`]);
// 사례·블로그 본문은 그때의 기록이라 뺀다. 숫자 양옆이 숫자·쉼표면 다른 값(1,165,000 등)이다
const strays = walk('src').filter((f) => /\.(astro|ts|js|json|mjs)$/.test(f) && f !== 'src/config.js' && !/\/legacy\/|case-log\.json/.test(f))
  .flatMap((f) => forms.filter((n) => new RegExp(`(^|[^\\d,.])${n}(?![\\d,])`).test(read(f))).map((n) => `${f}: ${n}`));
assert.deepEqual(strays, [], '세척 가격을 config.js 밖에 직접 적었다');

console.log(`intake: 통과 — 접수번호 ${N}건 형식·분포(같은 날 겹침 ${dup}쌍), 주소 형식, 필수 칸, 가짜 서버 전송(성공·실패 답 9가지·시간 초과 2가지·같은 번호 재전송·동시 누름), /quote/ 화면, 처리방침, 세척 가격 한 곳`);
