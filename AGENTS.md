# AGENTS.md — baramdaero-site

바람대로(에어컨 설치·세척·AS) 본진 정적 사이트. **외부 프로젝트와 자산·코드 혼입 금지.**

현장 사진·기록: 대표가 관리하는 사내 비공개 현장 기록(타임트리·카톡 현장 방)의 현장은 모두 **자사 시공**이다(2026-09-25 대표 결정) — 위 혼입 금지에 걸리지 않는다. 협력사·팀·고객 이름은 이 공개 레포 어디에도 적지 않는다.

## 작업 재개
현재 로컬 수정과 미완료 검증은 [docs/handoff-2026-09-05.md](docs/handoff-2026-09-05.md)를 먼저 확인한다. 기존 사이트 마감과 브랜드 영상 작업을 구분하고 실제 HEAD·diff부터 대조한다.
상업용 안내·공간 이미지와 문의 분기 추가는 [docs/handoff-2026-09-06-commercial.md](docs/handoff-2026-09-06-commercial.md)에 이어 기록했다.

## 스택
- Astro 정적 사이트 (빌드: `npm run build`). 콘텐츠는 md(Content Collections), 챗봇은 바닐라 JS 컴포넌트
- 배포: GitHub Actions → GitHub Pages. 루트 도메인 baramdaero.com (public/CNAME)
- 스토어(예약·구매)는 외부 링크: shop.baramdaero.com (config 값) — 헤더 메뉴 글자는 '스토어', 푸터·`/links/` 는 '바람대로 스토어'(2026-12-23 작업 지시)

## 절대 규칙
0. **공개 레포 — 커밋 메시지·주석에 내부 정보(가격 전략·거래처·협의 내용) 기재 금지**
1. **배포 워크플로(.github/workflows/)·DNS 관련 변경은 파일 출력 후 수동 승인.** 임의로 main 반영·Pages 설정 변경하지 않는다
2. **src/config.js의 연락처·접수 주소(PHONE, INTAKE_ENDPOINT)는 임의 기입 금지** — 실값 확정 전까지 플레이스홀더("") 유지. 코드가 빈 값 폴백을 처리한다
   - **손님이 갈 곳은 셋이다(2026-12-22 대표): 설치 상품, 세척 상품, 견적·A/S 접수(`/quote/`).** 가격이 있는 것(집 2~6대 설치, 세척)은 쇼핑몰에서 바로 결제하고, 안 되는 것(상업용, 1대·7대 이상, 가격 문의 상품, A/S, 주문·일정 문의)만 `/quote/` 로 받는다. 카카오톡 채팅, '견적 문의'·'상담' 버튼, 챗봇 접수 카드는 두지 않는다. 검사 `npm run test:shop`·`test:conv`·`test:copy`
   - 전화 CTA는 두지 않는다(2026-12-17 대표): `PHONE` 은 푸터 사업자 정보·`/privacy/` 연락처·`Base.astro` phone_click 집계에만 쓴다. 버튼·칩·`tel:` 링크(CTA 밴드·사례·FAQ·/links/·챗봇·/quote/)는 없다 — 챗봇의 제조사 서비스센터 번호 둘만 예외. 검사 `npm run test:shop`(dist 'tel:' 전수)
3. **DESIGN.md 위반 스타일 금지.** 모든 UI 작업 전에 DESIGN.md를 먼저 읽고, 커밋 전 셀프 체크한다
4. **기준 문서가 원본이다.** 카피·콘텐츠 작업 전에 `docs/standards/`를 먼저 읽는다
   (0-원칙 / 1-작업기준 / 2-발화기준 / 3-데이터기준). 이 AGENTS.md와 충돌하면 기준 문서를 따른다
5. **작업 기준·장비·약품 카피는 `docs/standards/1-작업기준.md` 및
   `src/content/site/workstandard.json`과 대조한다.** 거기 없는 수치·절차·약품명은 쓰지 않는다
6. **`docs/standards/1-작업기준.md`와 `src/content/site/workstandard.json`은 비공개 문서다.**
   보관처는 `~/repos/company/_archive/baramdaero-standards/`. **레포에 커밋하지 않는다**
   (`.gitignore` 등재, 2026-08-25 — 제3자 시방서 실질 내용이라 공개 히스토리에 남기지 않는다).
   작업 시엔 보관처를 가리키는 심볼릭 링크로 배치한다. 배치·복구 방법은 보관처 `README.md`.
   **빌드는 두 파일이 없어도 통과한다** — 통과했다고 배치된 게 아니다.
   링크가 없으면 추측으로 쓰지 말고 박민혁에게 요청한다
7. **법인명과 브랜드명은 자리를 나눠 쓴다 (2026-10-20 작업 지시).** 법인명 "주식회사 어반브리즈"는
   `src/config.js`의 `BUSINESS.NAME` 한 곳에서만 읽어 출력한다. `src/`의 다른 파일에는 글자로 적지 않고
   "(주)어반브리즈"로 줄이지도 않는다(이 문서의 점검용 grep과 개정 이력은 예외). 사업자번호·주소도 같은 `BUSINESS`를 읽는다
   - **사이트 안의 법인명 자리는 셋뿐이다**: 푸터 사업자 줄, `/privacy/` 본문의 사업자 문장(법인명 뒤에 서비스 이름 바람대로를 덧붙인다),
     JSON-LD `legalName`. 아래 법인명 grep이 이 셋 밖을 위반으로 잡는다. 약관 페이지를 두거나 방침에 법인명을 더 넣으려면 이 규칙과 grep을 같이 고친다
   - **브랜드명 자리**: 사이트 제목·본문·카피·로고·OG/메타(`description` 포함)·도메인·메일 주소, 푸터 © 줄(`© 연도 바람대로`).
     고객 화면 본문(홈·FAQ·챗봇·사례·블로그)에는 법인명을 넣지 않는다
   - 레포 밖(쇼핑몰 푸터·약관·방침, 결제 노출명, 카카오톡 채널·플랫폼 노출명, 견적서·영수증·메일 서명)은 grep으로 못 본다.
     법인명·브랜드명 표기가 바뀌면 박민혁에게 확인을 요청한다(에이전트는 직접 못 연다).
     법인명이 나가는 서류·약관은 법인명을 쓰고, 견적서·영수증은 이름과 로고는 바람대로, 발행자란에 법인명을 쓴다

## 구조
- `src/config.js` — 연락처·채널·샵 링크·히어로 영상 경로 (단일 소스)
- `src/content/cases/` — 시공사례 md (frontmatter: region, space, brand, type, units, date, cover)
- `src/content/blog/` — 블로그 md
- `src/lib/metro-spots.ts` — 시공 지도 자료(시·구 묶음). 단지 자리는 `src/content/site/metro-pins.json`(OpenStreetMap), 시·구 경계는 `metro-map.json`. 자리가 없는 새 단지는 지도 없이 목록에만 나온다
- `src/components/v2/HomeCases.astro` — 홈 시공사례 구역. 바탕은 미리 찍어 둔 지도 그림(`public/media/home-cases-map-{wide,phone}.webp`)이고 말풍선은 빌드할 때 `metro-spots.ts` 에서 고른다. `LiveMap.astro` 의 지도 색이나 `src/lib/home-map.js` 의 자리를 바꾸면 `node scripts/shoot-home-map.mjs` 로 다시 찍고 눈으로 본다(안 찍으면 말풍선이 지도와 어긋난다). 검사 `npm run test:stats`(건수·링크)
- `src/content/site/schedule.json` — `/cases/` 예약 달력 자료. 손으로 고치지 않는다(비공개 저장소의 도구가 만든다). 공개 저장소이므로 동·호수·고객 이름을 넣지 않는다
- `src/components/Chatbot.astro` — 상품 찾기 챗봇 (4트리: 세척/AS/설치/기타). 접수는 받지 않고 상품이나 `/quote/` 로 보낸다(고른 값은 `/quote/` 폼에 채워진다). 진입점 2개: 플로팅 버튼 + 세션 1회 티저(모바일 8초 / 데스크톱 12초)
- `src/lib/chat-link.ts` — 주소로 챗봇 열기: `?chat=install|clean|as|etc|menu`, 보던 상품이 `&model=…&name=…` 로 붙어 있으면 챗봇 대신 `/quote/` 로 보내 '가격 문의 상품'과 제품 이름을 채운다(쇼핑몰의 가격 문의가 넘어오는 길). 검사 `npm run test:chat`
- `src/lib/install-combos.ts` — 실 수별 설치 상품 고르기: 설치 사례(주거 공간, 삼성·LG) 상세 맨 아래 상품 카드(`cases/[id].astro` — 실 수마다 삼성·LG 두 장, 금액 없음)·요약 표 아래 당부 한 줄과 챗봇 설치 흐름의 상품 추천이 같이 쓴다. 상품 번호·판매가는 `config.SHOP_INSTALL_COMBOS`, 카드의 평형·배지는 `config.SHOP_INSTALL_SIZES`·`SHOP_INSTALL_BADGES` 한 곳, 이 파일은 아무것도 불러오지 않는다. 검사 `npm run test:chat`(규칙·값)·`npm run test:shop`(사례 화면 전수 — 카드 목록·자리·금액 0건·쿠폰 맨 끝·당부 한 줄)
- `src/pages/stats.json.ts` — 숫자만 담은 `/stats.json`(`totalUnits` = 홈의 총 시공 대수, `photoCases` = /cases/ 사진 사례 수, `recentYearUnits` = 쇼핑몰 위젯이 `totalUnits` 로 바뀔 때까지만 두는 최근 1년 시공 대수 — 이 사이트 화면에는 쓰지 않는다). 총 시공 대수는 `trust.json` 누계 + 그 뒤 `case-log.json` 설치 대수를 빌드할 때 더해 100 단위로 내린다(`src/lib/trust.ts`). 쇼핑몰 홈이 이 파일을 읽는다(못 읽으면 위젯에 적어 둔 숫자). 칸 이름을 바꾸면 쇼핑몰 위젯의 `data-bdx-stat` 도 같이. 검사 `npm run test:stats`(빌드 뒤)
- `src/pages/quote/index.astro` + `src/lib/intake.ts` — 견적·A/S 접수. 폼이 `config.INTAKE_ENDPOINT` 로 보내고, 서버가 `{ ok: true }` 로 답한 때만 접수 완료를 보인다. 20초 안에 답이 없으면 실패로 안내하고, 다시 보낼 때는 같은 접수번호('YYMMDD-XXXX')를 쓴다. 주소가 비면 폼 대신 이메일 안내가 나온다. 주소는 페이지가 읽어 넘긴다(`intake.ts` 가 config 를 불러오면 번들에 설정 전체가 남는다). 답변 시간은 약속하지 않는다. 받는 항목을 바꾸면 `/privacy/` 도 같이 고친다. 주소는 별도 승인으로 기입 — 임의 기입 금지, 형식은 `https://script.google.com/macros/s/<id>/exec` 만 통과한다. 검사 `npm run test:intake`(가짜 서버로 성공·실패·시간 초과·재전송)
- 히어로: 사전 렌더 왕복 루프 mp4 (`config.HERO_VIDEO`). canvas 프레임 캡처 방식 구현 금지
- `docs/standards/` — 기준 체계 4문서 (렌더 대상 아님, Astro는 `src/pages/`만 라우팅).
  추적분은 0·2·3, 1은 미추적 (절대 규칙 6)
- `src/content/site/workstandard.json` — 작업 기준 추출본 (장비·약품·4way 16단계·A등급 위험 규칙).
  미추적. 읽는 페이지 없음 — 카피 대조용

## 이미지·영상 참조
시스템에어컨이 등장하는 장면은 `../baramdaero-reference-assets/INDEX.md`와 `README.md`를 먼저 읽는다. 삼성·LG 공식 제품 정본을 장면별 참조로 사용하는 Google Flow 방식으로 작업하며 기존 생성 자산부터 확인한다. 공식 참고 원본은 공개 레포에 복사하지 않는다. **예외(2026-09-21, 박민혁 승인)**: 홈 시스템에어컨 섹션의 1Way 제품 사진 4장(`public/media/ac-1way-{samsung,lg}-{front,angle}.webp`)은 제조사 공식 제품컷을 흰 배경만 잘라내 게재하고 파일도 이 레포에 둔다. 승인 범위는 이 4장이며, 다른 공식 원본은 계속 복사하지 않는다. **현재 게재는 홈 내부 구조(분해 3D)의 삼성·LG 토글 사진 2장(`ac-1way-samsung-front`·`ac-1way-lg-angle`)이고, 같은 2장을 `/install/` 의 주거용 시스템에어컨 소개에도 게재한다(2026-10-12). 설치 사례 상세 맨 아래 상품 카드에는 `ac-1way-samsung-angle`·`ac-1way-lg-angle` 을 쓴다(2026-12-10 대표 — 블로그 B안 카드와 같은 사진)** — 2026-10-02 대표가 '당연히 실제를 기반으로' 하라고 해 3D를 브랜드·모델별 실제 근거로 따로 그렸고(삼성 거실 대형 AJ072BN1PBC1 19개·LG RNQ0231C2SP 16개), 토글로 LG를 다시 보인다. 나머지 1장(`ac-1way-lg-front`)은 승인 범위 안이라 미참조 상태로 남겨 둔다 — 지우지 말 것. 현 적용 이미지 이력은 상업용 인계 문서에 있다. 반복 제작 절차는 `flow-product-reference` 스킬을 사용한다.

## 콘텐츠 규칙
→ **`docs/standards/2-발화기준.md`로 이관.** 말할 수 있는 것/없는 것, 샘플 표시,
실측값 규칙, 채널별 제약(챗봇 25자 등)이 전부 그 문서에 있다.
문장 톤은 `DESIGN.md` §7, 기록 규격은 `docs/standards/3-데이터기준.md`.

## 카피 작업 완료 조건 — dist 전수 grep (2026-08-14 강제 / 08-24 패턴 확장 / 10-20 법인명 패턴)

카피를 고칠 때는 **소스가 아니라 `dist/`를 grep한 결과로 통과를 판정한다.**
소스는 파일이 갈라져 있어 계속 샌다 — 같은 약속이 세 번 살아남았다:
FAQ 본문 "2년간 무상" → `faq.json`의 `chat_a` "1년에 1~2회" →
`Chatbot.astro`의 `as.when` + `config.js`의 `RESPONSE_NOTE` "1시간 안에".
dist는 최종 결과물이라 새지 않는다.

```bash
npm run build
# 사진 요구 — "보내"만 보면 샌다. 08-24 실측: "사진을 업체에 보내"·"사진을 공유"가 라이브에 생존.
# 선행 .{0,6}은 필수 — 없으면 grep -o가 "사진"부터 잘라내 뒤의 예외 필터가 헛돈다.
# 예외 필터는 우리 쪽 확정 약속(②작업 사진 전달) 제거용 — 없으면 12건이 전부 오탐이다.
grep -roE ".{0,6}사진을?[^.。]{0,12}(보내|공유|찍어|촬영|첨부|전달해)" dist/ | grep -v "작업 *사진을 *전달"
# 기간 약속 — '결제 후 1개월 이내'(설치)는 쇼핑몰 안내에 적힌 조건이라 이 모양 그대로일 때만 예외(2026-12-22)
grep -roE "(결제 후 )?[0-9]+ ?(년|개월|일|시간|분|주) ?(이내|안에|내에)" dist/ | grep -v "결제 후 1개월 이내"
# 금지어 — "보증"은 제조사 귀속만 허용
grep -roE "최고|완벽|정직|꼼꼼|보증|무상" dist/
# 없앤 접수 창구와 옛 숫자·쿠폰 조건(2026-12-22~24) — 0건이어야 한다. FAQ 의 '법률 상담으로'만 예외
grep -rlE "pf\.kakao|카톡으로|견적 문의|상담 시작|상담으로|문의하기|7,732|3,962|27,530|주문 금액에 따라|최대 30만 원|설치 (5|15|20|30)만 원|가입하면 세척 10%|100만 ?원 쿠폰|설치하면 ?(<[^>]*>)*(분해)?세척 50%" dist/
# 내부 마커 — 초안 표기가 고객 화면에 나가면 안 된다
grep -ro "\[현장 데이터 필요\]" dist/
# 법인명 — 허용 자리(푸터 span · JSON-LD legalName · 방침 사업자 문장)는 정확히 그 모양일 때만 통과. 남는 줄이 위반
grep -rIoE '<span[^>]*>주식회사 어반브리즈</span>|"legalName":"주식회사 어반브리즈"|주식회사 어반브리즈\(이하 ‘회사’\)|어반.{0,8}브리즈' dist/ | grep -vE ':(<span[^>]*>주식회사 어반브리즈</span>|"legalName":"주식회사 어반브리즈"|주식회사 어반브리즈\(이하 ‘회사’\))$'
# 줄임·띄어쓰기 표기 — 어디서도 0건
grep -rIoiE '\(주\) ?어반|㈜ ?어반|주식회사어반|어반 브리즈' dist/
# 쪽당 횟수 — 푸터 1 + JSON-LD 1 = 2회가 기본, /privacy/ 만 3회(방침 사업자 문장 1). sort/uniq 는 로캘에 따라 한글 경로를 합쳐 awk 로 센다
# 한계: 푸터·JSON-LD 가 둘 다 빠져 0회가 된 쪽은 안 보인다 — 홈 2회·/privacy/ 3회는 따로 센다
grep -rIoF '어반브리즈' dist/ | awk -F: '{n[$1]++} END{for(f in n) if(n[f]!=2 && !(n[f]==3 && f=="dist/privacy/index.html")) print n[f], f}'
```

- **`dist/*.html`만 보면 안 된다.** 챗봇 COPY는 클라이언트 JS 번들
  (`dist/_astro/Chatbot.astro_*.js`)에 들어가 HTML에 안 나온다. `dist/` 전체를 훑을 것
- **카피 중복을 셀 때는 화면 본문과 인라인 데이터를 구분해서 센다.** 챗봇 데이터
  (`faq.json` 등)는 `dist` HTML에 JSON으로 박혀 grep에 잡히지만, 화면에는 패널을
  열 때만 노출된다. 본문 중복과 데이터 중복은 성격이 다르다 — 합쳐 세면
  고칠 필요 없는 것을 고치게 된다 (08-25 `/care/` 중복 카운트에서 최초 관측)
- **정상 잔존 1건**: `/situation/newhome/`의 **제조사** 보증 언급 (자사 약속 아님).
  그 외 "보증"은 전부 위반
- 무엇이 위반인지의 판정 기준(자사 이행 주장 3계열, 사진 요구 0, 금지어)은
  **`docs/standards/2-발화기준.md`**. 이 절에는 실행 절차만 둔다

## JSON 데이터 파일 편집 절차 (2026-08-25 강제)

`src/content/site/*.json`은 **문자열 치환으로 수정한다.**
`json.dumps` 등으로 파일 전체를 다시 쓰면 배열 압축 표기 같은 기존 포맷이 풀려
diff가 불필요하게 커진다 — 고친 줄이 포맷 변경에 묻혀 리뷰가 불가능해진다.
(2026-08-25 실측: `faq.json` 2줄 고치려다 `related` 배열이 풀려 18줄 삽입)

- 파싱은 읽기·검증용으로만 쓴다. 쓰기는 원문 문자열에 `replace`
- 치환 전 `count == 1`로 대상이 유일한지 확인한다 (같은 문장이 여러 필드에 있을 수 있다)
- 필드를 특정해야 하면 키까지 포함해 치환한다 (`"a": "…"` 형태)

## 정책이 바뀌면 전 채널을 훑는다 (2026-08-25 강제)

서비스 범위·가격·기간·약속·상호·명칭에 해당하는 정책이 바뀌면 한 곳만 고치고 끝내지 않는다.
**확인할 채널 목록과 실제로 샜던 사례 4건은 `docs/standards/2-발화기준.md` §3.** 상호·명칭의 레포 밖 채널은 절대 규칙 7.

검사는 위 §카피 작업 완료 조건의 **dist 전수 grep**으로 한다 (HTML + 번들 JS 모두).
소스만 보면 챗봇 COPY가 번들로 들어가 HTML grep에 안 잡힌다.

## 3D 뷰어 사본(public/3d)
`public/3d/{house,commercial,office}.html` 은 이 저장소의 사본이 정본이다(대표 결정 2026-11-20). 생성기 원본이 없으므로 엔진(`baramdaero-3d-engine`)으로 다시 생성해 덮지 않는다 — 덮으면 `goTop`(위에서 보기)·배관 보기·건물 층 이동이 사라진다. 수정은 사본에 직접 한다.
분해 3D(`public/3d/parts/`)의 뷰어를 고치거나 페이지에 기종을 더하면 고정 그림(`public/3d/parts/still/` — 3D 가 안 되는 기기와 3D 를 못 받았을 때 뜬다)도 다시 찍는다. `commercial.html`·`office.html` 의 첫 화면이 바뀌면 `public/3d/poster-{commercial,office}-*.webp` 도 같다: `node scripts/shoot-3d-stills.mjs`, 나온 그림은 한 장씩 눈으로 본다. 빠진 그림은 `npm run test:nogl`(빌드 뒤)이 잡는다.
