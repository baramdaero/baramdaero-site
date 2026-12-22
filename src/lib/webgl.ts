// WebGL 을 쓸 수 있는지 페이지에서 한 번만 잰다(2026-12-17). 크롬 '그래픽 가속 사용'을 끄면(넷플릭스 안내로 흔히 끈다) WebGL 이 아예 없어
// 3D 는 몇 번을 다시 불러도 안 뜬다 — 그때 손님에게는 오류 문구 대신 고정 그림(홈 집 = Hero3D, 분해도 = Exploded), 공간 3D 칸은 통째로 숨긴다(SpaceViewer).
// 결과는 한 곳: window.__gl(true/false), 없으면 <html class="nogl"> 이고 [data-gl] 이 붙은 것을 global.css 가 숨긴다.
// 3D 컴포넌트마다 그 마크업 앞에 is:inline 으로 넣는다(그려지기 전에 숨겨야 칸이 떴다 사라지지 않는다). 한 페이지에 여럿이어도 한 번만 잰다.
// 잰 컨텍스트는 바로 놓는다(브라우저가 한꺼번에 쥘 수 있는 수가 정해져 있다).
export const GL_PROBE = `if (window.__gl === undefined) {
  const c = document.createElement('canvas');
  let g = null;
  try { g = c.getContext('webgl2') || c.getContext('webgl'); } catch (e) {}
  const x = g && g.getExtension('WEBGL_lose_context');
  if (x) x.loseContext();
  window.__gl = !!g;
  if (!g) document.documentElement.classList.add('nogl');
}`;
