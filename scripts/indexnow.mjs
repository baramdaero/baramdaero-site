// 배포 후 '이번에 바뀐 페이지'만 IndexNow 로 알린다 — Bing(ChatGPT 검색)·Naver·Yandex 가 받는다.
// IndexNow 문서: 바뀌지 않은 주소를 다시 보내지 말 것. api.indexnow.org 한 곳에 보내면 참여 엔진(네이버 포함)에 공유된다.
// 바뀐 파일 목록은 CHANGED(줄바꿈 구분, deploy.yml 이 git diff 로 넘김) → 주소로 바꾸고, 사이트맵에 있는 것(공개된 것)만 보낸다.
// 키 파일은 public/<KEY>.txt (공개가 정상 — IndexNow 는 그 파일로 사이트 소유를 확인한다).
// 사용: CHANGED="$(git diff --name-only A B)" node scripts/indexnow.mjs [--dry]   |   node scripts/indexnow.mjs --selfcheck
//       node scripts/indexnow.mjs --all [--dry]   출시 날 한 번 — 사이트맵의 모든 주소를 보낸다
// 출시 전(src/config.js SEARCH_OPEN: false)에는 아무것도 보내지 않는다.
import assert from 'node:assert/strict';
import { SITE_CONFIG } from '../src/config.js';

const KEY = 'd908e0d13ce71309fe5c2e1238b5b70e';
const HOST = 'baramdaero.com';

/** 바뀐 파일 → 그 파일이 내용을 정하는 페이지 경로. 레이아웃·컴포넌트처럼 모든 쪽에 걸치는 변경은 '내용 변경'이 아니라 보내지 않는다 */
export function pathsFor(files) {
  const out = new Set();
  const SITE_JSON = { 'home.json': ['/'], 'brands.json': ['/'], 'faq.json': ['/faq/'], 'pricing.json': ['/care/'], 'standards.json': ['/install/', '/care/'] };
  for (const f of files) {   // 사례·글 주소는 Astro 가 소문자로 만든다 — 파일 이름의 영문 대문자(현대IPARK)를 그대로 찾으면 사이트맵에 없어 빠진다
    let m;
    if ((m = f.match(/^src\/content\/cases\/([^/]+)\.md$/))) out.add(`/cases/${m[1].toLowerCase()}/`).add('/cases/');
    else if ((m = f.match(/^src\/content\/blog\/([^/]+)\.md$/))) out.add(`/blog/${m[1].toLowerCase()}/`).add('/blog/');
    else if ((m = f.match(/^src\/content\/site\/([^/]+\.json)$/)) && SITE_JSON[m[1]]) SITE_JSON[m[1]].forEach((p) => out.add(p));
    else if (f === 'src/pages/index.astro') out.add('/');
    else if ((m = f.match(/^src\/pages\/([a-z-]+)\/index\.astro$/))) out.add(`/${m[1]}/`);
  }
  return [...out];
}

if (process.argv.includes('--selfcheck')) {
  assert.deepEqual(pathsFor(['src/content/cases/2026-09-21-경기김포-아파트-설치.md']).sort(), ['/cases/', '/cases/2026-09-21-경기김포-아파트-설치/'].sort());
  assert.deepEqual(pathsFor(['src/content/site/home.json', 'src/pages/index.astro']), ['/']);
  assert.deepEqual(pathsFor(['src/components/v2/Hero3D.astro', 'DESIGN.md']), [], '모든 쪽에 걸치는 변경은 보내지 않는다');
  assert.deepEqual(pathsFor(['src/pages/cases/index.astro']), ['/cases/']);
  assert.deepEqual(pathsFor(['src/content/cases/2026-10-29-현대IPARK-설치.md']).sort(), ['/cases/', '/cases/2026-10-29-현대ipark-설치/'].sort(), '주소는 소문자');
  console.log('indexnow selfcheck: 5/5 passed');
} else {
  if (!SITE_CONFIG.SEARCH_OPEN) { console.log('출시 전(SEARCH_OPEN: false) — 검색엔진에 알리지 않음'); process.exit(0); }
  const all = process.argv.includes('--all');
  const files = (process.env.CHANGED ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  const want = pathsFor(files);
  if (!all && !want.length) { console.log('바뀐 페이지 없음 — 보내지 않음'); process.exit(0); }
  // 사이트맵에 있는 주소만(초안·삭제된 쪽은 없다)
  const get = async (url) => (await fetch(url)).text();
  const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const index = await get(`https://${HOST}/sitemap-index.xml`);
  const live = new Map((await Promise.all(locs(index).map(get))).flatMap(locs).map((u) => [decodeURI(new URL(u).pathname), u]));
  const urls = all ? [...live.values()] : want.map((p) => live.get(p)).filter(Boolean);
  if (!urls.length) { console.log('공개된 페이지 변경 없음 — 보내지 않음'); process.exit(0); }
  if (process.argv.includes('--dry')) { console.log('[dry] 보낼 주소', urls.map((u) => decodeURI(new URL(u).pathname))); process.exit(0); }
  // 한 번에 10,000개까지(IndexNow 규격)
  for (let i = 0; i < urls.length; i += 10000) {
    const part = urls.slice(i, i + 10000);
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: part }),
    });
    console.log('api.indexnow.org', res.status, `${part.length}개`, all ? '(전체)' : part.map((u) => decodeURI(new URL(u).pathname)).join(' '));
  }
}
