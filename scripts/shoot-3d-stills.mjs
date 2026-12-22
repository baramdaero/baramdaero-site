// 3D 뷰어의 고정 그림 찍기 — 3D(WebGL)가 안 되는 기기와 3D 를 못 받았을 때 그 자리에 띄운다: 분해 3D = Exploded.astro, 건물 전경 = SpaceViewer.astro.
// 뷰어(public/3d/parts/·commercial.html·office.html)를 고치거나 페이지에 기종을 더하면 다시 찍고, 나온 그림을 한 장씩 눈으로 본다:
//   node scripts/shoot-3d-stills.mjs [파일 이름 일부]      예) node scripts/shoot-3d-stills.mjs samsung-360
// 뷰어 파일은 그대로 두고, 분해 3D 는 내보내는 사본에서만 조작 단추·막대·이름 띠를 가린다. 건물은 사이트에 뜨는 첫 화면(embed) 그대로다. 배경은 비워 찍는다(칸 배경은 컴포넌트가 깐다).
// 시스템 크롬(다른 곳이면 CHROME=경로)과 astro 에 딸린 sharp 만 쓴다.
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const PUB = path.resolve(new URL('../public', import.meta.url).pathname);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
// 모양 셋 — 칸의 실제 크기(px)로 찍는다. phone 은 이름표 없이(번호만 남으면 뜻이 없다), 부품이 크게 보이게 더 비스듬히 본다
const SHAPES = {
  wide: { w: 1080, h: 608, dpr: 2 },    // /care/·/commercial/ PC
  card: { w: 722, h: 588, dpr: 2 },     // 홈 PC(왼쪽에 사진 두 장)
  phone: { w: 308, h: 350, dpr: 3 },    // 1024px 아래 모든 화면
  'poster-wide': { w: 1080, h: 675, dpr: 2 },      // 건물 전경 — 768px 부터(16:10)
  'poster-portrait': { w: 350, h: 438, dpr: 3 },   // 건물 전경 — 휴대폰(4:5)
};
const LIST = {   // 페이지의 items 와 같아야 한다 — npm run test:nogl 이 빠진 그림을 잡는다
  'samsung-1way-AJ072BN1PBC1': ['card', 'wide', 'phone'],
  'lg-1way-RNQ0231C2SP': ['card', 'phone'],
  'lg-2way-RNW0721G2S': ['wide', 'phone'],
  'samsung-4way-AC060CN4PBH1': ['wide', 'phone'],
  'samsung-360-AC110CN6PBH1': ['wide', 'phone'],
  'samsung-wall-AR06T9170HNQ': ['wide', 'phone'],
  'samsung-stand-AF25DX934WAN': ['wide', 'phone'],
  commercial: ['poster-wide', 'poster-portrait'],
  office: ['poster-wide', 'poster-portrait'],
};
const isBuilding = (shape) => shape.startsWith('poster-');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
const HIDE = `html,body,#view{background:transparent!important} #bar{display:none!important} *{transition:none!important}`;   // 이름표가 옅어졌다 나타나는 도중에 찍히지 않게 전환도 끈다
const swap = (s, from, to, n = 1) => { assert.equal(s.split(from).length - 1, n, `뷰어가 바뀌었다 — '${from}' 이 ${n}곳이 아니다`); return s.replaceAll(from, to); };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/shot') {   // 뷰어는 iframe 안에서 칸 크기 그대로 — 창 크기에 휘둘리지 않는다
      const shape = url.searchParams.get('shape'), file = url.searchParams.get('file'), { w, h } = SHAPES[shape];
      res.setHeader('content-type', TYPES['.html']);
      return res.end(`<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><iframe style="display:block;border:0;width:${w}px;height:${h}px" src="${isBuilding(shape) ? `/3d/${file}.html?embed` : `/3d/parts/${file}.html?embed&theme=light&shape=${shape}`}"></iframe>`);
    }
    const file = path.join(PUB, path.normalize(url.pathname));
    let body = await readFile(file);
    if (url.searchParams.has('shape')) {
      const phone = url.searchParams.get('shape') === 'phone';
      body = swap(body.toString(), 'const numOnlyAt = W => W < 620 || order.length / W > 0.0185;', 'const numOnlyAt = () => false;');   // 이름표는 늘 이름까지, 이름 띠는 없이
      body = swap(body, 'H - 110', 'H - 44', 2);   // 가린 조작 줄 자리까지 이름표를 내린다 — 부품을 덜 덮는다
      if (phone) {   // 오른쪽 끝은 옅게 푼다(아래 canvas 마스크) — 칸이 그림보다 넓은 태블릿 폭에서 그림자가 잘린 선으로 보였다
        body = swap(body, 'new THREE.Vector3(0.52*FRONT, 0.30, 0.80)', 'new THREE.Vector3(0.80*FRONT, 0.45, 0.60)');
        body = swap(body, 'camera.aspect < 1 ? 0.5 : 0.58', '0.72');   // 이름표 자리를 비우지 않는다
      }
      body = swap(body, '</head>', `<style>${HIDE}${phone ? ' #callouts{display:none} canvas{-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent)}' : ''}</style></head>`);
    }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch (e) { console.error(req.url, e.message); res.statusCode = 404; res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const only = process.argv[2] || '';
const tmp = await mkdtemp(path.join(tmpdir(), 'stills-'));
await mkdir(path.join(PUB, '3d/parts/still'), { recursive: true });
let total = 0;
for (const [file, shapes] of Object.entries(LIST).filter(([f]) => f.includes(only))) for (const shape of shapes) {
  const { w, h, dpr } = SHAPES[shape], png = path.join(tmp, `${file}-${shape}.png`);
  await promisify(execFile)(CHROME, ['--headless', `--user-data-dir=${tmp}/profile`, `--screenshot=${png}`, '--default-background-color=00000000', '--hide-scrollbars',
    `--window-size=1200,800`, `--force-device-scale-factor=${dpr}`, '--virtual-time-budget=8000', `http://127.0.0.1:${server.address().port}/shot?file=${file}&shape=${shape}`], { timeout: 90000 });
  const out = path.join(PUB, '3d', isBuilding(shape) ? shape.replace('poster', `poster-${file}`) + '.webp' : `parts/still/${file}-${shape}.webp`);
  const { size } = await sharp(png).extract({ left: 0, top: 0, width: w * dpr, height: h * dpr }).webp({ quality: 78, alphaQuality: 85, effort: 6 }).toFile(out);
  total += size; console.log(path.basename(out), `${(size / 1024).toFixed(0)}KB`);
}
console.log(`합계 ${(total / 1024).toFixed(0)}KB`);
await rm(tmp, { recursive: true, force: true });
server.close();
