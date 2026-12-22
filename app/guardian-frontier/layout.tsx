import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

const TITLE = '로아 가디언 프론티어 보상 정리'
const DESCRIPTION =
  '로아 가디언 프론티어 보상 정리. 로스트아크 2부 신규 콘텐츠 가디언 프론티어의 최초 클리어 보상, 주간 최고 층 보상, 직업 각인별 랭킹 보상과 동료 전용 진행 방식을 한눈에 봅니다.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: '로아 가디언 프론티어 보상, 로아 가디언 프론티어, 로아 가디언 프론티어 랭킹, 로아 가디언 프론티어 층, 로스트아크 가디언 프론티어, 로아 2부 가디언, 로아 동료 콘텐츠, 로아 2부 신규 콘텐츠, 로아로골',
  openGraph: {
    images: ['/content/guardian-frontier.webp'],
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    url: '/guardian-frontier',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    images: ['/content/guardian-frontier.webp'],
  },
  alternates: {
    canonical: '/guardian-frontier',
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
            name: '로아로골 - 가디언 프론티어 보상 정리',
            url: `${SITE_URL}/guardian-frontier`,
            description: DESCRIPTION,
            inLanguage: 'ko',
            image: `${SITE_URL}/content/guardian-frontier.webp`,
            about: { '@type': 'VideoGame', name: '로스트아크' },
          }),
        }}
      />
    </>
  )
}
