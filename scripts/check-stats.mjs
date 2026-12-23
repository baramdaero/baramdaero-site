// dist/stats.json 이 화면에 보이는 숫자와 같은지 본다 — 빌드 뒤: node scripts/check-stats.mjs [dist 폴더]
// 쇼핑몰 홈이 이 파일을 읽어 숫자를 채우므로, 화면과 갈라지면 쇼핑몰에 틀린 숫자가 나간다.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const dist = process.argv[2] || 'dist';
const read = (p) => fs.readFileSync(`${dist}/${p}`, 'utf8');
const s = JSON.parse(read('stats.json'));

assert.deepEqual(Object.keys(s).sort(), ['photoCases', 'recentYearUnits', 'totalUnits'], 'stats.json 칸 이름');
const m = read('cases/index.html').match(/data-list-count[^>]*>([\d,]+)건/);
assert.ok(m, '/cases/ 의 사진 사례 숫자를 못 찾음');
assert.equal(s.photoCases, Number(m[1].replace(/,/g, '')), 'photoCases ≠ /cases/ 사진 사례');
// 홈 큰 숫자는 총 시공 대수다. 최근 1년 대수는 쇼핑몰 화면이 바뀔 때까지 stats.json 에만 남고 화면에는 나오지 않는다(2026-12-22 대표)
const home = read('index.html'), withComma = (n) => n.toLocaleString('en-US');
assert.ok(home.includes(withComma(s.totalUnits)), 'totalUnits 가 홈 실적에 없음');
assert.ok(!home.includes(withComma(s.recentYearUnits)), '최근 1년 대수가 홈 화면에 남았다');
// 총 시공 대수 = 2026-10-02 까지의 누계 + 그 뒤 시공 기록의 설치 대수, 100 단위로 내린다
const log = JSON.parse(fs.readFileSync(new URL('../src/content/site/case-log.json', import.meta.url), 'utf8')).records;
const since = log.filter((r) => r.t === '설치' && r.d > '2026-10-02').reduce((a, r) => a + (r.u ?? 0), 0);
assert.equal(s.totalUnits, Math.floor((27530 + since) / 100) * 100, '총 시공 대수 산식');
// 사례 첫 화면 — 맨 위 누적 건수(지도에 있는 서울·경기·인천), 단지 수, 거르기 아래 줄이 공개 기록과 같다
const cases = read('cases/index.html'), n = withComma(s.photoCases), all = withComma(log.length);
const text = cases.replace(/<[^>]+>/g, ''), onMap = new Set(JSON.parse(fs.readFileSync(new URL('../src/content/site/metro-map.json', import.meta.url), 'utf8')).apt.map((a) => a.slug));
const metro = withComma(log.filter((r) => onMap.has(r.r)).length);
const apts = withComma(new Set(log.filter((r) => r.slug).map((r) => r.slug)).size);
assert.ok(text.includes(`경기·인천, 누적 ${metro}건`), `/cases/ 맨 위 누적 ≠ 공개 기록 ${metro}건`);
assert.ok(text.includes(`${apts}개 단지의`), `/cases/ 단지 수 ≠ 공개 기록 ${apts}곳`);
assert.match(cases, new RegExp(`data-case-sum[^>]*>사진 사례 ${n}건 · 전체 기록 ${all}건<`), '/cases/ 거르기 아래 숫자');
// 홈 시공사례 구역 — 구역 전체와 버튼은 /cases/ 로, 말풍선은 그 지역을 고른 /cases/ 로. 건수는 /cases/ 지도와 같고 총 건수는 적지 않는다(2026-12-23 작업 지시)
const hc = home.match(/<section class="hc"[\s\S]*?<\/section>/)?.[0] ?? '';
assert.equal((hc.match(/href="\/cases\/"/g) ?? []).length, 2, '홈 시공사례 구역의 /cases/ 링크(구역 전체 · 버튼)');
const gus = new Map(JSON.parse(read('cases/live.json')).gus.map((g) => [g[4], g]));
const pins = [...hc.matchAll(/<li(?: class="([^"]*)")?[^>]*>\s*<a href="\/cases\/\?r=([^"]+)" aria-label="([^"]+)"[\s\S]*?<img src="([^"]+)"[\s\S]*?<strong[^>]*>([\d,]+)건/g)]
  .map(([, only = '', r, name, img, n]) => ({ only, r: decodeURIComponent(r), name, img: decodeURIComponent(img), n }));
const seen = (off) => pins.filter((p) => !p.only.includes(off)).length;
assert.equal(seen('is-phone'), 6, '홈 말풍선(넓은 화면) 6곳'); assert.equal(seen('is-wide'), 4, '홈 말풍선(휴대폰) 4곳');
for (const p of pins) {
  assert.equal(p.n, withComma(gus.get(p.r)?.[3] ?? -1), `홈 말풍선 건수 ≠ /cases/ 지도: ${p.r}`);
  assert.equal(p.name, `${p.r} 시공 ${p.n}건`, '홈 말풍선 이름');
  assert.ok(fs.existsSync(`${dist}${p.img}`), `홈 말풍선 사진 없음: ${p.img}`);
}
for (const t of [metro, all]) assert.ok(!hc.includes(t), `홈 시공사례 구역에 총 건수 ${t} 가 있다`);
console.log(`stats.json 통과: 총 시공 ${withComma(s.totalUnits)}대 · 시공 기록 ${all}건 · 사진 사례 ${n}건`);
