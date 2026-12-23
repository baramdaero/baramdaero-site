// 지도 말풍선에 들어가는 작은 단지 사진(약 5KB). 원본(35~180KB)을 그대로 쓰면 첫 화면이 무거워진다
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { aptSlug } from '../../../lib/caselog';

export async function getStaticPaths() {
  const cover = new Map<string, string>(); // 단지마다 가장 최근 사진 하나
  for (const e of (await getCollection('cases', (x) => !x.data.sample)).sort((a, b) => +b.data.date - +a.data.date))
    if (e.data.apt && e.data.cover && !cover.has(aptSlug(e.data.apt))) cover.set(aptSlug(e.data.apt), e.data.cover);
  return [...cover].map(([slug, file]) => ({ params: { slug }, props: { file } }));
}
export const GET: APIRoute = async ({ props }) => {
  const body = await sharp(`public${props.file}`).resize(176, 132, { fit: 'cover' }).webp({ quality: 70 }).toBuffer();
  return new Response(new Uint8Array(body), { headers: { 'Content-Type': 'image/webp' } });
};
