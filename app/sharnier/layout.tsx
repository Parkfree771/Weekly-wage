import { Metadata } from 'next'
import { SITE_URL } from '@/lib/site-config'

const TITLE = '로아 샤르니에 보상 정리 · 정복전'
const DESCRIPTION =
  '로아 샤르니에 보상 정리. 로스트아크 세 번째 그림자 레이드 샤르니에(1월 20일)의 관문별 클리어 골드·더보기 보상, 노말·하드·마스터·나이트메어 입장 레벨, 5티어 장신구·성서 파밍과 샤르니에 정복전을 한눈에 봅니다.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: '로아 샤르니에 보상, 로아 샤르니에, 로아 샤르니에 클리어 골드, 로아 샤르니에 더보기, 로아 샤르니에 정복전, 로아 샤르니에 입장 레벨, 로스트아크 샤르니에, 로아 그림자 레이드, 로아 축성, 로아 성서, 로아로골',
  openGraph: {
    images: ['/content/sharnier.webp'],
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    url: '/sharnier',
    siteName: '로아로골',
    locale: 'ko_KR',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: `로아로골 | ${TITLE}`,
    description: DESCRIPTION,
    images: ['/content/sharnier.webp'],
  },
  alternates: {
    canonical: '/sharnier',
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
            name: '로아로골 - 샤르니에 보상 정리',
            url: `${SITE_URL}/sharnier`,
            description: DESCRIPTION,
            inLanguage: 'ko',
            image: `${SITE_URL}/content/sharnier.webp`,
            about: { '@type': 'VideoGame', name: '로스트아크' },
          }),
        }}
      />
    </>
  )
}
