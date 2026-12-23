// 홈 시공사례 구역의 바탕 지도 찍기 — /cases/ 의 실제 지도(LiveMap.astro)와 같은 색, 말풍선·점·글자 없이.
//   node scripts/shoot-home-map.mjs        → public/media/home-cases-map-{wide,phone}.webp
// 색은 LiveMap 의 paintLand 를 그대로 읽는다. 그 색이나 자리(src/lib/home-map.js)를 바꾸면 다시 찍고 눈으로 본다.
// 시스템 크롬(다른 곳이면 CHROME=경로)과 astro 에 딸린 sharp 만 쓴다. 지도 조각은 OpenFreeMap 에서 받는다(OpenStreetMap 자료 — 화면에 출처 표시 필수).
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { HOME_MAP } from '../src/lib/home-map.js';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname), PUB = path.join(ROOT, 'public');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DPR = 2, OUT = { wide: 2160, phone: 980 };   // 저장하는 가로 px
const TYPES = { '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const live = await readFile(path.join(ROOT, 'src/components/cases/LiveMap.astro'), 'utf8');
const from = live.indexOf('const paintLand ='), to = live.indexOf('const LIB =');
assert.ok(from > 0 && to > from, 'LiveMap.astro 에서 paintLand 를 찾지 못했다');
const paint = stripTypeScriptTypes(live.slice(from, to));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/shot') {
      const v = HOME_MAP[url.searchParams.get('v')];
      res.setHeader('content-type', 'text/html; charset=utf-8');
      return res.end(`<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/vendor/maplibre/maplibre-gl.css"><body style="margin:0"><div id="m" style="width:${v.w}px;height:${v.h}px"></div>
<script type="module">import * as ml from '/vendor/maplibre/maplibre-gl.mjs';${paint}
const style = paintLand(await (await fetch('/vendor/maplibre/style-color.json')).json());
style.layers = style.layers.filter((l) => l.type !== 'symbol'); // 호수 이름 하나가 덩그러니 남는다 — 글자·기호는 모두 뺀다
const map = new ml.Map({ container: 'm', style, center: [${v.lng}, ${v.lat}], zoom: ${v.zoom}, interactive: false, attributionControl: false, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true } });
const send = (b) => fetch('/done', { method: 'POST', body: b });
map.once('idle', () => map.getCanvas().toBlob(send, 'image/png')); map.on('error', (e) => console.error(e.error));</script>`);
    }
    if (url.pathname === '/done') { const parts = []; for await (const c of req) parts.push(c); res.end(); return got(Buffer.concat(parts)); }
    const file = path.join(PUB, path.normalize(url.pathname));
    const body = await readFile(file);
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream'); res.end(body);
  } catch (e) { console.error(req.url, e.message); res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

let got = () => {};
const tmp = await mkdtemp(path.join(tmpdir(), 'home-map-'));
for (const v of Object.keys(HOME_MAP)) {
  const shot = new Promise((r, no) => { got = r; setTimeout(() => no(new Error(`${v}: 60초 안에 지도를 다 받지 못했다`)), 60000).unref(); });
  const chrome = execFile(CHROME, ['--headless=new', `--user-data-dir=${tmp}/${v}`, '--no-first-run', '--window-size=1600,900', `--force-device-scale-factor=${DPR}`, `http://127.0.0.1:${server.address().port}/shot?v=${v}`]);
  try {
    const png = await shot, { w, h } = HOME_MAP[v], meta = await sharp(png).metadata();
    assert.deepEqual([meta.width, meta.height], [w * DPR, h * DPR], `${v}: 찍힌 크기가 다르다`);
    const out = path.join(PUB, `media/home-cases-map-${v}.webp`), { size, width, height } = await sharp(png).resize(OUT[v]).webp({ quality: 62, effort: 6 }).toFile(out);
    console.log(path.basename(out), `${width}×${height}`, `${(size / 1024).toFixed(0)}KB`);
  } finally { const end = new Promise((r) => chrome.once('exit', r)); chrome.kill(); await end; }
}
server.close();
await rm(tmp, { recursive: true, force: true, maxRetries: 5 });
