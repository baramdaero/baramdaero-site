// 스토어 분해세척 상품에서만 실행. 판매 상태와 가격은 스토어가 관리한다.
(() => {
  if (location.hostname !== 'shop.baramdaero.com' || new URLSearchParams(location.search).get('idx') !== '24') return;
  const shop = document.querySelector('#prod_detail[data-oms-prod-name="에어컨 분해세척"]');
  const form = shop?.querySelector('#prod_goods_form');
  const intro = form?.querySelector('.goods_summary .fr-view');
  if (!intro || shop.classList.contains('care24')) return;
  shop.classList.add('care24');
  const paused = !!form.querySelector('.prod_icon.sold_out');
  const css = document.createElement('style');
  css.textContent = `
    #prod_detail.care24 #prod_goods_form:has(.prod_icon.sold_out) .opt-group,
    #prod_detail.care24 #prod_goods_form:has(.prod_icon.sold_out) .buy_btns.pc,
    #prod_detail.care24 #prod_goods_form:has(.prod_icon.sold_out) ._lowest_price_calculator_magnet_wrap {display:none!important}
    #prod_detail.care24 .care-from {font-size:14px;color:#355863;font-weight:600;vertical-align:middle}
    #prod_detail.care24 .goods_summary {margin:22px 0 10px!important}
    #prod_detail.care24 .care-lead {border-top:1px solid #dbe6e9;padding-top:20px;word-break:keep-all;color:#354e59}
    #prod_detail.care24 .care-lead strong {display:block;color:#0b2027;font-size:clamp(18px,2vw,22px);line-height:1.4;letter-spacing:-.045em;text-wrap:balance}
    #prod_detail.care24 .care-lead p {font-size:15px;line-height:1.65;margin:9px 0 17px}
    #prod_detail.care24 .care-lead button {display:block;width:100%;border:none;border-radius:12px;background:#006f86;color:white;line-height:1.4;font-family:inherit;font-weight:700;font-size:16px;min-height:50px}
    #prod_detail.care24 .care-lead small {display:block;text-align:center;font-size:13px;margin-top:9px}
    #prod_detail.care24 .care-terms {padding:24px 6%;line-height:1.7;word-break:keep-all}
    #prod_detail.care24 .care-terms h3 {font-size:20px;font-weight:700}
    #prod_detail.care24 .care-terms p {font-size:14px;color:#344f58;margin:12px 0}
    #prod_detail.care24 #bd-care24 ~ p[hidden],#prod_detail.care24 .care-terms p[hidden] {display:none!important}
    @media(max-width:767px){#prod_detail.care24 .care-terms{padding:16px 5%}#prod_detail.care24 .goods_summary{margin:12px 0 6px!important}#prod_detail.care24 .care-lead{padding-top:13px}#prod_detail.care24 .care-lead p{margin:7px 0 12px;font-size:14px;line-height:1.55}}
  `;
  document.head.append(css);
  const price = form.querySelector('.pay_detail .real_price');
  if (price && price.textContent.trim() === '65,000원') {
    price.insertAdjacentHTML('beforebegin','<span class="care-from">벽걸이 1대 </span>');
    price.insertAdjacentHTML('afterend','<span class="care-from">부터</span>');
  }
  intro.innerHTML = '<div class="care-lead"><strong>에어컨 3만 대 설치 노하우로 완성한 분해세척</strong><p>설치팀이 세척 기사를 직접 교육합니다.<br>세척 후 이상이 생기면 바람대로가 원인 확인부터 부품 수급과 수리까지 맡습니다.</p><button type="button">우리 집 세척비 보기 ↓</button>' +
    (paused ? '<small>예약과 결제는 준비 중입니다.</small>' : '') + '</div>';

  // 화면 폭에 따라 아임웹이 본문을 늦게 삽입하거나 다시 만든다.
  const origin = 'https://baramdaero.com';
  let requested = false;
  function locate() {
    if (!requested) return;
    const frame = [...shop.querySelectorAll('#bd-care24 iframe')].find(el => el.offsetWidth);
    if (frame) frame.contentWindow.postMessage('care24:measure', origin);
  }
  window.addEventListener('message', e => {
    if (!requested || e.origin !== origin || e.data?.care24 !== true || !Number.isFinite(e.data.priceY)) return;
    const frame = [...shop.querySelectorAll('#bd-care24 iframe')].find(el => el.offsetWidth && el.contentWindow === e.source);
    if (!frame || e.data.priceY < 0 || e.data.priceY >= frame.offsetHeight) return;
    requested = false;
    window.scrollBy(0,frame.getBoundingClientRect().top + e.data.priceY - 65);
  });
  intro.querySelector('button').onclick = () => {
    requested = true;
    const detail = [...shop.querySelectorAll('[id="prod_detail_body"]')].find(el => el.offsetWidth);
    detail?.scrollIntoView({block:'start'});
    locate();
  };
  function arrange(body) {
    const section = body.querySelector('#bd-care24 + section');
    if (!section || section.classList.contains('care-terms')) return;
    section.classList.add('care-terms');
    const rows = [...body.querySelectorAll('p')];
    function omit(start,end) {
      const a=rows.findIndex(p=>p.textContent.trim().startsWith(start));
      const b=rows.findIndex(p=>p.textContent.trim().startsWith(end));
      if (a>=0 && b>a) rows.slice(a,b).forEach(p=>p.hidden=true);
    }
    omit('배송·설치 기간 (설치 상품)','배송·방문 기간 (에어컨 분해세척)');
    omit('[설치 및 제품 공급 취소]','[환급 및 접수]');
    for (const row of rows) {
      if (row.textContent.trim()==='[세척·설치 취소 및 일정 변경 기준 사전 공지]') row.textContent='[세척 취소 및 일정 변경 기준 사전 공지]';
      if (row.textContent.trim()==='바람대로 세척·설치 취소 및 일정 변경 안내') row.textContent='바람대로 세척 취소 및 일정 변경 안내';
    }
    const title = section.querySelector('h3');
    if (title?.textContent.trim()==='배송·방문 서비스 안내') title.textContent='분해세척 방문 안내';
    const as = body.querySelector('#bd-care24 ~ section ~ section h3');
    if (as?.textContent.includes('설치·세척 후 A/S 문의')) as.textContent='세척 후 A/S 문의';
    if (paused) {
      const date=rows.find(p=>p.textContent.startsWith('- 고를 수 있는 날:'));
      if (date?.firstChild?.nodeType===3) date.firstChild.textContent=date.firstChild.textContent.replace(/달력은 지금 [^.]+열려 있습니다[.]/,'현재 예약은 준비 중입니다.');
    }
    locate();
  }
  shop.querySelectorAll('[id="prod_detail_body"]').forEach(body=>{
    new MutationObserver(()=>arrange(body)).observe(body,{childList:true,subtree:true});
    arrange(body);
  });
  const removeFloat=()=>{
    const quick=document.querySelector('#bd-shop-coupon')?.shadowRoot?.querySelector('.quick');
    if (!quick || quick.querySelector('style')) return;
    const style=document.createElement('style');
    style.textContent='.quick .ticket{display:none}@media(max-width:1199px){.quick{display:none}}';
    quick.append(style);
  };
  removeFloat();
  window.addEventListener('load',removeFloat,{once:true});
})();
