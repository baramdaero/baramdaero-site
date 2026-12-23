// 그림 지도(CaseMap)의 단지 자리 — [x, y, 단지명, 단지 주소, 동, 건수, 사진 사례 수, 대표 사진, 지역]. 첫 화면을 무겁게 하지 않게 따로 받는다.
// 자리는 metro-pins.json(OpenStreetMap 의 단지 자리와 이름이 맞은 곳만). 자리를 못 찾은 단지는 핀 없이 찾기·목록에만 나온다
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { COMPLEXES, aptSlug } from '../../lib/caselog';
import pins from '../../content/site/metro-pins.json';

export const GET: APIRoute = async () => {
  const at = new Map(Object.entries(pins as Record<string, [number, number]>).map(([k, v]) => [aptSlug(k), v]));
  const photos = new Map<string, string[]>();
  for (const e of (await getCollection('cases', (x) => !x.data.sample)).sort((a, b) => +b.data.date - +a.data.date)) {
    const s = e.data.apt; if (!s || !e.data.cover) continue;
    const k = aptSlug(s); photos.set(k, [...(photos.get(k) ?? []), e.data.cover]);
  }
  const rows = COMPLEXES.filter((c) => at.has(c.slug)).map((c) => { const p = photos.get(c.slug) ?? []; return [...at.get(c.slug)!, c.name, c.slug, c.dong ?? '', c.records.length, p.length, p[0] ?? '', c.region]; });
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
