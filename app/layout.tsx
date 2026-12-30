import { ThemeProvider } from '@/components/ThemeProvider';
import { AuthProvider } from '@/contexts/AuthContext';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ConsentModal from '@/components/auth/ConsentModal';
import AdLayout from '@/components/ads/AdLayout';

import ConsoleFilter from '@/components/ConsoleFilter';
import { SITE_URL } from '@/lib/site-config';
import { MOBILE_VIEWPORT_SCALE } from '@/components/ads/adConfig';
import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR, JetBrains_Mono, Outfit } from "next/font/google";
import Script from "next/script";
import 'bootstrap/dist/css/bootstrap.min.css';
import "./globals.css";

// weight 를 안 넘긴다(가변 폰트 파일 하나로 100~900) — 굵기 5개를 정적으로 받으면 한글 글자 묶음(124개)마다
// @font-face 가 굵기 수만큼 붙어 렌더 차단 폰트 CSS 가 압축 후에도 120KB 였다(2026-11-06 실측). 가변이면 1/5.
const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  display: "swap",
  preload: true,
  adjustFontFallback: true,
  fallback: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
  variable: "--font-kr",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
  preload: true,
  variable: "--font-mono",
});

/**
 * 화면에서 크게 세우는 숫자 전용 (--font-num) — Outfit, SIL OFL 1.1 (상업용 무료).
 *
 * 본문(JetBrains Mono)은 코드용이라 굵게 키우면 획이 뭉개진다. 게다가 이 프로젝트가 받는
 * 굵기는 700 까지인데 숫자 자리들이 800~900 을 쓰고 있어, 브라우저가 없는 굵기를 억지로
 * 늘려 그리는 가짜 굵기 상태였다. Outfit 은 100~900 이 전부 진짜라 그 문제가 사라진다.
 *
 * weight 를 안 넘기는 이유: Outfit 은 가변 폰트라 이렇게 하면 파일 하나로 100~900 을 전부
 * 덮는다. 굵기를 배열로 지정하면 굵기마다 정적 파일을 따로 받아 오히려 무거워진다.
 *
 * preload:true — 사이트 공통 .font-numeric(globals.css)이 이 서체를 쓰므로 시세·차트·계산기
 * 어디를 열어도 첫 화면에 숫자가 나온다. 미리 받지 않으면 매 페이지마다 숫자가 본문 폰트로
 * 잠깐 그려졌다 바뀐다(FOUT).
 */
const outfit = Outfit({
  subsets: ["latin"],
  display: "swap",
  preload: true,
  variable: "--font-num",
});

// 축소 렌더(0.8)는 유지한다. 대신 모바일 광고만 역배율로 되돌려 규격대로 노출시킨다
// (데스크톱이 body zoom 0.85 + AD_ZOOM_COMPENSATE 로 하는 것과 같은 방식).
// 배율을 바꾸면 모바일 레이아웃 전체가 리플로우되므로, 광고 쪽만 보정하는 편이 영향이 작다.
// 값은 adConfig 와 공유 — 광고 역보정 배율이 여기서 어긋나면 규격이 틀어진다.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: MOBILE_VIEWPORT_SCALE,
  maximumScale: 2,
  userScalable: true,
};

// app/layout.tsx

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    template: '로아로골 | %s',
    default: '로아로골 | 로아 패키지 효율 · 2부 성장 시뮬 · 시세 차트',
  },
  alternates: {
    canonical: '/',
  },
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: '/apple-icon.png',
  },
  description: '로아 패키지 효율을 2부 실시간 시세로 계산합니다. 캐시샵 패키지와 아제나·아르케의 축복, PC방 이벤트 효율부터 성장 시뮬(연마·슬롯 재련·마력 주입), 월드보스·가디언 프론티어 보상, 숙제 체크, 시세 차트까지 무료로 제공합니다.',

  keywords: '로아로골, 로아 패키지 효율, 로아 2부 성장 시뮬, 로아 시세, 로아 거래소 시세, 로아 시세 차트',

  authors: [{ name: "로아로골" }],
  creator: "로아로골",
  publisher: "로아로골",

  openGraph: {
    title: '로아로골 | 로아 패키지 효율 · 2부 성장 시뮬 · 시세 차트',
    description: '로아 패키지 효율을 2부 실시간 시세로 계산합니다. 캐시샵 패키지와 아제나·아르케의 축복, PC방 이벤트 효율부터 성장 시뮬(연마·슬롯 재련·마력 주입), 월드보스·가디언 프론티어 보상, 숙제 체크, 시세 차트까지 무료로 제공합니다.',
    url: SITE_URL,
    siteName: "로아로골",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: '로아로골 | 로아 패키지 효율 · 2부 성장 시뮬 · 시세 차트'
      }
    ],
    locale: "ko_KR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: '로아로골 | 로아 패키지 효율 · 2부 성장 시뮬 · 시세 차트',
    description: '로아 패키지 효율을 2부 실시간 시세로 계산합니다. 캐시샵 패키지와 아제나·아르케의 축복, PC방 이벤트 효율부터 성장 시뮬(연마·슬롯 재련·마력 주입), 월드보스·가디언 프론티어 보상, 숙제 체크, 시세 차트까지 무료로 제공합니다.',
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google: "tmTEi92jQrmP3wwpDaxW36nEO4kq6UAWtXLa7FdqOkw",
    other: {
      // 마이그레이션 기간: 양쪽 도메인 인증 동시 유지 (구도메인은 3개월 후 만료)
      "naver-site-verification": [
        "6873351e8c76eb0a0ac7c6d9647b5e8431bec76e", // lostarkweeklygold.kr (구)
        "4bfe8356036700e178bec690ed40c09db26fca4d", // loalogol.kr (신)
      ],
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: head의 보기 배율 스크립트가 하이드레이션 전에 html style(zoom)을 설정함
    // data-scroll-behavior: globals 의 scroll-behavior:smooth 가 의도한 것임을 Next 에 알려 개발 경고를 없앰
    <html lang="ko" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* 사이트 보기 배율·다크모드 — 저장된 값을 첫 페인트 전에 적용해 번쩍임 방지
            (컨트롤: components/ZoomControl.tsx · components/ThemeProvider.tsx).
            다크모드도 여기서 먼저 걸지 않으면 하이드레이션 뒤에야 바뀌어 매 페이지 흰 화면이 한 번 번쩍인다
            suppressHydrationWarning: 아래 광고 로더가 head에 스크립트를 동적 주입하면서
            hydration 시 이 노드의 자리가 밀려 mismatch 경고가 뜸 — 기능엔 영향 없는 dev 전용 경고라 억제 */}
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `try{var z=parseInt(localStorage.getItem('site-zoom')||'',10);if(z>=60&&z<=150&&z!==100)document.documentElement.style.zoom=z/100;var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t);}catch(e){}`,
          }}
        />
        {/* 가격 데이터 preload — URL이 안정적이라(캐시키 제거됨) 정적 preload 태그로 처리.
            클라이언트 fetch URL과 정확히 일치해야 브라우저 preload가 재사용됨(price-history-client.ts).
            history·archive(합산 100KB+)는 메인 시세 차트에서만 쓰므로 app/page.tsx에서 preload —
            전역 preload 금지(전 페이지 대역폭 낭비). 여기는 전 페이지가 쓰는 latest(2KB)만. */}
        <link rel="preload" href="/api/price-data/latest" as="fetch" crossOrigin="anonymous" />
        {/* 광고·애널리틱스 하위 도메인은 로더 스크립트가 실행된 뒤에야 발견된다 —
            DNS만 미리 풀어두면 그 시점의 조회 왕복이 사라진다.
            preconnect가 아닌 dns-prefetch인 이유: 연결까지 미리 맺으면 모바일에서
            본문 리소스와 대역폭을 다투게 되므로 DNS 단계까지만 앞당긴다. */}
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        <link rel="dns-prefetch" href="https://display.ad.daum.net" />
        {/* 카카오 애드핏 로더 — 서버 HTML(head)에 있어야 심사자가 JS 실행 없이도 광고 설치를 확인한다.
            (AdFitUnit 이 마운트마다 스크립트를 다시 붙이는 건 클라이언트 라우팅으로 새로 생긴
             광고 자리를 채우기 위한 것이고, 첫 로드분은 여기서 처리한다) */}
        <script async src="https://t1.kakaocdn.net/kas/static/ba.min.js" />
        {/* Google AdSense 로더 — 2026-12-29 부터 광고 단위도 다시 애드센스로 나간다(components/ads/adConfig.ts AD_PROVIDER).
            서버 HTML(head)에 포함되어야 애드센스 크롤러가 사이트 확인 가능.
            async라 렌더링 비차단. (lazyOnload는 HTML에 안 들어가 검증 실패) */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6944494802169618"
          crossOrigin="anonymous"
        />
        {/* 미러(프록시) 사이트 차단 가드 — 허용되지 않은 호스트에서 열리면 정식 도메인으로 강제 이동.
            미러가 HTML 내 도메인 문자열을 자기 것으로 치환하는 수법을 쓰므로 도메인은 base64로 숨김
            (bG9hbG9nb2wua3I= → loalogol.kr). head 최상단 동기 실행이라 미러에서 콘텐츠 노출 전에 이탈. */}
        {/* suppressHydrationWarning: 위 배율 스크립트와 동일 사유 — 광고 async 로더가 head에
            노드를 동적 주입해 형제 위치가 밀리며 mismatch 경고가 뜸. 내용은 서버·클라 동일한 정적
            문자열이라 실제 불일치 아님(위치 밀림) → 억제가 올바른 처리 */}
        <script
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html:
            `(function(){try{var d=atob("bG9hbG9nb2wua3I=");var h=location.hostname;if(h===d||h==="www."+d||h==="localhost"||h==="127.0.0.1"||/\\.netlify\\.app$/.test(h))return;location.replace("https://"+d+location.pathname+location.search);}catch(e){}})();`,
          }}
        />
      </head>
      <body className={`${notoSansKr.className} ${notoSansKr.variable} ${jetbrainsMono.variable} ${outfit.variable}`}>
        <ThemeProvider>
          <ConsoleFilter />
          <AuthProvider>
            <Navbar />
            <AdLayout>
              {children}
            </AdLayout>
            <Footer />
            <ConsentModal />
          </AuthProvider>
        </ThemeProvider>

        {/* Google Analytics - lazyOnload로 메인 콘텐츠 우선 */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-QBV4JHCBJF"
          strategy="lazyOnload"
        />
        <Script id="google-analytics" strategy="lazyOnload">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            // 정식 도메인에서만 수집 — 미러(프록시)·로컬 트래픽이 애널리틱스를 오염시키지 않게
            (function(){var d=atob("bG9hbG9nb2wua3I=");var h=location.hostname;
              if(h===d||h==="www."+d){gtag('js', new Date());gtag('config', 'G-QBV4JHCBJF');}})();
          `}
        </Script>

        {/* SEO를 위한 JSON-LD 구조화된 데이터 */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "로아로골",
            "alternateName": ["로아 패키지 효율", "로아 성장 시뮬", "로아 시세"],
            "url": SITE_URL,
            "description": "로아로골 - 로스트아크 2부 기준 패키지 효율 계산과 성장 시뮬, 콘텐츠 보상 정리 사이트. 캐시샵 패키지와 아제나·아르케의 축복 골드 가치, 슬롯 재련·연마·마력 주입 시뮬, 월드보스·가디언 프론티어 보상, 거래소 시세 차트를 한눈에 확인하세요."
            // 2026-12-30: SearchAction(/raid-gold?search=) 제거 — 구글이 사이트링크 검색창을 없앴고(2024),
            // 사이트 전체 데이터에서 하위 페이지로 레이드 클골만 지목하는 신호가 됐다
          }) }}
        />
      </body>
    </html>
  );
}