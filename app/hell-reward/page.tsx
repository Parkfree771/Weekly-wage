import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import HellRewardCalculator from '@/components/hell-reward/HellRewardCalculator';
import { loadLatestPrices } from '@/lib/latest-prices-server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { renewPostIcons } from '@/lib/package-shared';
import { isSaleEnded } from '@/lib/package-sale';
import type { PackagePost } from '@/types/package';

// ISR: 시세를 서버에서 읽어 보상 목록과 골드 가치를 HTML 에 싣는다.
// 예전에는 계산기를 브라우저에서만 그려(ssr: false) 검색 봇이 받는 본문이 제목 두 줄뿐이었다.
// 브라우저는 뜬 뒤에 최신 시세를 한 번 더 받아 바꿔 끼우므로, 여기 값은 한 시간 묵어도 된다.
// 86400: 브라우저가 뜬 뒤 최신 시세로 바꿔 끼우므로 HTML 의 값은 하루 묵어도 된다(2026-12-31, 함수 호출 절감).
export const revalidate = 86400;

/** Firestore Timestamp → ISO 문자열 (서버→클라이언트 prop 은 직렬화 가능해야 한다) */
function toISO(value: unknown): string | null {
  const v = value as { toDate?: () => Date } | null | undefined;
  if (v && typeof v.toDate === 'function') return v.toDate().toISOString();
  return null;
}

// 보상 목록 끝 칸에 싣는 낙원 패키지 — 제목에 '낙원'이 든 판매 중인 글 가운데 가장 최근 것.
// 시즌이 바뀌어 새 낙원 패키지가 올라오면 저절로 그 글로 넘어가고, 판매 중인 게 없으면 칸을 비운다.
// 읽기는 이 페이지 재생성(1시간) 1회당 최근 글 50건. 실패해도 계산기는 그대로 나간다.
async function loadParadisePackage(): Promise<PackagePost | null> {
  try {
    const snap = await getAdminFirestore()
      .collection('packagePosts')
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();
    for (const d of snap.docs) {
      const data = d.data();
      if (typeof data.title !== 'string' || !data.title.includes('낙원')) continue;
      if (data.packageType === '아바타' || isSaleEnded(data)) continue;
      return renewPostIcons({
        ...data,
        id: d.id,
        createdAt: toISO(data.createdAt),
        updatedAt: toISO(data.updatedAt),
        saleStartAt: toISO(data.saleStartAt),
        saleEndAt: toISO(data.saleEndAt),
      } as PackagePost);
    }
    return null;
  } catch (err) {
    console.error('낙원 패키지 조회 실패:', err);
    return null;
  }
}

export default async function HellRewardPage() {
  const [prices, paradisePackage] = await Promise.all([loadLatestPrices(), loadParadisePackage()]);

  return (
    <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      {/* react-bootstrap 의 Container fluid · Row · Col(12) 과 같은 클래스 — 서버 컴포넌트라 클래스로 직접 쓴다 */}
      <div className="container-fluid mt-3 mt-md-4" style={{ maxWidth: '900px', margin: '0 auto', padding: '0 1rem' }}>
        <div className="row justify-content-center">
          <div className="col-xl-12 col-lg-12 col-md-12">
            <div className="text-center mb-3" style={{ marginTop: 0 }}>
              <h1
                style={{
                  fontSize: 'clamp(1.3rem, 3vw, 1.6rem)',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  marginTop: 0,
                  marginBottom: '0.5rem'
                }}
              >
                낙원 시즌<span style={{ color: '#dc2626' }}>5</span> 지옥 보상
              </h1>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                층수별 보상을 실시간 시세 기반으로 골드 가치를 계산합니다
              </p>
            </div>

            <HellRewardCalculator initialPrices={prices ?? undefined} paradisePackage={paradisePackage} />

            {/* 계산기 ↔ 가이드 경계 광고 — 결과를 다 본 뒤 읽을거리로 넘어가는 자리 */}
            <div className="d-block d-lg-none my-3">
              <AdBanner />
            </div>
            <DesktopBannerAd />
          </div>
        </div>
      </div>
    </div>
  );
}
