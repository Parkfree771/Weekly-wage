import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

// 낙원 시즌5 = 지옥 시즌5 — 같은 콘텐츠를 두 이름으로 찾으므로 제목 · 설명에 둘 다 적는다
export const metadata: Metadata = {
  title: '로아 낙원 시즌5 지옥 보상 계산기',
  description: '로스트아크 낙원 시즌5 지옥 보상을 전투력 구간·층수별로 정리하고, 상자 구성품의 골드 가치와 기댓값을 실시간 거래소 시세로 계산합니다.',
  keywords: '로아 낙원 시즌5, 로아 지옥 시즌5, 로아 지옥 보상, 로아 낙원 보상, 로아 지옥 보상 계산기, 로아로골',
  openGraph: {
    images: ['/og-image.png'],
    title: '로아로골 | 로아 낙원 시즌5 지옥 보상 계산기',
    description: '로스트아크 낙원 시즌5 지옥 보상을 전투력 구간·층수별로 정리하고, 상자 구성품의 골드 가치와 기댓값을 실시간 거래소 시세로 계산합니다.',
    url: '/hell-reward',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: {
    canonical: '/hell-reward',
  },
}

export default function HellRewardLayout({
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
            "name": "로아로골 - 낙원 시즌5 지옥 보상 계산기",
            "url": `${SITE_URL}/hell-reward`,
            "description": "로스트아크 낙원 시즌5 지옥 보상을 전투력 구간·층수별로 정리하고 실시간 시세 기반으로 골드 가치를 계산",
            "applicationCategory": "GameApplication",
            "operatingSystem": "Any",
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "KRW"
            },
            "featureList": [
              "낙원 시즌5 지옥 전투력 구간 · 층수별 보상 정리",
              "보상 항목별 실시간 거래소 시세 반영",
              "특수재련 재료 등 비거래 재화의 대체 가치 환산",
              "단계별 상자 3개 중 택1 기댓값 계산",
              "어빌리티스톤 제외 · 페온 제거 옵션"
            ]
          })
        }}
      />
    </>
  )
}
