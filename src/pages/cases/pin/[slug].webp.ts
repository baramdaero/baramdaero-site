// 지도 말풍선에 들어가는 작은 단지 사진(약 5KB). 원본(35~180KB)을 그대로 쓰면 첫 화면이 무거워진다
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { aptSlug } from '../../../lib/caselog';

export async function getStaticPaths() {
  const cover = new Map<string, string>(); // 단지마다 가장 최근 사진 하나
  for (const e of (await getCollection('cases', (x) => !x.data.sample)).sort((a, b) => +b.data.date - +a.data.date))
    if (e.data.apt && e.data.cover && !cover.has(aptSlug(e.data.apt))) cover.set(aptSlug(e.data.apt), e.data.cover);
  return [...cover].map(([slug, file]) => ({ params: { slug }, props: { file } }));
}
/** 저장소에 있으면 그 파일, 없으면 사진 창고에서 받는다. 어디에도 없으면 빌드를 멈춘다 */
async function photo(file: string) {
  if (existsSync(`public${file}`)) return `public${file}`;
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://photos.baramdaero.com' + encodeURI(file), { signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (r?.ok) return Buffer.from(await r.arrayBuffer());
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
  }
  throw new Error(`사진이 저장소에도 창고에도 없다: ${file}`);
}
export const GET: APIRoute = async ({ props }) => {
  const body = await sharp(await photo(props.file)).resize(176, 132, { fit: 'cover' }).webp({ quality: 70 }).toBuffer();
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/webp' } });
};
