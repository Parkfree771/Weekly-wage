import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

const TITLE = '로아 광휘 · 성휘 보석 합성 · 시세'
const DESCRIPTION =
  '로스트아크 2부 광휘의 보석과 성휘의 보석 합성 단계, 목표 보석까지 필요한 개수를 계산하고 가디언 토벌 · 필드보스 · 할의 모래시계 보석 수급량과 거래소 시세를 정리합니다.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: '로아 성휘, 로아 성휘의 보석, 로아 광휘, 로아 광휘의 보석, 로아 2부 보석, 로아 보석 시세, 로아 보석 수급, 로아 보석 합성, 로아로골',
  openGraph: {
    images: ['/og-image.png'],
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    url: '/gem',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
  },
  alternates: {
    canonical: '/gem',
  },
}

export default function GemLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: '로아로골 - 광휘 · 성휘 보석',
            url: `${SITE_URL}/gem`,
            description: DESCRIPTION,
            applicationCategory: 'GameApplication',
            operatingSystem: 'Any',
            inLanguage: 'ko',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
          }),
        }}
      />
    </>
  )
}
