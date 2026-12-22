import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

const TITLE = '로아 월드보스 보상 정리 · 입장 시간'
const DESCRIPTION =
  '로아 월드보스(월보) 보상 정리. 로스트아크 2부 신규 콘텐츠 월드보스의 1등 팀 추가 보상, 같은 색 팀 공동 보상, 금·일·화 16타임 입장 시간과 팀 DPS 경쟁 방식을 한눈에 봅니다.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: '로아 월드보스 보상, 로아 월드보스, 로아 월보 보상, 로아 월보, 로아 월드보스 시간, 로아 월드보스 입장 시간, 로스트아크 월드보스, 로아 2부 월드보스, 로아 2부 신규 콘텐츠, 로아로골',
  openGraph: {
    images: ['/content/world-boss.webp'],
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    url: '/world-boss',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    images: ['/content/world-boss.webp'],
  },
  alternates: {
    canonical: '/world-boss',
  },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: '로아로골 - 월드보스 보상 정리',
            url: `${SITE_URL}/world-boss`,
            description: DESCRIPTION,
            inLanguage: 'ko',
            image: `${SITE_URL}/content/world-boss.webp`,
            about: { '@type': 'VideoGame', name: '로스트아크' },
          }),
        }}
      />
    </>
  )
}
