// 숫자만 담은 작은 파일 — 쇼핑몰(아임웹) 홈이 이 값으로 숫자 줄을 채운다(손으로 옮겨 적지 않으려고).
// photoCases = /cases/ '사진 사례 N건'과 같은 셈(sample 제외), totalUnits = 홈 '총 시공 대수'(2026-12-22).
// recentYearUnits 는 쇼핑몰 위젯이 totalUnits 로 바뀔 때까지만 남긴다 — 사이트 화면에는 쓰지 않는다.
// 이름을 바꾸면 쇼핑몰 홈 위젯의 data-bdx-stat 값도 같이 바꾼다. 검사: npm run build 뒤 npm run test:stats
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { loadTrust } from '../lib/trust.ts';

export const GET: APIRoute = async () => {
  const { statsTotal, recentYearUnits } = loadTrust();
  const body: Record<string, number> = {
    photoCases: (await getCollection('cases')).filter((e) => !e.data.sample).length,
  };
  if (statsTotal) body.totalUnits = statsTotal.value;
  if (recentYearUnits) body.recentYearUnits = recentYearUnits;
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
