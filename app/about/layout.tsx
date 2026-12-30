import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site-config';

export const metadata: Metadata = {
  title: '사이트 소개',
  description: '로아로골은 로스트아크 패키지 효율 계산을 중심으로 2부 성장 시뮬(슬롯 재련·연마·마력 주입), 콘텐츠 보상 정리, 숙제 체크, 거래소 시세 차트를 제공하는 무료 웹 서비스입니다.',
  openGraph: {
    images: ['/og-image.png'],
    title: '로아로골 | 사이트 소개',
    description: '로아로골은 로스트아크 패키지 효율 계산을 중심으로 2부 성장 시뮬(슬롯 재련·연마·마력 주입), 콘텐츠 보상 정리, 숙제 체크, 거래소 시세 차트를 제공하는 무료 웹 서비스입니다.',
    url: '/about',
    siteName: '로아로골',
  },
  alternates: {
    canonical: '/about',
  },
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      {/* SEO를 위한 JSON-LD 구조화된 데이터 - Organization */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            "name": "로아로골",
            "url": SITE_URL,
            "logo": `${SITE_URL}/icon.png`,
            "description": "로아로골 - 로스트아크 2부 기준 패키지 효율 계산, 성장 시뮬, 콘텐츠 보상 정리, 숙제 체크, 거래소 시세 차트를 제공하는 무료 웹 서비스",
            "foundingDate": "2025",
            "sameAs": []
          })
        }}
      />
      {/* SEO를 위한 JSON-LD 구조화된 데이터 - WebSite */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "로아로골",
            "alternateName": ["로아 패키지 효율", "로아 성장 시뮬", "로아 시세"],
            "url": SITE_URL,
            "publisher": {
              "@type": "Organization",
              "name": "로아로골"
            }
          })
        }}
      />
    </>
  );
}
