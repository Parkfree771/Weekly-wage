'use client';

// 데스크톱 전용 본문 광고 공용 래퍼 — 기본은 사각(애드핏 300×250 · 애드센스 336×280),
// wide 를 주면 얇은 가로 띠(애드핏 728×90 · 애드센스 최대 970×90). 칸 크기는 adConfig 가 정한다.
// - lg 미만에서는 숨긴다 (모바일은 각 페이지의 AdBanner 자리가 담당)
// - 단위 미발급이면 자리째 렌더하지 않는다
// - zoom 역보정·기준선 여백 제거는 모듈 CSS(.slot)가 담당

import AdUnit from './AdUnit';
import useIsMobileViewport from './useIsMobileViewport';
import { AD_PREVIEW, ADFIT_UNITS, adSlotHeight } from './adConfig';
import styles from './DesktopBannerAd.module.css';

type Props = {
  /** 페이지 전환 등으로 새 광고를 받고 싶을 때 바꾸는 리마운트 키 */
  refreshKey?: string | number;
  /** 한 페이지의 두 번째 300×250 — 다른 단위를 쓴다(같은 단위를 두 번 넣으면 애드핏이 첫 자리만 채운다) */
  second?: boolean;
  /** 728×90 가로 배너 — 본문 위·중간처럼 세로 250 을 내주기 아까운 자리 */
  wide?: boolean;
};

export default function DesktopBannerAd({ refreshKey, second = false, wide = false }: Props) {
  // d-none d-lg-block 은 "보이지만 않을 뿐" 마운트는 그대로다 — 모바일에서도 요청이 나가
  // 아무도 못 보는 임프레션이 쌓인다. 숨김 기준(lg=992)과 같은 폭으로 렌더 자체를 막는다.
  const isMobile = useIsMobileViewport(991.98);

  const adfit = wide ? ADFIT_UNITS.desktopBanner : second ? ADFIT_UNITS.desktopSquareSecond : ADFIT_UNITS.desktopSquare;
  if (!AD_PREVIEW && !adfit.unit) return null;

  // 칸(높이 예약)은 서버 HTML 부터 그리고 광고만 데스크톱 확인 뒤에 넣는다 —
  // 하이드레이션 뒤에 칸이 생기면 아래 본문이 통째로 밀린다(CLS). 모바일에선 d-none 이라 자리도 안 먹는다.
  return (
    <div className={`d-none d-lg-block ${styles.slot}`} style={{ minHeight: `${adSlotHeight(adfit)}px` }}>
      {isMobile === false && (
        <AdUnit key={refreshKey} adfit={adfit} label={wide ? 'PC 가로' : second ? 'PC 본문 사각 (2)' : 'PC 본문 사각'} />
      )}
    </div>
  );
}
