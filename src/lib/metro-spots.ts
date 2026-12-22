import type { CollectionEntry } from 'astro:content';
import metro from '../content/site/metro-map.json';
import { REGIONS, stats, fmtYm, ymOf, regionSlug } from './caselog';

// 첫 화면 지도 — 광고로 들어온 사람이 '우리 동네도 했네'를 먼저 본다(2026-12-22 대표). 시·구를 누르면 그 동네 지도(cases/map)나 지역 기록으로 간다.
// 지도에 그릴 수 있는 서울·경기·인천만 센다(그 밖의 지역 기록은 아래 목록에 그대로 있다)
/** 동네 지도 화면(/cases/map/{지역}/)이 있는 곳과 그 화면의 묶어 보기 단추 — 한 줄 더하면 화면이 하나 생긴다. 위례는 동이 장지동이라 단지명으로 가른다 */
export const AREA_MAPS: Record<string, { label: string; has: (dong: string, name: string) => boolean }[]> = {
  '서울-송파': [
    { label: '잠실·신천', has: (d) => ['잠실동', '신천동', '석촌동'].includes(d) },
    { label: '가락·송파', has: (d) => ['가락동', '송파동', '방이동', '오금동'].includes(d) },
    { label: '문정·장지', has: (d, n) => ['문정동', '장지동'].includes(d) && !n.includes('위례') },
    { label: '거여·위례', has: (d, n) => ['거여동', '마천동'].includes(d) || n.includes('위례') },
  ],
};
/** metro-map.json 의 그림 좌표 → 경도·위도(지도를 만들 때 쓴 식의 거꾸로) */
const K = Math.cos((37.45 * Math.PI) / 180), S = 1000 / ((127.72 - 126.28) * K);
export const geo = ([x, y]: [number, number]) => [+(x / (K * S) + 126.28).toFixed(5), +(38.12 - y / S).toFixed(5)] as [number, number];
const shapeOf = new Map(metro.apt.map((a) => [a.slug, a]));
export function metroMap(entries: CollectionEntry<'cases'>[]) {
  const onMap = REGIONS.filter((g) => shapeOf.has(g.region)).sort((a, b) => b.records.length - a.records.length);
  const mapTotal = onMap.reduce((n, g) => n + g.records.length, 0);
  const mapFirst = onMap.flatMap((g) => g.records.map((x) => x.d)).sort()[0];
  const mapSpots = onMap.map((g) => {
    const gs = stats(g.records), at = shapeOf.get(g.region)!, ph = entries.filter((e) => e.data.region === g.region), own = regionSlug(g.region) in AREA_MAPS;
    const short = g.region.split(' ').slice(1).join(' ');
    return { key: g.region, name: g.region, label: short, about: [g.complexes.length ? `단지 ${g.complexes.length}곳` : '', ph.length ? `사진 사례 ${ph.length}건` : ''].filter(Boolean).join(' · '), n: gs.n,
      stat: `시공 ${gs.n}건`, last: `최근 ${fmtYm(ymOf(gs.last))}`, cover: ph[0]?.data.cover ?? '', href: own ? `/cases/map/${regionSlug(g.region)}/` : `/cases/region/${regionSlug(g.region)}/`,
      go: own ? `${short} 시공 지도 보기` : `${short} 시공 기록 보기`, x: at.x, y: at.y, d: at.d };
  });
  // 묶어 보기 — span 은 실제 지도(LiveMap)의 경도·위도, box 는 그림 지도(CaseMap)의 상자.
  // 상자 — 가운데 점들이 들어가는 네모. '전체'는 20건이 넘는 곳까지(가평·안성처럼 먼 곳까지 넣으면 서울이 너무 작아진다)
  const boxOf = (f: (s: (typeof mapSpots)[number]) => boolean, pad: number) => {
    const m = mapSpots.filter(f), xs = m.map((s) => s.x), ys = m.map((s) => s.y);
    return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad].map((v) => Math.round(v)).join(' ');
  };
  const sumOf = (p: string) => mapSpots.filter((s) => s.key.startsWith(p)).reduce((n, s) => n + s.n, 0);
  const mapAreas = [
    { label: '전체', span: '126.55,37.2,127.25,37.78', box: boxOf((s) => s.n >= 20, 50), n: mapTotal },
    { label: '서울', span: '126.79,37.44,127.17,37.68', box: boxOf((s) => s.key.startsWith('서울'), 26), n: sumOf('서울') },
    { label: '경기 남부', span: '126.8,37.16,127.2,37.46', box: boxOf((s) => ['경기 광명', '경기 성남', '경기 용인', '경기 화성', '경기 시흥', '경기 하남'].includes(s.key), 40), n: mapSpots.filter((s) => s.key.startsWith('경기') && s.y > 470).reduce((n, s) => n + s.n, 0) },
    { label: '경기 북부', span: '126.62,37.57,127.24,37.85', box: boxOf((s) => ['경기 파주', '경기 김포', '경기 남양주', '경기 고양'].includes(s.key), 50), n: mapSpots.filter((s) => s.key.startsWith('경기') && s.y <= 470).reduce((n, s) => n + s.n, 0) },
    { label: '인천', span: '126.52,37.36,126.78,37.62', box: boxOf((s) => s.key.startsWith('인천') && s.key !== '인천 강화', 50), n: sumOf('인천') },
  ];
  return { onMap, mapTotal, mapFirst, mapSpots, mapAreas };
}
