// 광고 설정 한 곳 모음.

// 미리보기 모드.
// true  = 실제 광고 대신 "여기에 광고 들어감" placeholder(자리/크기)만 표시. 배치 확인용.
// false = 실제 광고(<ins>) 동작. (단, 아래 단위 ID가 채워진 자리에만 렌더됨)
// 상수로 두면 켠 채로 배포될 위험이 있어 환경변수로 켠다 — 로컬 .env.local 에 NEXT_PUBLIC_AD_PREVIEW=1.
// 운영(Netlify)에는 이 변수를 넣지 않는다.
export const AD_PREVIEW = process.env.NEXT_PUBLIC_AD_PREVIEW === '1';

// 모바일 뷰포트 초기 배율 — app/layout.tsx 의 viewport.initialScale 이 이 값을 쓴다.
// 페이지를 축소 렌더하므로 광고를 그대로 두면 320×100 이 256×80 으로 나가 규격 미달이 된다.
// (2026-07-28 애드핏 매체 심사 보류 사유가 정확히 이것) 광고 컨테이너에 역배율을 걸어 실제 화면 px 를 복원한다.
// 데스크톱이 body zoom 0.85 에 AD_ZOOM_COMPENSATE 를 거는 것과 같은 방식.
export const MOBILE_VIEWPORT_SCALE = 0.8;
export const MOBILE_AD_ZOOM_COMPENSATE = 1 / MOBILE_VIEWPORT_SCALE;

// 모바일 본문 인-콘텐츠 광고(AdBanner) 사용 여부.
// 모바일은 하단 앵커를 코드로 두지 않고 앱(AdMob BannerAdBar)과 같은 위치의 인-콘텐츠만 쓴다.
export const MOBILE_INCONTENT = true;

// ── 광고사 선택 ──
// 모든 광고 자리는 AdUnit 을 거쳐 이 값에 따라 애드핏 또는 애드센스로 나간다. 되돌릴 땐 이 한 줄만 바꾼다.
// 2026-12-29 애드센스로 전환 — 12-23 업데이트 뒤 애드핏 레일 클릭률이 0.11~0.19%(8~10월 0.8~1.5%)로 떨어졌고
// 같은 광고(브랜드 노출형)만 반복돼, 방문자 관심사 맞춤이 되는 애드센스로 바꿨다.
// (2026-12-24 에는 반대로 애드센스 → 애드핏이었다. 자리·칸 크기는 두 광고사가 같은 값을 쓴다)
export type AdProvider = 'adfit' | 'adsense';
export const AD_PROVIDER = 'adsense' as AdProvider;

// ── 구글 애드센스 ──
export const ADSENSE_CLIENT = 'ca-pub-6944494802169618';
// 애드센스 광고 단위 ID(data-ad-slot). 애드센스는 같은 단위를 한 페이지에 여러 번 넣어도 전부 채운다 —
// 자리 종류별로만 나눠 보고서에서 어느 종류가 버는지 구분한다.
//
// 칸 크기는 애드센스 2026-10-27~12-24 보고서(소재 크기별 노출 1,000회당 수입)를 보고 정했다:
//   300×250 $0.16 · 300×600 $0.13 · 970×250 $0.08 · 160×600 $0.07 · 970×90 $0.05 · 728×90 $0.04
// → 레일은 넓은 화면에서 300×600, PC 사각은 336×280 칸(336×280·300×250 이 경쟁), 모바일 본문은 336×280 칸.
//   가로 띠는 단가가 가장 낮지만 높이 90 그대로 둔다 — 본문 사이 자리라 큰 광고를 끼우면 다음 본문이 화면 밖으로
//   밀린다(광고 규칙 2026-12-24: 본문 사이는 얇은 띠, 맨 아래만 큰 사각). 폭만 970 까지 열어 970×90 도 경쟁시킨다.
// 칸보다 작은 소재가 오면 가운데 정렬되고, 칸을 넘는 소재는 오지 않는다.
type AdSenseConfig = { slot: string; size?: AdSize };
const ADSENSE = {
  // 모바일 본문 — 336×280 칸. 폭은 부모를 따른다(좁은 폰에서 넘치지 않게)
  mobile: { slot: '7066956784', size: { width: '100%', maxWidth: 336, height: 280 } },
  // 모바일 얇은 띠 — 한 페이지에 여러 번 들어가는 자리(패키지·숙제 체크). 320×100·320×50
  mobileThin: { slot: '7066956784', size: { width: '100%', maxWidth: 320, height: 100 } },
  // PC 가로 띠(애드센스 단위 "PC-가로") — 애드핏 728×90 자리. 970×90 · 728×90
  desktopThin: { slot: '1926310741', size: { width: '100%', maxWidth: 970, height: 90 } },
  // PC 사각 336×280
  desktopSquare: { slot: '7923200898', size: { width: 336, height: 280 } },
  // PC 사각 — 칸 크기를 애드핏과 같게 두는 자리(패키지 상세 좌측 250×250: 칼럼 340px 에 더 큰 칸이 안 들어간다)
  desktopSquareSame: { slot: '7923200898' },
  // PC 레일(좌우 공용) — 160×600, 넓은 화면은 ADSENSE_RAIL_WIDE
  rail: { slot: '6748226739' },
} satisfies Record<string, AdSenseConfig>;
// 넓은 화면 레일 칸 — 300×600. 애드센스 2026-10-27~12-24 보고서에서 레일에 나간 소재 중
// 300×600 은 노출 1,000회당 $0.13, 160×600 은 $0.07 이었다. 애드센스일 때만 쓴다(애드핏 레일 단위는 160×600 고정).
export const ADSENSE_RAIL_WIDE = { width: 300, height: 600 };

/** AdSenseUnit 이 받는 칸 크기 */
export type AdSize = { width: number | string; maxWidth?: number; height: number | string; minHeight?: number };

// ── 카카오 애드핏 ──
// adsense: 같은 자리를 애드센스로 낼 때의 단위와 칸 크기. size 가 없으면 width·height 를 그대로 쓴다.
export type AdFitUnitConfig = { unit: string; width: number; height: number; adsense?: AdSenseConfig };

/** 이 자리를 애드센스로 낼 때의 칸 크기 */
export function adSenseSize(cfg: AdFitUnitConfig): AdSize {
  return cfg.adsense?.size ?? { width: cfg.width, height: cfg.height };
}

/** 지금 광고사 기준으로 이 자리가 차지하는 높이(px) — 광고가 채워지기 전에 칸을 예약할 때 쓴다 */
export function adSlotHeight(cfg: AdFitUnitConfig): number {
  if (AD_PROVIDER !== 'adsense') return cfg.height;
  const h = adSenseSize(cfg).height;
  return typeof h === 'number' ? h : cfg.height;
}

// 애드핏 광고단위 ID (애드핏 > 광고관리에서 발급). 규격이 고정이라 크기도 같이 둔다.
// width/height 는 "콘솔에 등록된 규격"을 그대로 적는 것이지 여기서 정하는 값이 아니다 —
// 숫자만 바꾸면 규격 불일치로 광고가 안 채워진다. 빈 unit 은 렌더하지 않는다.
//
// 자리마다 단위를 따로 둔다. 같은 단위 ID 를 한 페이지에 두 번 넣으면 애드핏이 첫 자리만
// 채우고 나머지 <ins> 는 display:none 으로 남긴다(1페이지 1단위가 원칙).
export const ADFIT_UNITS = {
  // 모바일 본문 300×250 — index 없이 AdBanner 를 부르는 모든 자리에서 쓰는 단일 단위
  // (홈·계산기류 본문 아래. 페이지당 한 번만 불러야 한다). 2026-12-24 발급 "모바일 본문 300x250".
  // 그 전에 쓰던 320×100(DAN-bo9jwUZBhdAH4HWn)은 2026-09~10 eCPM 이 25~64원으로 전 단위 중 가장 낮았다.
  // 한 페이지에 광고가 여러 개인 자리(패키지·숙제 체크)는 얇은 320×100 ADFIT_INCONTENT_UNITS 를 index 로 받는다.
  mobileInContent: { unit: 'DAN-mKxSLLdkYtRvqauZ', width: 300, height: 250, adsense: ADSENSE.mobile },
  sidebarLeft: { unit: 'DAN-LhB3sf1lcaZ0pCFD', width: 160, height: 600, adsense: ADSENSE.rail },     // PC 레일 좌
  sidebarRight: { unit: 'DAN-cf5UrXPfQYUZYdhv', width: 160, height: 600, adsense: ADSENSE.rail },    // PC 레일 우
  // 패키지 상세 PC 좌측 칼럼(340px) — 계산 결과 카드 아래 남는 공간. 모바일에서는 렌더하지 않는다.
  packageDetailSquare: { unit: 'DAN-9tfnO1mRCb1HDe0S', width: 250, height: 250, adsense: ADSENSE.desktopSquareSame },
  // 데스크톱 본문 300×250 — DesktopBannerAd 기본 단위. 페이지당 한 번만. 2026-12-24 발급 "PC 본문 300x250 1".
  // 2026-09~10 보고서에서 300×250 은 eCPM 196~909원, 728×90 은 59~92원이라 본문 아래 자리를 이쪽으로 옮겼다.
  // 페이지가 달라 같은 단위를 써도 되지만 리포트는 전 자리 합산으로 나온다.
  desktopSquare: { unit: 'DAN-IFxVOsBSxnmRKsoZ', width: 300, height: 250, adsense: ADSENSE.desktopSquare },
  // 데스크톱 본문 300×250 두 번째 — 한 페이지에 본문 광고가 둘일 때 아래쪽 자리(재련 결과 아래). "PC 본문 300x250 2"
  desktopSquareSecond: { unit: 'DAN-Y1nlviLIvdX0BgrI', width: 300, height: 250, adsense: ADSENSE.desktopSquare },
  // 데스크톱 728×90 가로 배너 — 본문 위·중간처럼 세로 250 을 내주기 아까운 자리(숙제 체크 맨 위, 재련 목표 아래).
  // (두 번째 728×90 단위 DAN-XWlARWwdT4rTl87p 는 이제 쓰지 않는다)
  desktopBanner: { unit: 'DAN-Lhv3yJ7AdoJ1LBwZ', width: 728, height: 90, adsense: ADSENSE.desktopThin },
  // 패키지 갤러리 페이저 아래 300×250 (태블릿·데스크톱, ≥768).
  packageGalleryBottomSquare: { unit: 'DAN-kyVf0sEBwSwVTHcy', width: 300, height: 250, adsense: ADSENSE.desktopSquare },
} satisfies Record<string, AdFitUnitConfig>;

// 한 페이지에 모바일 인-콘텐츠 광고가 여러 번 들어가는 자리(패키지 갤러리·상세, 숙제 체크)용.
// AdBanner 에 index 를 넘기면 그 번째 단위를 꺼내 쓴다. 반드시 자리마다 다른 단위여야 한다.
// 배열 길이 = 한 페이지에서 index 로 나갈 수 있는 광고 개수다. 단위가 모자라면 남는 자리는
// 아예 렌더하지 않는다(빈 박스가 생기는 것보다 낫다).
//
// 쓰지 않고 묵혀 둔 단위를 다른 자리에 돌려쓰지 말 것 — 2026-09-21 에 한 번도 노출된 적 없던
// DAN-5AUDzC6VzTXU6X8H 를 재활용했더니 그 자리만 광고가 안 채워졌다. 자리를 늘릴 땐 새로 발급한다.
// (구 320×50 단위 DAN-Dh2QTY00kZEzZjcQ · DAN-gceZS4W9pO1EXNBI · DAN-4kNsokjK16GLvNCx 도 유휴 상태)
export const ADFIT_INCONTENT_UNITS: AdFitUnitConfig[] = [
  { unit: 'DAN-HcRDLCdAdQSBLtJP', width: 320, height: 100, adsense: ADSENSE.mobileThin },
  { unit: 'DAN-8VBNfDsX666bO2Kg', width: 320, height: 100, adsense: ADSENSE.mobileThin },
  { unit: 'DAN-sM9Xq1pUGzV8YekD', width: 320, height: 100, adsense: ADSENSE.mobileThin },
];
