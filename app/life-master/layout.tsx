import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site-config';

export const metadata: Metadata = {
  title: '로아 생활 제작 계산기 · 루멘테르 융화 재료 · 마력핵 손익',
  description: '루멘테르 융화 재료, 보구 마력핵, 장신구 마력핵 제작 손익을 실시간 거래소 최저가로 계산합니다. 생명의 결정 소모량과 제작 비용, 판매 수수료를 뺀 순익을 한 화면에서 확인하세요.',
  keywords: '로아 생활 제작, 로아 루멘테르 융화 재료, 로아 융화 재료 제작, 로아 보구 마력핵, 로아 장신구 마력핵, 로아 생명의 결정, 로아 2부 생활, 로아 생활 효율, 로아로골',
  openGraph: {
    title: '로아로골 | 로아 생활 제작 계산기 · 루멘테르 융화 재료 · 마력핵 손익',
    description: '루멘테르 융화 재료, 보구 마력핵, 장신구 마력핵 제작 손익을 실시간 거래소 최저가로 계산합니다. 생명의 결정 소모량과 제작 비용, 판매 수수료를 뺀 순익을 한 화면에서 확인하세요.',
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
    title: '로아로골 | 로아 생활 제작 계산기 · 루멘테르 융화 재료 · 마력핵 손익',
    description: '루멘테르 융화 재료, 보구 마력핵, 장신구 마력핵 제작 손익을 실시간 거래소 최저가로 계산합니다. 생명의 결정 소모량과 제작 비용, 판매 수수료를 뺀 순익을 한 화면에서 확인하세요.',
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
            "description": "루멘테르 융화 재료 · 보구 마력핵 · 장신구 마력핵 제작 손익을 실시간 거래소 최저가로 계산",
            "applicationCategory": "GameApplication",
            "operatingSystem": "Any",
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "KRW"
            },
            "featureList": [
                            "루멘테르 융화 재료 · 보구 마력핵 · 장신구 마력핵 제작 손익 계산",
              "로아 거래소 실시간 가격 반영",
              "생명의 결정 소모량 · 제작 비용 감소 · 판매 수수료 반영"
            ]
          })
        }}
      />
    </>
  );
}
