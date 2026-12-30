'use client';

import { usePathname } from 'next/navigation';
import AdUnit from './AdUnit';
import useIsMobileViewport from './useIsMobileViewport';
import {
  AD_PREVIEW, AD_PROVIDER, MOBILE_INCONTENT, ADFIT_UNITS, ADFIT_INCONTENT_UNITS, MOBILE_AD_ZOOM_COMPENSATE, adSlotHeight, adSenseSize,
} from './adConfig';

interface AdBannerProps {
  className?: string;
  /**
   * 한 페이지에 모바일 광고가 여러 개 들어갈 때의 순번(0부터).
   * 넘기면 ADFIT_INCONTENT_UNITS 에서 그 번째 단위를 꺼내 쓰고, 단위가 모자라면 그 자리는 렌더하지 않는다.
   * 넘기지 않으면 단일 단위(mobileInContent)를 쓴다 — index 없는 자리는 페이지당 하나여야 한다
   * (같은 단위를 한 페이지에 두 번 넣으면 애드핏이 첫 자리만 채운다).
   */
  index?: number;
}

export default function AdBanner({ className, index }: AdBannerProps) {
  const pathname = usePathname();
  const isMobile = useIsMobileViewport();

  if (!MOBILE_INCONTENT) return null;
  const adfit = index === undefined ? ADFIT_UNITS.mobileInContent : ADFIT_INCONTENT_UNITS[index];
  if (!adfit?.unit) return null;

  // 이 컴포넌트의 광고는 전부 모바일 자리(d-md-none 또는 d-lg-none)다 — 데스크톱에서는
  // CSS 로 숨겨질 뿐 마운트는 되어 광고 요청이 나가므로, 992px 미만이 확인될 때만 광고를 넣는다.
  // (992 는 사용처 중 가장 넓은 숨김 기준(d-lg-none)에 맞춘 값 — 더 좁으면 노출 손실)
  // 미리보기는 위치 확인용이라 뷰포트와 상관없이 그린다.
  // 칸(높이 예약)은 서버 HTML 부터 그린다 — 하이드레이션 뒤에 칸이 생기면 아래 본문이 통째로 밀린다(CLS).
  // 칸은 d-lg-none 으로 데스크톱에서 숨는다(위 992 기준과 같은 폭).
  // key={pathname}: 페이지 이동마다 새 ins → 애드핏 스캔이 다시 돌아 새 광고를 받는다.
  // zoom 역보정 — 뷰포트가 0.8 로 축소 렌더되므로 그냥 두면 320×100 이 화면에서 256×80 이 된다.
  // 컨테이너에 1/0.8 을 걸어 실제 화면 px 를 규격 그대로 복원한다(데스크톱 레일과 동일 방식).
  // 애드센스 칸 폭 보장(2026-12-30) — 애드센스는 칸의 실제 폭을 재서 그 폭에 들어가는 소재만 보낸다.
  // 역보정(zoom 1.25) 안에서는 부모 폭이 1/1.25 로 줄어, 생활 제작의 창 사이 칸이 320 이 아니라 291 로 재어졌다.
  // 320×100 배너가 들어갈 수 없는 폭이라 배너 대신 "자세히 알아보기" 글자 단추 소재가 왔다(291 폭으로 그려져 넘치기까지).
  // 그래서 칸 폭을 규격 폭(320 · 336)까지 보장한다 — 부모보다 넓으면 좌우로 똑같이 넘겨 가운데에 둔다.
  // 화면보다 넓어지지는 않게 80vw(역보정 뒤 화면 폭)로 막는다.
  const wantWidth = AD_PROVIDER === 'adsense' ? adSenseSize(adfit).maxWidth : undefined;
  return (
    <div
      className={AD_PREVIEW ? className : `${className ?? ''} d-lg-none`}
      style={{ display: 'flex', justifyContent: 'center' }}
    >
      <div
        style={{
          flex: '0 0 auto',
          width: '100%',
          minWidth: wantWidth ? `min(${wantWidth}px, ${100 / MOBILE_AD_ZOOM_COMPENSATE}vw)` : undefined,
          zoom: MOBILE_AD_ZOOM_COMPENSATE,
          minHeight: `${adSlotHeight(adfit)}px`,
        }}
      >
        {(AD_PREVIEW || isMobile) && (
          <AdUnit key={pathname} adfit={adfit} label="모바일 본문" />
        )}
      </div>
    </div>
  );
}
