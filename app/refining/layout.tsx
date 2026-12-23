import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

export const metadata: Metadata = {
  title: '로아 성장 시뮬레이터 · 재련 · 연마 · 마력 주입',
  description: '로스트아크 2부 성장을 한 화면에서. 슬롯 재련, 장비 연마, 마력 주입을 캐릭터 장비 그대로 불러와 돌려 보고, 목표 단계까지 드는 평균 재료와 골드를 확인합니다.',
  keywords: '로아 성장 시뮬, 로아 재련 시뮬, 로아 슬롯 재련, 로아 연마, 로아 장비 연마, 로아 마력 주입, 로아 마력 주입 시뮬, 로아 재련 비용, 로아 장인의 기운, 로아로골',
  openGraph: {
    images: ['/og-image.png'],
    title: '로아로골 | 로아 성장 시뮬레이터 · 재련 · 연마 · 마력 주입',
    description: '로스트아크 2부 성장을 한 화면에서. 슬롯 재련, 장비 연마, 마력 주입을 캐릭터 장비 그대로 불러와 돌려 보고, 목표 단계까지 드는 평균 재료와 골드를 확인합니다.',
    url: '/refining',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: {
    canonical: '/refining',
  },
}

export default function RefiningLayout({
  children,
}: {
  children: React.ReactNode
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
            "name": "로아로골 - 성장 시뮬레이터 (재련 · 연마 · 마력 주입)",
            "url": `${SITE_URL}/refining`,
            "description": "로스트아크 2부 성장을 한 화면에서. 슬롯 재련, 장비 연마, 마력 주입을 캐릭터 장비 그대로 불러와 돌려 보고, 목표 단계까지 드는 평균 재료와 골드를 확인합니다.",
            "applicationCategory": "GameApplication",
            "operatingSystem": "Any",
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "KRW"
            },
            "featureList": [
              "로아 슬롯 재련 시뮬레이터",
              "로아 장비 연마 · 효과 변환 시뮬레이터",
              "로아 마력 주입 시뮬레이터",
              "목표 단계까지 평균 재료 · 골드 계산"
            ]
          })
        }}
      />
    </>
  )
}
