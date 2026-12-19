'use client';

import { usePathname } from 'next/navigation';
import AdSenseUnit from './AdSenseUnit';
import useIsMobileViewport from './useIsMobileViewport';
import {
  AD_PREVIEW, MOBILE_INCONTENT, ADSENSE_SLOTS, AD_SIZES, MOBILE_AD_ZOOM_COMPENSATE,
} from './adConfig';

interface AdBannerProps {
  className?: string;
  /** 얇은 띠(320×100) — 카드가 길게 이어지는 화면에서 광고가 본문을 덮지 않게(숙제 체크) */
  thin?: boolean;
}

export default function AdBanner({ className, thin = false }: AdBannerProps) {
  const pathname = usePathname();
  const isMobile = useIsMobileViewport();

  if (!MOBILE_INCONTENT) return null;
  const size = thin ? AD_SIZES.mobileThin : AD_SIZES.mobileInContent;

  // 이 컴포넌트의 광고는 전부 모바일 자리(d-md-none 또는 d-lg-none)다 — 데스크톱에서는
  // CSS 로 숨겨질 뿐 마운트는 되어 광고 요청이 나가므로, 992px 미만이 확인될 때만 광고를 넣는다.
  // (992 는 사용처 중 가장 넓은 숨김 기준(d-lg-none)에 맞춘 값 — 더 좁으면 노출 손실)
  // 미리보기는 위치 확인용이라 뷰포트와 상관없이 그린다.
  // 칸(높이 예약)은 서버 HTML 부터 그린다 — 하이드레이션 뒤에 칸이 생기면 아래 본문이 통째로 밀린다(CLS).
  // 칸은 d-lg-none 으로 데스크톱에서 숨는다(위 992 기준과 같은 폭).
  // key={pathname}: 페이지 이동마다 새 ins → 새 광고.
  // zoom 역보정 — 뷰포트가 0.8 로 축소 렌더되므로 그냥 두면 칸이 화면에서 0.8 배로 줄어든다.
  // 컨테이너에 1/0.8 을 걸어 실제 화면 px 를 칸 크기 그대로 복원한다(데스크톱 레일과 동일 방식).
  return (
    <div
      className={AD_PREVIEW ? className : `${className ?? ''} d-lg-none`}
      style={{ zoom: MOBILE_AD_ZOOM_COMPENSATE, minHeight: `${size.height}px` }}
    >
      {(AD_PREVIEW || isMobile) && (
        <AdSenseUnit
          key={pathname}
          slot={ADSENSE_SLOTS.mobileInContent}
          size={size}
          label={thin ? '모바일 얇은 띠' : '모바일 본문'}
        />
      )}
    </div>
  );
}
