# 광고(카카오 애드핏) 구조

2026-12-24 구글 애드센스에서 애드핏으로 되돌렸다. 애드센스 head 로더(app/layout.tsx)와 ads.txt 는
사이트 승인 유지용으로 남겨 두었고, 광고 단위는 전부 애드핏이다.

## 파일
- `adConfig.ts` — 토글(`AD_PREVIEW`)·애드핏 단위 ID와 규격(`ADFIT_UNITS`·`ADFIT_INCONTENT_UNITS`) 한 곳 모음.
- `AdPlaceholder.tsx` — "여기 광고 들어감" 미리보기 박스(자리/크기).
- `AdFitUnit.tsx` — 애드핏 광고 단위. 마운트 후 ins 를 그리고 스캔 스크립트(ba.min.js)를 다시 붙인다.
- `AdBanner.tsx` — 모바일 인-콘텐츠(기본 300×250, index 를 주면 320×100). 페이지 안에 직접 배치.
- `DesktopBannerAd.tsx` — 데스크톱 본문 광고(기본 300×250, wide 는 728×90).
- `AdLayout.tsx` — 데스크톱 좌우 레일(160×600)을 레이아웃 레벨에서 배치.
- 패키지 상세 좌측 사각은 `components/package/SideSquareAd.tsx`, 갤러리 페이저 아래는 `PackageGalleryClient.tsx`.

## 단위
| 키 | 자리 | 규격 |
|---|---|---|
| mobileInContent | 모바일 본문 — `<AdBanner />`(index 없음), 페이지당 1번 | 300×250 |
| ADFIT_INCONTENT_UNITS[0~2] | 모바일 광고가 여럿인 페이지(패키지·숙제 체크) — `<AdBanner index={n} />` | 320×100 |
| desktopSquare | PC 본문 — `<DesktopBannerAd />`, 페이지당 1번 | 300×250 |
| desktopSquareSecond | 한 페이지의 두 번째 PC 본문 — `<DesktopBannerAd second />` | 300×250 |
| desktopBanner | 본문 위·중간 가로 배너(숙제 체크 맨 위 · 재련 목표 아래) — `<DesktopBannerAd wide />` | 728×90 |
| sidebarLeft / sidebarRight | PC 좌우 레일 | 160×600 |
| packageDetailSquare | 패키지 상세 좌측 | 250×250 |
| packageGalleryBottomSquare | 패키지 갤러리 페이저 아래(≥768) | 300×250 |

**같은 단위 ID 를 한 페이지에 두 번 넣으면 애드핏이 첫 자리만 채운다.** 자리를 늘릴 땐 단위를 새로 발급하고,
규격(width/height)은 콘솔에 등록된 값 그대로 적는다.

## 광고 위치(기기별)
- 데스크톱: 좌우 레일(160×600, 스크롤을 따라온다) + 본문 가로 배너. 레일은 `RAIL_PAGES` + 넓은 화면일 때만.
  - 2026-09~10 보고서: 레일 두 칸이 전체 수익의 83~88%(우 eCPM 652~859원, 좌 362~409원). 728×90 은 59~92원, 300×250 은 196~909원.
- 모바일: 본문 인-콘텐츠(AdBanner)만 사용, **앱(AdMob) 배치를 그대로 미러링**:
  - `/`(메인): 시세 차트·통계 아래
  - `/mypage`: 캐릭터 3명마다 1개(최대 3), 3명 미만이면 마지막 캐릭터 아래
  - `/refining`: 시뮬 본문 아래 (상단 배치의 오클릭 회피)
  - `/package` 갤러리: 카드 2개마다 1개, 마지막 뒤 제외 + 페이저 아래
  - 그 외 페이지: 본문 아래

## zoom 역보정
데스크톱 body zoom 0.85(≥1024px), 모바일 viewport initialScale 0.8 — 그대로 두면 광고가 축소 렌더된다
(2026-07-28 애드핏 매체 심사 보류 사유). 광고 컨테이너마다 역배율을 건다: 모바일 `MOBILE_AD_ZOOM_COMPENSATE`(1.25),
데스크톱 `.slot`·`.desktopAdSlot`·`.sideAdSlot`·레일 래퍼(1.1765). 새 자리를 만들 때도 같은 보정을 걸 것.

## 페이지 이동 시 새 광고 (SPA 대응)
App Router 는 라우팅 시 레이아웃이 안 죽음 → 광고마다 `key={pathname}`(또는 페이지 번호)로 새 ins 를 만들면
AdFitUnit 이 스캔 스크립트를 다시 붙여 새 광고를 받는다.

## 정책 체크
- 버튼·시뮬 연타 영역 바로 옆 금지, 광고를 메뉴·링크처럼 꾸미기·유도 문구 금지.
- 광고가 콘텐츠보다 많으면 안 됨.
- 본인/지인 클릭 금지.
