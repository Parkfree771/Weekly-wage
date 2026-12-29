'use client';

import type { CSSProperties } from 'react';
import AdFitUnit from './AdFitUnit';
import AdSenseUnit from './AdSenseUnit';
import { AD_PROVIDER, adSenseSize } from './adConfig';
import type { AdFitUnitConfig } from './adConfig';

interface AdUnitProps {
  /** 광고 자리 설정 — 애드핏 단위·칸 크기와, 같은 자리의 애드센스 단위(adsense) */
  adfit: AdFitUnitConfig;
  /** 미리보기 박스에 찍을 자리 이름 */
  label: string;
  className?: string;
  style?: CSSProperties;
}

// 광고 자리 하나 — adConfig 의 AD_PROVIDER 에 따라 애드핏 또는 애드센스로 낸다.
// 모든 자리가 이 컴포넌트를 거치므로 광고사를 바꿀 때 자리 쪽 코드는 손대지 않는다.
// 애드센스 칸 크기는 adConfig 의 adsense.size(없으면 애드핏과 같은 크기). 애드센스 단위가 없는 자리는 애드센스일 때 비운다.
// 페이지 이동 때 새 광고를 받으려면 부르는 쪽에서 key 를 바꾼다(두 광고사 공통).
export default function AdUnit({ adfit, label, className, style }: AdUnitProps) {
  if (AD_PROVIDER === 'adsense') {
    return (
      <AdSenseUnit
        slot={adfit.adsense?.slot ?? ''}
        size={adSenseSize(adfit)}
        label={label}
        className={className}
        style={style}
      />
    );
  }
  return <AdFitUnit adfit={adfit} label={label} className={className} style={style} />;
}
