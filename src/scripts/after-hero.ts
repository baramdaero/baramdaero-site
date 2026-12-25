// 홈 아래쪽 무거운 것(시공사례 지도 그림·분해 3D·로고 띠·회사소개 사진)을 첫 화면 집 3D 와 같이 받지 않게 늦춘다(2026-12-14).
// 같이 받으면 대역을 나눠 느린 망(1.6Mbps)에서 집 3D 의 ready 가 3초쯤 늦었고, 그 사이 정지 그림만 보였다(390폭 실측).
// [data-after-hero] 묶음 안의 [data-src](img·iframe)에 src 를 넣는 때:
//   - 묶음이 화면 두 장 거리 안에 오고, 집 3D 가 떴거나 못 떴을 때(Hero3D 가 window.__h3done · 'h3:settled' 로 알린다)
//   - 묶음이 화면에 보이면 바로(집 3D 를 기다리지 않는다)
// 집 3D 가 없는 쪽은 거리만 본다. 묶음째 받으므로 가로로 잘린 흐르는 로고도 한꺼번에 받는다(loading=lazy 는 보이는 몇 장만 받는다).
const load = (box: Element) => {
  for (const el of box.querySelectorAll<HTMLSourceElement>('source[data-srcset]')) { el.srcset = el.dataset.srcset!; el.removeAttribute('data-srcset'); } // <picture> 는 img 보다 먼저 — 넓은 그림을 헛받지 않게
  for (const el of box.querySelectorAll<HTMLImageElement | HTMLIFrameElement>('[data-src]')) { el.src = el.dataset.src!; el.removeAttribute('data-src'); }
};
const afterHero = (cb: () => void) => ((window as any).__h3done || !document.getElementById('f-house') ? cb() : addEventListener('h3:settled', cb, { once: true }));
const watch = (box: Element, margin: string, go: () => void) => {
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: margin });
  io.observe(box);
};
for (const box of document.querySelectorAll('[data-after-hero]')) {
  watch(box, '0px 0px 200% 0px', () => afterHero(() => load(box)));
  watch(box, '0px', () => load(box));
}
