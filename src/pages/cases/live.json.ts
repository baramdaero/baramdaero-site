// 실제 지도에 얹는 시공 자료 — 시·구, 동, 단지 세 단계. 자리는 metro-pins.json(이름이 맞은 단지만)
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { COMPLEXES, REGIONS, aptSlug, group } from '../../lib/caselog';
import { geo } from '../../lib/metro-spots';
import pins from '../../content/site/metro-pins.json';

const mean = (a: [number, number][]) => [0, 1].map((i) => +(a.reduce((t, p) => t + p[i], 0) / a.length).toFixed(5)) as [number, number];

export const GET: APIRoute = async () => {
  const at = new Map(Object.entries(pins as unknown as Record<string, [number, number]>).map(([k, v]) => [aptSlug(k), geo(v)]));
  const photos = new Map<string, number>(); // 단지별 사진 사례 수
  for (const e of await getCollection('cases', (x) => !x.data.sample)) if (e.data.apt && e.data.cover) photos.set(aptSlug(e.data.apt), (photos.get(aptSlug(e.data.apt)) ?? 0) + 1);
  /** 묶음의 대표 사진 — 시공이 가장 많은 단지의 사진 */
  const face = (cs: typeof COMPLEXES) => cs.filter((c) => photos.has(c.slug)).sort((a, b) => b.records.length - a.records.length)[0]?.slug ?? '';
  const placed = COMPLEXES.filter((c) => at.has(c.slug));
  // 한 줄 = [경도, 위도, 이름, 건수, 주소(또는 지역), 위치, 사진 사례 수, 대표 사진]
  const apts = placed.map((c) => [...at.get(c.slug)!, c.name.replace(/\s*아파트$/, ''), c.records.length, c.slug, `${c.region} ${c.dong}`, photos.get(c.slug) ?? 0]);
  const dongs = [...group(placed, (c) => `${c.region} ${c.dong}`)].map(([k, cs]) => {
    const all = COMPLEXES.filter((c) => `${c.region} ${c.dong}` === k);
    return [...mean(cs.map((c) => at.get(c.slug)!)), cs[0].dong, all.reduce((n, c) => n + c.records.length, 0), k, '', 0, face(cs)];
  });
  const gus = REGIONS.map((g) => ({ g, cs: g.complexes.filter((c) => at.has(c.slug)) })).filter((x) => x.cs.length)
    .map(({ g, cs }) => [...mean(cs.map((c) => at.get(c.slug)!)), g.region.split(' ').slice(1).join(' '), g.records.length, g.region, '', 0, face(cs)]);
  return new Response(JSON.stringify({ gus, dongs, apts }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
