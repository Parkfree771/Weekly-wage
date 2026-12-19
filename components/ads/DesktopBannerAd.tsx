'use client';

// 데스크톱 전용 가로 띠 광고 공용 래퍼.
// - lg 미만에서는 숨긴다 (모바일은 각 페이지의 AdBanner 자리가 담당)
// - 슬롯 미발급이면 자리째 렌더하지 않는다
// - zoom 역보정·기준선 여백 제거는 모듈 CSS(.slot)가 담당

import AdSenseUnit from './AdSenseUnit';
import useIsMobileViewport from './useIsMobileViewport';
import { AD_PREVIEW, ADSENSE_SLOTS, AD_SIZES } from './adConfig';
import styles from './DesktopBannerAd.module.css';

type Props = {
  /** 페이지 전환 등으로 새 광고를 받고 싶을 때 바꾸는 리마운트 키 */
  refreshKey?: string | number;
  /** 큰 가로(높이 250) 시험 자리 — 970×250 빌보드까지 받는다. 2026-10-30 홈·재련 두 곳만 */
  tall?: boolean;
};

export default function DesktopBannerAd({ refreshKey, tall = false }: Props) {
  // d-none d-lg-block 은 "보이지만 않을 뿐" 마운트는 그대로다 — 모바일에서도 요청이 나가
  // 아무도 못 보는 임프레션이 쌓인다. 숨김 기준(lg=992)과 같은 폭으로 렌더 자체를 막는다.
  const isMobile = useIsMobileViewport(991.98);

  // 큰 가로 시험 단위가 아직 없으면 기존 가로 단위로 채운다(adConfig 주석 참고)
  const slot = tall ? (ADSENSE_SLOTS.desktopTall || ADSENSE_SLOTS.desktopHorizontal) : ADSENSE_SLOTS.desktopHorizontal;
  if (!AD_PREVIEW && !slot) return null;
  const size = tall ? AD_SIZES.desktopTall : AD_SIZES.desktopHorizontal;

  // 칸(높이 예약)은 서버 HTML 부터 그리고 광고만 데스크톱 확인 뒤에 넣는다 —
  // 하이드레이션 뒤에 칸이 생기면 아래 본문이 통째로 밀린다(CLS). 모바일에선 d-none 이라 자리도 안 먹는다.
  return (
    <div className={`d-none d-lg-block ${styles.slot}`} style={{ minHeight: `${size.height}px` }}>
      {isMobile === false && (
        <AdSenseUnit
          key={refreshKey}
          slot={slot}
          size={size}
          label={tall ? 'PC 큰 가로 (시험)' : 'PC 가로'}
        />
      )}
    </div>
  );
}
