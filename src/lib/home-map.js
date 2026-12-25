// 홈 시공사례 구역(components/v2/HomeCases.astro)의 지도 자리 — 그림을 찍는 scripts/shoot-home-map.mjs 와 말풍선 자리 계산이 같이 읽는다.
// w·h = 찍는 크기(css px, 곧 그림의 비율), lng·lat·zoom = 그림 한가운데와 확대. 이 값을 바꾸면 그림도 다시 찍는다(안 그러면 말풍선이 어긋난다)
export const HOME_MAP = {
  wide: { w: 1440, h: 720, lng: 126.343, lat: 37.499, zoom: 9.136 },   // 768px 부터 — 왼쪽 바다 위에 글자가 놓인다
  phone: { w: 490, h: 680, lng: 126.88, lat: 37.743, zoom: 8.428 },    // 휴대폰 — 위쪽에 글자가 놓인다
};
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI);
/** 경도·위도 → 그림 안의 자리 [가로, 세로](0~1) */
export const place = (v, [lng, lat]) => {
  const k = (512 * 2 ** v.zoom) / 360;
  return [0.5 + ((lng - v.lng) * k) / v.w, 0.5 - ((merc(lat) - merc(v.lat)) * k) / v.h];
};
