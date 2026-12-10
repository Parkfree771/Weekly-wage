import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site-config';

export const metadata: Metadata = {
  title: '로아 생활 제작 계산기 · 융화재료 손익 · 2부 생명의 결정',
  description: '아비도스 융화재료 제작 손익을 실시간 거래소 시세로 계산합니다. 2부에서 생활 레벨 통합 · 생명의 결정으로 바뀌는 생활 변경 사항도 함께 정리했습니다.',
  keywords: '로아 생활 제작, 로아 융화재료 제작, 로아 생활 효율, 로아 생명의 결정, 로아 2부 생활, 로아 생활 레벨 통합, 로아로골',
  openGraph: {
    title: '로아로골 | 로아 생활 제작 계산기 · 융화재료 손익 · 2부 생명의 결정',
    description: '아비도스 융화재료 제작 손익을 실시간 거래소 시세로 계산합니다. 2부에서 생활 레벨 통합 · 생명의 결정으로 바뀌는 생활 변경 사항도 함께 정리했습니다.',
    url: '/life-master',
    siteName: '로아로골',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: '로아로골 - 생활 제작 계산기'
      }
    ],
    locale: 'ko_KR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '로아로골 | 로아 생활 제작 계산기 · 융화재료 손익 · 2부 생명의 결정',
    description: '아비도스 융화재료 제작 손익을 실시간 거래소 시세로 계산합니다. 2부에서 생활 레벨 통합 · 생명의 결정으로 바뀌는 생활 변경 사항도 함께 정리했습니다.',
    images: ['/og-image.png'],
  },
  alternates: {
    canonical: '/life-master',
  },
};

export default function LifeMasterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      {/* SEO를 위한 JSON-LD 구조화된 데이터 - WebApplication */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": "로아로골 - 생활 제작 계산기",
            "url": `${SITE_URL}/life-master`,
            "description": "로아 융화재료 제작 손익을 실시간 거래소 가격으로 분석하고 2부 생활 변경(생명의 결정)을 정리",
            "applicationCategory": "GameApplication",
            "operatingSystem": "Any",
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "KRW"
            },
            "featureList": [
                            "로아 융화재료 제작 손익 분석",
              "로아 거래소 실시간 가격 반영",
              "로아 2부 생활 변경 정리 (생활 레벨 통합 · 생명의 결정)"
            ]
          })
        }}
      />
    </>
  );
}
