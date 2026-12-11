// 바람대로 사이트 단일 설정 소스.
// ⚠️ 연락처·채널 값(KAKAO_CHANNEL_URL, PHONE)은 실값 확정 전까지 빈 문자열 유지 — 임의 기입 금지 (CLAUDE.md 절대 규칙 2).
// 빈 값 폴백: 카카오 미개설 → 카톡 버튼 숨김, 전화 CTA로 폴백. 전화도 미정 → 복사 안내만 노출.
export const SITE_CONFIG = {
  SITE_NAME: '바람대로',
  SLOGAN: '당신의 바람대로.',
  HOME_TITLE: '바람대로 — 시스템에어컨 설치·세척·관리',
  DESCRIPTION: '시스템에어컨 설치·분해세척·유지관리. 수도권 전 지역, 사전에 말씀드리지 않은 추가금은 없습니다.',

  // 상담 창구는 카카오톡 채널 하나(2026-11-20 결정, 채널톡 안 씀). 카카오 주소는 이 한 줄에서만 읽는다(챗봇·/faq/).
  // 채널 주소 뒤에 /chat 을 붙여 1:1 채팅 입력창을 바로 연다 — 챗봇이 접수 카드를 복사해 두고 이 주소를 연다. 예: https://pf.kakao.com/_xxxxx/chat
  // 비우면 카톡 버튼이 숨고 전화로 폴백한다.
  KAKAO_CHANNEL_URL: 'https://pf.kakao.com/_VJxlvX/chat',
  PHONE: '010-5421-5338', // 2026-11-20 대표번호 변경 (이전 1544-2618). 쇼핑몰 상점 정보·푸터와 같은 값
  // 사업자 정보 — 2026-10-15 발급 사업자등록증 기준. 푸터 하단에 그대로 표시하고, 전역 JSON-LD(Base.astro)의 legalName·taxID 도 여기서 읽는다.
  // 통신판매업 신고번호는 2026-10-26 화성시 동탄구청 신고증 기준(MAIL_ORDER_NO, 빈 값이면 푸터 항목이 빠진다). 법인등록번호는 표시 항목이 아니라 두지 않는다.
  BUSINESS: {
    NAME: '주식회사 어반브리즈',
    REPRESENTATIVE: '김동환',
    REG_NO: '224-86-04042',
    MAIL_ORDER_NO: '제2026-화성동탄-3804호',
    ADDRESS: '경기도 화성시 동탄구 메타폴리스로 42, 9층 902호-라1호(반송동, 디앤씨빌딩)',
    EMAIL: 'contact@baramdaero.com',                   // 2026-10-10 대표 지시: 개인 이름이 든 주소 대신 공용 주소
    // 개인정보 보호 담당 부서 — /privacy/ 10절, 쇼핑몰 방침 제10조와 같은 값.
    // 처리방침에는 보호책임자 성명 또는 담당 부서 이름·연락처를 적는다(법 제30조 제1항 제6호). 책임자 성명은 적지 않는다.
    PRIVACY_DEPT: '고객센터',
  },
  // 개인정보 처리방침 시행일 — 공개일에 'YYYY년 M월 D일'로 기입한다. 쇼핑몰 방침 제13조·이용약관 부칙과 같은 날.
  // 빈 값이면 /privacy/ 의 시행일 줄이 나오지 않는다.
  PRIVACY_EFFECTIVE: '2026년 12월 1일',
  // 쇼핑몰 주소 — 상점이 실제로 열린 뒤 기입한다. 채우면 메뉴·푸터의 '가격'이 '스토어'가 되어 쇼핑몰로 가고,
  // 헤더 오른쪽 위 '견적 문의' 자리에 '로그인'이 온다(견적 문의는 채팅 버튼이 맡는다).
  // 빈 값이면 '가격'(글자도 그대로)은 자주 묻는 질문의 '비용' 묶음으로 가고 오른쪽 위는 '견적 문의'다.
  // 2026-07-30: shop.baramdaero.com이 DNS 미등록(NXDOMAIN) 상태로 확인돼 빈 값으로 되돌렸다. 2026-10-19 DNS·응답(200, 아임웹) 확인 후 기입.
  // 주소가 죽으면 방문자가 브라우저 오류 페이지로 빠지니, 쇼핑몰을 내리거나 옮길 때는 이 값부터 비운다.
  SHOP_URL: 'https://shop.baramdaero.com',
  // 네이버 블로그 — 푸터 링크와 전역 JSON-LD sameAs 가 여기서 읽는다. 빈 값이면 둘 다 빠진다(2026-11-17 블로그 홈페이지형 세팅)
  NAVER_BLOG_URL: 'https://blog.naver.com/baramdaero_official',
  // 쇼핑몰 로그인 화면 경로 — SHOP_URL 뒤에 붙는다(shopHref). 빈 값이면 '로그인' 링크만 렌더되지 않는다.
  // 가입 링크는 따로 두지 않는다 — 가입은 쇼핑몰 화면에서 한다(2026-10-12).
  SHOP_LOGIN_PATH: '/login',
  // 쇼핑몰 마이페이지 경로(아임웹 기본 주소). 쇼핑몰에서 로그인한 방문자(공용 쿠키 bd_login, src/scripts/shop-session.js)에게는
  // 헤더·푸터의 '로그인' 자리에 '마이페이지'가 온다. 빈 값이면 '로그인'만 둔다. 공개 전에 관리자 화면에서 이 주소가 맞는지 확인할 것.
  SHOP_MYPAGE_PATH: '/shop_mypage',
  // 쇼핑몰 장바구니·상품 검색 경로(아임웹 기본 주소) — 쇼핑몰 헤더의 장바구니·돋보기와 같은 곳으로 간다(2026-11-10 박민혁).
  // 로그인한 방문자(bd_login)에게만 헤더 오른쪽 '마이페이지' 옆에 아이콘으로 뜬다. 검색은 쇼핑몰 검색 폼과 같은 GET {경로}?keyword=….
  // 빈 값이면 그 아이콘이 렌더되지 않는다. 마이페이지 경로가 비면 둘 다 없다(로그인 표시 장치가 같이 꺼져 아무에게도 안 보이므로).
  SHOP_CART_PATH: '/shop_cart',
  SHOP_SEARCH_PATH: '/search',
  // 세척 상품(분해세척, 상품 24) — /care/ 에서 쇼핑몰 홈을 거치지 않고 바로 간다. 빈 값이면 '세척 예약하기' 링크가 빠진다(2026-11-20)
  SHOP_CLEAN_PATH: '/shop_view/?idx=24',
  // 실 수별 설치 상품 — 설치 사례 상세 맨 아래 상품 카드(cases/[id].astro, 상품 번호만 — 금액은 적지 않는다)와 챗봇 설치 흐름의 상품 추천(Chatbot.astro)이 여기서만 읽는다(2026-12-10).
  // 브랜드 → 실 수(2~6) → { idx: 쇼핑몰 상품 번호(/shop_view/?idx=), price: 판매가(원, VAT·기본 설치 포함) }.
  // 쇼핑몰 상품과 같은 값이어야 한다 — 상품 번호나 판매가가 바뀌면 여기만 고친다. 고르는 규칙은 src/lib/install-combos.ts.
  // idx 가 비면 그 카드·추천이 빠진다(죽은 링크 금지). 빈 번호는 npm run test:chat·test:shop 이 실패로 잡는다. 브랜드 순서(삼성 → LG)가 카드 순서다.
  // 1대·7실 이상은 넣지 않는다 — 견적 문의로 간다.
  SHOP_INSTALL_COMBOS: {
    삼성: {
      2: { idx: 228, price: 3350000 },
      3: { idx: 229, price: 4360000 },
      4: { idx: 227, price: 5480000 },
      5: { idx: 230, price: 6970000 },
      6: { idx: 232, price: 8330000 },
    },
    LG: {
      2: { idx: 233, price: 3700000 },
      3: { idx: 235, price: 4710000 },
      4: { idx: 231, price: 5830000 },
      5: { idx: 234, price: 7320000 },
      6: { idx: 236, price: 8680000 },
    },
  },
  // 사례 상세 상품 카드의 구성 평형(쇼핑몰 설치 상품 화면의 '구성'과 같다 — 삼성·LG 같음, 실외기 1대)과 배지(쇼핑몰 홈과 같다) — 2026-12-10 대표(블로그 B안).
  // 쇼핑몰 상품 구성·배지가 바뀌면 같이 고친다. 평형 개수가 실 수와 다르거나 비면 npm run test:chat 이 실패로 잡는다.
  SHOP_INSTALL_SIZES: { 2: '18·6', 3: '18·6·5', 4: '18·6·5·5', 5: '18·6·6·5·5', 6: '18·6·6·5·5·5' },
  SHOP_INSTALL_BADGES: { 3: ['추천'], 4: ['베스트', '추천'], 5: ['추천'] },
  // 설치 사례 상세 상품 카드 맨 끝의 회원 쿠폰 안내 — 쇼핑몰 '바람대로 시크릿 쿠폰' 페이지(회원으로 받는 쿠폰, 메뉴에 없고 링크로만 간다).
  // 문구는 그 페이지 맨 위 줄 그대로다(2026-12-10 확인). 쿠폰 금액·조건이 바뀌면 같이 고친다. 경로가 비면 안내째 빠진다(npm run test:chat 이 실패로 잡는다).
  SECRET_COUPON_PATH: '/secretcoupon',
  SECRET_COUPON_TEXT: '주문 금액에 따라 최대 30만 원',
  // 쇼핑몰 질문 게시판 경로(아임웹 메뉴 코드) — /faq/ 맨 아래 '질문 게시판' 보조 링크가 간다. 빈 값이면 그 링크가 빠진다.
  // 로그인한 회원만 읽고 쓰는 게시판이고 페이지는 메뉴에서 숨기고 검색엔진에 막아 뒀다. 설정·예시 글·점검 메모는 docs/shop-question-board.md.
  // 챗봇 단일 접수 원칙(DESIGN.md §6)의 예외라 대표 확인 전에는 비워 둘 수 있다.
  SHOP_BOARD_PATH: '/34',
  // 쿠폰 받는 쇼핑몰 페이지 경로 — 모든 페이지 맨 위(헤더 위) 혜택 띠(src/components/CouponBar.astro)의 모든 슬라이드가 간다. 빈 값이면 띠가 안 나온다(죽은 링크 금지).
  // 닫으면 그 브라우저에서는 다시 안 나온다. 슬라이드 문구를 바꾸면 닫았던 사람에게도 새로 나온다(닫은 문구를 기억한다).
  COUPON_PATH: '/couponpack',
  // 혜택 띠 슬라이드 — 순서대로 약 6초마다 넘어간다. label 은 작은 윗줄, text 는 굵은 한 줄.
  // text 의 {amount} 자리에 amount 가 강조색(teal)·굵게 들어간다. icon 은 CouponBar.astro 의 ICONS 이름(koboyo 의 Lucide 선 아이콘), badge 는 왼쪽 쿠폰 그림에 크게 들어가는 혜택(PC 만). 둘 다 빈 값이면 그림 없이.
  // 클릭은 GA 에 coupon_click(cta_location = topbar-번호)으로 남는다.
  COUPON_SLIDES: [
    { label: '회원가입 혜택', text: '1초 회원가입하고 {amount} 받기', amount: '100만원 혜택', icon: 'gift', badge: '100만원' },
    { label: '설치 고객 혜택 · 최대 10만 원 · 받은 날부터 1년', text: '설치하면 {amount} 쿠폰', amount: '세척 50%', icon: 'ticket-percent', badge: '세척 50%' },
  ],

  // 접수 기록 수신 주소 — 챗봇 접수 카드에서 '카톡으로 접수하기'를 누르면 접수 카드를 이 주소로도 보낸다(src/lib/intake.ts).
  // 빈 값이면 보내지 않고, 카드의 접수번호 줄과 버튼 아래 저장 안내도 그리지 않는다.
  // 처리방침 시행일(2026년 12월 1일)부터 기록한다. 주소를 바꾸거나 비우면 /privacy/ 2·3·5절을 같이 고친다.
  INTAKE_ENDPOINT: 'https://script.google.com/macros/s/AKfycbx2dnpfut0SenCViUo705C1brALVK7_BkDT4Th2n8pWozvyDdKCHciPrRwaNlFRNcsQ/exec',
  // 챗봇 헤더 상태줄 문구 — ⚠️ 응답 시간 약속은 넣지 않는다.
  // 구 문구 '보통 영업시간 내 1시간 안에 연락드립니다'는 기간 약속이라 비웠다
  // (자사 이행 주장은 ①추가금 사전고지 ②작업 사진 전달 ③단일 창구 셋만).
  // 빈 값이면 헤더에 그 줄이 아예 안 나온다.
  RESPONSE_NOTE: '',
  // 챗봇 홈 화면 환영 문구 — 줄바꿈(\n)이 화면의 줄 나눔 그대로다
  WELCOME_MESSAGE: '안녕하세요, 바람대로입니다.\n무엇이 필요하신가요?',

  // /care/ SEO 문구 — 지역+비용 키워드 구조 (검색·AI 인용 표적)
  CARE_SEO_TITLE: '에어컨 분해세척 — 기종별 분해 범위와 표준 절차',   // 금액은 넣지 않는다 — 비용 안내는 /faq/ '비용' 묶음
  CARE_SEO_DESCRIPTION:
    '수도권 에어컨 분해세척 표준 절차와 기종별 분해 범위. 기종과 대수만 알려주시면 견적을 드립니다.',

  BRANDS_INSTALL: ['삼성', 'LG'],

  HERO_VIDEO: '/media/hero-loop.mp4',   // 사전 렌더 왕복 루프 (교체 시 이 경로만)
  HERO_POSTER: '/media/hero-still.jpg', // 영상 로드 전·폴백 정적 이미지

  // 공유 카드 기본 이미지 1200×630 (#004E64 + 로고 리버스 중앙). 페이지별 ogImage prop으로 덮어쓴다
  OG_IMAGE: '/og-default.png',

  // 검색엔진에 알리기 — 출시 전에는 false. false 면 배포 뒤 바뀐 페이지를 검색엔진에 보내지 않는다(scripts/indexnow.mjs).
  // 출시 날 true 로 바꾸고 docs/launch-search.md 순서대로 한다(2026-10-12 대표: 색인 요청은 사업 시작 때 한꺼번에).
  SEARCH_OPEN: true,

  // 사이트 인증 메타 — 발급 후 기입하면 <head>에 자동 렌더
  NAVER_SITE_VERIFICATION: '6919e39cf56976a5d1c7852e6456ce18abaed0a8',
  GOOGLE_SITE_VERIFICATION: '',

  // 구글 애널리틱스(GA4) 측정 ID — 쇼핑몰(아임웹 마케팅 채널 연동)과 같은 속성이다(2026-11-20).
  // 빈 값이면 태그가 안 들어간다. 태그는 baramdaero.com 에서만 실행된다(로컬·미리보기 방문은 세지 않음).
  // 바꾸거나 비우면 /privacy/ '쿠키' 절의 구글 애널리틱스 문장도 같이 고친다.
  GA_MEASUREMENT_ID: 'G-WSQF9RKL1V',
};

/** 쇼핑몰 안쪽 주소. SHOP_URL 이나 경로가 비면 빈 문자열 — 부르는 쪽은 빈 값이면 링크를 그리지 않는다(죽은 링크 금지) */
export const shopHref = (path) =>
  SITE_CONFIG.SHOP_URL && path ? SITE_CONFIG.SHOP_URL.replace(/\/+$/, '') + path : '';
