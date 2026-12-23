// 실제 지도에 얹는 시공 자료 — 시·구, 동, 단지 세 단계. 자리는 metro-pins.json(이름이 맞은 단지만)
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { COMPLEXES, REGIONS, aptSlug, group } from '../../lib/caselog';
import { pinAt as at, midOf, faceOf } from '../../lib/metro-spots';

export const GET: APIRoute = async () => {
  const photos = new Map<string, number>(); // 단지별 사진 사례 수
  for (const e of await getCollection('cases', (x) => !x.data.sample)) if (e.data.apt && e.data.cover) photos.set(aptSlug(e.data.apt), (photos.get(aptSlug(e.data.apt)) ?? 0) + 1);
  const face = (cs: typeof COMPLEXES) => faceOf(cs, photos);
  const placed = COMPLEXES.filter((c) => at.has(c.slug));
  // 한 줄 = [경도, 위도, 이름, 건수, 주소(또는 지역), 위치, 사진 사례 수, 대표 사진]
  const apts = placed.map((c) => [...at.get(c.slug)!, c.name.replace(/\s*아파트$/, ''), c.records.length, c.slug, `${c.region} ${c.dong}`, photos.get(c.slug) ?? 0]);
  const dongs = [...group(placed, (c) => `${c.region} ${c.dong}`)].map(([k, cs]) => {
    const all = COMPLEXES.filter((c) => `${c.region} ${c.dong}` === k);
    return [...midOf(cs), cs[0].dong, all.reduce((n, c) => n + c.records.length, 0), k, '', 0, face(cs)];
  });
  const gus = REGIONS.map((g) => ({ g, cs: g.complexes.filter((c) => at.has(c.slug)) })).filter((x) => x.cs.length)
    .map(({ g, cs }) => [...midOf(cs), g.region.split(' ').slice(1).join(' '), g.records.length, g.region, '', 0, face(cs)]);
  return new Response(JSON.stringify({ gus, dongs, apts }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
