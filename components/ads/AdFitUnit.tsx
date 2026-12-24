'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import AdPlaceholder from './AdPlaceholder';
import { AD_PREVIEW } from './adConfig';
import type { AdFitUnitConfig } from './adConfig';

interface AdFitUnitProps {
  /** 애드핏 광고단위(ID + 콘솔에 등록된 규격). unit 이 비어 있으면 렌더하지 않는다(미리보기 제외). */
  adfit: AdFitUnitConfig;
  /** 미리보기 박스에 찍을 자리 이름 */
  label: string;
  className?: string;
  style?: CSSProperties;
}

// 카카오 애드핏 광고 단위.
//
// 애드핏의 ba.min.js 는 "실행 시점에 아직 안 채워진
// .kakao_ad_area 를 찾아 채우는" 일회성 스캔이다. 그래서 로더를 head 에 두면
// 클라이언트 라우팅으로 새로 생긴 광고 자리는 영영 안 채워진다.
// → 광고 자리마다 마운트 시점에 스크립트를 새로 붙여 스캔을 다시 돌린다.
//
// ins 의 display:none 은 애드핏 규격이다. 광고가 채워질 때 스크립트가 직접 풀어주고,
// 안 채워지면 숨은 채로 남는다.
//
// ins 는 마운트 후에만 렌더한다 — 서버 HTML에 포함하면 head 의 애드핏 로더가
// 하이드레이션 전에 광고를 채워버려(스타일 변경 + 자식 주입) hydration mismatch 가 난다.
// 로더가 ins 보다 먼저 실행되면 빈 스캔으로 끝나고 아래 per-mount 스크립트가 채운다.
//
// 스캔은 페이지 전체의 빈 자리를 한 번에 채우므로, 같은 커밋에 마운트된 자리들은
// 스크립트를 한 번만 붙인다 (광고 4개 페이지 = 실행 4번 → 1번). 자리마다 스캔이
// 돌던 것과 채워지는 자리는 동일하다 — 다음 매크로태스크 시점엔 모든 ins 가 DOM 에 있다.
//
// 페이지 이동 때 새 광고를 받으려면 부르는 쪽에서 key 를 바꿔 새 ins 를 만든다.
const ADFIT_SRC = 'https://t1.kakaocdn.net/kas/static/ba.min.js';
let scanQueued = false;

function queueAdfitScan() {
  if (scanQueued) return;
  scanQueued = true;
  setTimeout(() => {
    scanQueued = false;
    const script = document.createElement('script');
    script.src = ADFIT_SRC;
    script.async = true;
    // 실행이 끝난 태그는 쓸모가 없으니 치워서 라우팅마다 body 에 쌓이지 않게 한다
    script.onload = script.onerror = () => script.remove();
    document.body.appendChild(script);
  }, 0);
}

export default function AdFitUnit({ adfit, label, className, style }: AdFitUnitProps) {
  const [mounted, setMounted] = useState(false);
  const queued = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || queued.current || AD_PREVIEW || !adfit.unit) return;
    queued.current = true;
    queueAdfitScan();
  }, [mounted, adfit.unit]);

  if (AD_PREVIEW) {
    return (
      <div className={className} style={style}>
        <AdPlaceholder
          label={`광고 · ${label}`}
          sub={`애드핏 ${adfit.width}×${adfit.height}`}
          // lineHeight: 광고 자리 CSS 가 기준선 여백을 없애려 line-height 0 을 걸어 둔 곳이 있다
          style={{ width: `${adfit.width}px`, height: `${adfit.height}px`, minHeight: `${adfit.height}px`, margin: '0 auto', lineHeight: 1.3 }}
        />
      </div>
    );
  }

  if (!adfit.unit) return null;

  return (
    <div className={className} style={{ textAlign: 'center', ...style }}>
      {mounted && (
        <ins
          className="kakao_ad_area"
          style={{ display: 'none' }}
          data-ad-unit={adfit.unit}
          data-ad-width={String(adfit.width)}
          data-ad-height={String(adfit.height)}
        />
      )}
    </div>
  );
}
