import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

const TITLE = '로아 동료 정리 · 성장 · 타이틀 · 동료 원정대'
const DESCRIPTION =
  '로아 동료 정리. 로스트아크 2부 신규 시스템 동료의 등급과 역할, 얻는 법, 성장의 비약과 타이틀 옵션 변환 비용, 동료 원정대 토벌·탐사·무구·파견을 한눈에 봅니다.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: '로아 동료, 로아 동료 정리, 로아 동료 성장, 로아 동료 타이틀, 로아 동료 원정대, 로아 성장의 비약, 로아 모험가 의뢰, 로스트아크 동료, 로아 2부 동료, 로아로골',
  openGraph: {
    images: ['/content/companion.webp'],
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    url: '/companion',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    images: ['/content/companion.webp'],
  },
  alternates: {
    canonical: '/companion',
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
            name: '로아로골 - 동료 정리',
            url: `${SITE_URL}/companion`,
            description: DESCRIPTION,
            inLanguage: 'ko',
            image: `${SITE_URL}/content/companion.webp`,
            about: { '@type': 'VideoGame', name: '로스트아크' },
          }),
        }}
      />
    </>
  )
}
