import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site-config'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // SEO 분석 봇 — 남이 이 사이트를 분석할 때 쓰는 도구라 검색 노출 · 광고와 무관하다. 함수 호출만 쓰므로 막는다(2026-12-31).
      // 검색 봇(Google · Naver · Daum · Bing)과 애드센스 봇은 아래 '*' 규칙으로 계속 열려 있다.
      {
        userAgent: ['AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'BLEXBot', 'serpstatbot'],
        disallow: '/',
      },
      // /_next/ 는 막으면 안 된다 — JS·CSS 가 전부 여기 있어서, 막으면 구글 렌더러가 스타일 없는
      // 깨진 화면을 보고 JS 로 그리는 시세·계산기는 통째로 빈칸이 된다 (2026-09-27 까지 막혀 있었음).
      // /api/price-data/ 도 같은 이유로 연다 — 홈 차트·패키지 효율 등이 렌더링 중에 읽는 공개 시세
      // (CDN durable 캐시라 봇이 읽어도 함수 호출이 늘지 않는다). 긴 경로 규칙이 우선이라 /api/ 차단보다 먼저 먹는다.
      {
        userAgent: '*',
        allow: ['/', '/api/price-data/'],
        disallow: ['/api/', '/admin/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
