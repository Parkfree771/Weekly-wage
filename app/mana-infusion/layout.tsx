import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

const TITLE = '로아 마력 주입 시뮬레이터 · 위상 · 옵션'
const DESCRIPTION =
  '로스트아크 2부 마력 주입을 직접 돌려 보세요. 장신구 · 팔찌 · 성물 · 인장 슬롯에 옵션 3개를 뽑아 저장하고, 포화도를 채워 위상 1~7을 올리는 과정을 시뮬레이션합니다.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: '로아 마력 주입, 로아 마력 주입 시뮬, 로아 위상, 로아 마력 주입 주문서, 로아 인장, 로아 성물, 로아 2부, 로아로골',
  openGraph: {
    images: ['/og-image.png'],
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    url: '/mana-infusion',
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
    canonical: '/mana-infusion',
  },
}

export default function ManaInfusionLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: '로아로골 - 마력 주입 시뮬레이터',
            url: `${SITE_URL}/mana-infusion`,
            description: DESCRIPTION,
            applicationCategory: 'GameApplication',
            operatingSystem: 'Any',
            inLanguage: 'ko',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
            featureList: [
              '장신구 8칸(목걸이 · 귀걸이 2 · 반지 2 · 팔찌 · 성물 · 인장) 마력 주입',
              '옵션 3개 뽑기 · 저장 · 변성',
              '포화도 게이지와 위상 1~7',
            ],
          }),
        }}
      />
    </>
  )
}
