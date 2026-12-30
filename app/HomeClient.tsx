'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { preload } from 'react-dom';
import { Container } from 'react-bootstrap';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import styles from './page.module.css';
import type { ItemQuote } from '@/components/ItemSelector';
import type { PackagePost } from '@/types/package';
import MarketHero from '@/components/MarketHero';
import GrowthShopEfficiency from '@/components/GrowthShopEfficiency';
import { PriceChartProvider } from '@/components/PriceChartContainer';

// 차트 틀(카테고리·아이템 버튼)은 서버에서도 그린다 — 서버가 넘긴 시세(initialQuotes)가 아이템 버튼에
// 첫 HTML 부터 실려 스피너 없이 보이고 검색엔진도 읽는다. 차트 그림 자체(Compact/MiniPriceChart)는
// PriceChartContainer 안에서 여전히 클라이언트 전용이다.
// ("오늘의 시세" 카드 줄은 2026-10 리프레시에서 뺐다 — 같은 시세를 아이템 버튼이 보여 준다)

const PriceComparisonStats = dynamic(() => import('@/components/PriceComparisonStats'), {
  loading: () => (
    <div className="text-center py-5" style={{ minHeight: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="spinner-border text-secondary" role="status">
        <span className="visually-hidden">차트 로딩중...</span>
      </div>
    </div>
  ),
  ssr: false
});

// 특별 이벤트 대비 현재가 — 차트 컨텍스트를 읽으므로 PriceChartProvider 안에서만 산다
const PriceEventCompare = dynamic(() => import('@/components/PriceEventCompare'), { ssr: false });

// 차트 틀은 dynamic 이 아닌 일반 import(맨 위) — 서버가 마크업을 그리는 컴포넌트를 dynamic 으로 불러오면
// CSS 가 첫 HTML 의 <link> 에 안 실리고 JS 조각이 받아진 뒤에야 붙어, 스타일 없는 버튼·아이콘이 먼저 보인다.


export default function HomeClient({ initialQuotes, packages }: {
  initialQuotes?: Record<string, ItemQuote>;
  /** 맨 위 띠에 얹을 판매 중 패키지(서버가 lib/home-packages.ts 로 읽어 넘긴다) */
  packages?: PackagePost[];
}) {
  // 가격 히스토리 preload — 메인 시세 차트 전용이라 루트 레이아웃이 아닌 여기서만.
  // fetch URL과 정확히 일치해야 브라우저가 preload를 재사용함(price-history-client.ts).
  preload('/data/history_archive.json', { as: 'fetch', crossOrigin: 'anonymous' });
  preload('/api/price-data/history', { as: 'fetch', crossOrigin: 'anonymous' });

  return (
    <div className={styles.mainContainer}>
      <Container fluid className="mt-2 mt-md-3" style={{ maxWidth: '1400px', margin: '0 auto' }}>
        {/* 맨 위 띠 — 판매 중인 최신 패키지(일반·아바타) */}
        <MarketHero packages={packages} />

        {/* 가격 추이 차트 */}
        {/* 광고와 이벤트 대비 카드까지 Provider 안에 둔다 — Provider 는 children 을 차트 바로 뒤에
            그대로 내보내므로 화면 순서는 그대로이고, 카드가 차트 컨텍스트(선택 아이템)를 읽을 수 있다 */}
        {/* 아래 블록들은 간격을 styles.homeBlock 한 곳에서만 준다 — 콘텐츠·광고가 번갈아 나오는
            구간이라 사이 간격이 제각각이면 광고가 어느 콘텐츠에 딸린 건지 안 읽힌다. */}
        <PriceChartProvider initialQuotes={initialQuotes}>
          {/* 가격 분석 통계 */}
          <div className={styles.homeBlock}>
            <PriceComparisonStats />
          </div>

          {/* 통계 바 아래 모바일 광고는 2026-12-23 뺐다 — 이벤트 대비 카드가 안 나오는 아이템(2부 재료 전부)에서는
              아래 광고와 맞붙어 광고 두 칸이 연달아 서고, 그 사이에 본문이 하나도 없었다. 모바일 본문 광고는 아래 한 줄만 */}

          {/* 특별 이벤트 대비 현재가 — 위 차트가 보고 있는 아이템을 그대로 따라간다 */}
          <div className={styles.homeBlock}>
            <PriceEventCompare />
          </div>

          {/* 광고 규칙(홈 · 재련 · 생활 제작 공통, 2026-12-24): 본문 사이에는 얇은 띠, 본문을 다 본 맨 아래에는 데스크톱만 큰 300×250(모바일은 맨 아래도 얇은 띠).
              사이에 큰 광고를 끼우면 다음 본문이 화면 밖으로 밀려 흐름이 끊긴다. */}
          {/* 차트 · 통계와 교환 효율 사이 — 얇은 띠 (데스크톱 728×90 · 모바일 320×100) */}
          <div className={`${styles.homeBlock} ${styles.homeAdBlock} d-none d-lg-block`}>
            <DesktopBannerAd wide />
          </div>
          <div className={`${styles.homeBlock} ${styles.homeAdBlock} d-block d-lg-none`}>
            <AdBanner index={0} />
          </div>

          {/* 성장 이관 상점 교환 효율 — 주화를 사서 바꿨을 때 남는 비율 순위 (2부 재료 시세 연결).
              주화 값 상자를 누르면 위 차트가 주화로 바뀌므로 차트 컨텍스트(Provider) 안에 둔다 */}
          <div className={styles.homeBlock}>
            <GrowthShopEfficiency initialQuotes={initialQuotes} />
          </div>

          {/* 본문 맨 아래 — 데스크톱 · 모바일 모두 큰 사각(2026-12-29: 모바일도 맨 아래는 큰 칸 — 애드센스 보고서에서
              클릭 110건 중 84건이 300×250 이었고, 본문을 다 본 뒤 자리라 흐름을 끊지 않는다. 본문 사이는 계속 얇은 띠) */}
          <div className={`${styles.homeBlock} ${styles.homeAdBlock} d-none d-lg-block`}>
            <DesktopBannerAd />
          </div>
          <div className={`${styles.homeBlock} ${styles.homeAdBlock} d-block d-lg-none`}>
            <AdBanner />
          </div>
        </PriceChartProvider>

        {/* 사이트 소개 — 홈의 유일한 h1. 2026-09-04 접기 토글 제거: 항상 노출 */}
        <div className="mt-4 mt-md-5">
          <h1 className="h4 mb-2">로아로골 - 로아 패키지 효율 &amp; 시세 차트</h1>
          {/* 본문 안의 글자 링크 — 상단 메뉴 말고도 홈 본문에서 패키지 효율로 가는 길을 둔다(검색 사이트링크용, 2026-12-30).
              핵심인 패키지 효율을 맨 앞에 둔다 */}
          <p className="small mb-0" style={{ color: 'var(--text-muted)', lineHeight: 1.9 }}>
            {[
              ['/package', '로아 패키지 효율'],
              ['/package/azena-blessing', '아제나의 축복 효율'],
              ['/package/arke-blessing', '아르케의 축복 효율'],
              ['/package/pcroom-event', 'PC방 이벤트 효율'],
              ['/refining', '2부 성장 시뮬'],
            ].map(([href, label], i) => (
              <span key={href}>
                {i > 0 && ' · '}
                <Link href={href} prefetch={false} style={{ color: 'var(--color-primary)', fontWeight: i === 0 ? 700 : 500 }}>{label}</Link>
              </span>
            ))}
          </p>
        </div>

      </Container>
    </div>
  );
}
