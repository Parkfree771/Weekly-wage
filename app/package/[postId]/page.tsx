import { cache } from 'react';
import { Metadata } from 'next';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { applyStatsToPosts, prefetchPackageStats } from '@/lib/package-stats';
import { renewPostIcons } from '@/lib/package-shared';
import { SITE_URL, INDEX_USER_PACKAGE_POSTS } from '@/lib/site-config';
import type { PackagePost, PackageComment, AvatarLook } from '@/types/package';
import PackageDetailPage from './PackageDetailClient';
import AvatarPackageDetail from '@/components/package/AvatarPackageDetail';
import AzenaBlessingValue from '@/components/package/AzenaBlessingValue';
import { AZENA_POST_ID, AZENA_TITLE } from '@/lib/azena-blessing';
import { ARKE_POST_ID } from '@/lib/blessing-value';
import PcRoomEventValue from '@/components/package/PcRoomEventValue';
import { PCROOM_POST_ID } from '@/lib/pcroom-event';

// ISR: 상세 페이지 렌더(+ Firestore 읽기)를 1시간 재사용해 조회 폭주를 CDN이 흡수.
// 수정·삭제·댓글은 /api/package/revalidate 호출로 즉시 반영된다.
// 시세·좋아요 상태는 클라이언트에서 실시간 조회하므로 영향 없음 — 조회수·반응 숫자도 view POST 응답이나
// 재방문 stats 조회가 매번 덮어쓴다. 그래서 300초일 필요가 없었다 (2026-10-10, 함수 호출 절감).
// 86400: 글 · 댓글 쓰기는 /api/package/revalidate 가 즉시 재생성하고 조회 · 반응 숫자는 클라이언트가 5분 기준으로 덮는다.
// 시간마다 다시 만들 이유가 없어 하루로 늘렸다(2026-12-31, 함수 호출 절감 — 변형마다 시간당 2~3회 호출이 들었다).
export const revalidate = 86400;

// **이게 없으면 revalidate 는 무시되고 상세가 매 요청 동적 렌더가 된다** (prerender-manifest 의
// dynamicRoutes 에 등록되지 않아 Cache-Control: private, no-store 로 나감 — 2026-09-17 실측).
// 빌드 땐 Firestore 가 필요 없는 아제나 한 장만 미리 만들고, 나머지 글은 첫 방문 때 렌더 후 1시간 캐시(on-demand ISR).
export async function generateStaticParams() {
  return [{ postId: AZENA_POST_ID }, { postId: ARKE_POST_ID }, { postId: PCROOM_POST_ID }];
}
// 목록에 없는 postId 도 on-demand 로 렌더한다 (기본값이지만 뜻을 남긴다)
export const dynamicParams = true;

type Props = {
  params: Promise<{ postId: string }>;
};

/** Firestore Timestamp → ISO 문자열 (서버→클라이언트 prop은 직렬화 가능해야 함) */
function toISO(value: any): string | null {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  return null;
}

/**
 * generateMetadata와 Page가 같은 요청에서 각각 호출되므로 cache()로 감싸
 * 요청당 Firestore 읽기를 1회로 합친다.
 */
// 없는 글만 null. 읽기 실패는 던진다 — null 로 두면 "없는 글" 페이지가 ISR 에 실려
// 실제로 있는 글이 최대 1시간 사라져 보이고, 댓글은 방문자마다 클라이언트가 직접 읽게 된다.
// 던지면 Next 가 마지막 성공 사본을 유지하고 다음 요청에서 다시 시도한다.
const getPost = cache(async (postId: string): Promise<PackagePost | null> => {
  const db = getAdminFirestore();
  const snap = await db.collection('packagePosts').doc(postId).get();
  if (!snap.exists) return null;
  const data = snap.data()!;
  return {
    ...data,
    id: snap.id,
    createdAt: toISO(data.createdAt),
    updatedAt: toISO(data.updatedAt),
    // 판매 기간도 Timestamp — 클라이언트 컴포넌트로 넘기려면 직렬화 가능한 형태여야 한다
    saleStartAt: toISO(data.saleStartAt),
    saleEndAt: toISO(data.saleEndAt),
  } as PackagePost;
});

/**
 * 댓글 — 글과 같이 ISR 로 1시간 캐시. 방문자마다 클라이언트가 최대 200건을 읽던 것을 서버 1회로 줄인다.
 * 댓글 작성·삭제 직후에는 클라이언트가 /api/package/revalidate 를 불러 바로 갱신한다.
 * 읽기 실패는 던진다(getPost 와 같은 이유 — null 을 캐시하면 방문자마다 클라이언트가 200건씩 읽는다).
 */
async function getComments(postId: string): Promise<PackageComment[] | null> {
  const db = getAdminFirestore();
  const snap = await db
    .collection('packagePosts').doc(postId).collection('comments')
    .orderBy('createdAt', 'desc').limit(200).get();
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      ...data,
      id: d.id,
      createdAt: toISO(data.createdAt),
      updatedAt: toISO(data.updatedAt),
    } as PackageComment;
  });
}

/**
 * 아바타 글의 유저 착장 — 댓글과 같이 ISR 로 1시간 캐시. 등록·삭제 직후 클라이언트가 상세만 재생성한다.
 * 읽기 실패는 null — 이 경우만 브라우저가 직접 읽는다(아바타 글에서만 일어나는 일이라 글 전체를 막지 않는다).
 */
async function getAvatarLooks(postId: string): Promise<AvatarLook[] | null> {
  try {
    const snap = await getAdminFirestore()
      .collection('packagePosts').doc(postId).collection('avatarLooks')
      .orderBy('createdAt', 'desc').limit(300).get();
    return snap.docs.map((d) => {
      const data = d.data();
      return { ...data, id: d.id, createdAt: toISO(data.createdAt) } as AvatarLook;
    });
  } catch (err) {
    console.error('착장 서버 조회 실패:', err);
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { postId } = await params;

  // 아르케의 축복 · PC방 접속 이벤트 — 아제나처럼 코드에 박아 둔 계산 페이지.
  // 2026-12-30 가치 계산이 정리돼 검색에 올린다(그전에는 noindex). 제목은 아제나와 같은 이유로 absolute.
  const fixedPage = (id: string, title: string, description: string, keywords: string): Metadata => {
    const url = `${SITE_URL}/package/${id}`;
    const shortTitle = title.replace(' | 로아로골', '');
    return {
      title: { absolute: title },
      description,
      keywords,
      openGraph: { title: shortTitle, description, url, siteName: '로아로골', locale: 'ko_KR', type: 'website', images: ['/og-image.png'] },
      twitter: { card: 'summary_large_image', title: shortTitle, description, images: ['/og-image.png'] },
      alternates: { canonical: url },
    };
  };
  if (postId === ARKE_POST_ID) {
    return fixedPage(
      ARKE_POST_ID,
      '아르케의 축복 효율 계산기 - 로아 28일 원정대 패키지 이득 | 로아로골',
      '아르케의 축복 효율 — 28일 기대값을 실시간 시세로 계산합니다. 모험가 의뢰 추가와 무료 갱신, 황금 나침반 원정대 보상 강화, 축복이 깃든 상자, 영지 제작 이득까지 골드로 환산. 내 전투력 단계에 맞춰 이득률을 바로 확인하세요.',
      '아르케의 축복, 로아 아르케의 축복, 아르케의 축복 효율, 아르케의 축복 가격, 아르케의 축복 이득, 아르케의 축복 28일, 로스트아크 아르케의 축복, 아르케의 축복 계산기, ' +
        '아르케의 축복 모험가 의뢰, 아르케의 축복 의뢰 갱신, 아르케의 축복 황금 나침반, 아르케의 축복이 깃든 상자, 아르케의 축복 영지 제작, 아제나 아르케 차이, 로아 패키지 효율, 로아로골',
    );
  }
  if (postId === PCROOM_POST_ID) {
    return fixedPage(
      PCROOM_POST_ID,
      '로아 PC방 이벤트 효율 계산기 - 주간 · 누적 보상 · 행운 상자 | 로아로골',
      '로스트아크 PC방 접속 이벤트 효율 — 주간 보상, 누적 100시간 보상, PC방 행운 상자를 실시간 시세로 골드 환산합니다. 한 주에 갈 시간과 PC방 요금을 넣으면 이득률과 1시간당 보상 가치를 바로 확인할 수 있습니다.',
      '로아 PC방 이벤트, 로아 PC방 이벤트 효율, 로아 PC방 보상, 로아 PC방 접속 이벤트, 로스트아크 PC방 이벤트, 로아 PC방 100시간, 로아 PC방 누적 보상, 로아 PC방 주간 보상, ' +
        '로아 PC방 행운 상자, PC방 행운 상자 확률, 로아 PC방 혜택, 로아 PC방 효율, 로아 패키지 효율, 로아로골',
    );
  }

  // 아제나의 축복 — Firestore 글이 아니라 코드에 박아둔 공식 패키지 (조회 없이 바로 응답).
  // 상시 판매라 이 URL 은 계속 유지되므로 검색 유입을 노리고 메타데이터를 따로 짠다.
  // 제목은 template('로아로골 | %s') 을 쓰지 않고 absolute 로 고정 — 찾는 말(아제나의 축복)을
  // 맨 앞에 두어야 검색 결과에서 잘리지 않는다.
  if (postId === AZENA_POST_ID) {
    const title = '아제나의 축복 효율 계산기 - 로아 28일 패키지 이득 | 로아로골';
    const description =
      // 검색 결과에 잘리지 않게 앞쪽에 핵심어(효율·28일 기대값·편린 기댓값)를 모은다
      // 2026-12-30: 2부 구성(12-23)으로 문구 교체 — 1730 구간 · 공명의 기운 · 휴게 물약은 지금 페이지에 없다
      '아제나의 축복 효율 — 2부 구성 기준 28일 기대값을 실시간 시세로 계산합니다. 축복의 편린 기댓값·확률표, 균열 의뢰 추가, 황금 나침반 보상 강화, 축복이 깃든 선택 상자까지 골드로 환산. 내 전투력 단계에 맞춰 이득률을 바로 확인하세요.';
    const url = `${SITE_URL}/package/${AZENA_POST_ID}`;
    const ogImage = `${SITE_URL}/og-azena-blessing.jpg`;
    return {
      title: { absolute: title },
      description,
      keywords:
        '아제나의 축복, 로아 아제나의 축복, 아제나의 축복 효율, 아제나의 축복 가격, 아제나의 축복 이득, 아제나의 축복 28일, 로스트아크 아제나의 축복, 아제나의 축복 계산기, ' +
        '축복의 편린, 축복의 편린 기댓값, 축복의 편린 확률, 편린 드랍률, 아제나의 축복이 깃든 상자, 아제나의 축복이 깃든 선택 상자, ' +
        '아제나의 축복 2부, 아제나의 축복 균열 의뢰, 아제나의 축복 모험가 의뢰, 아제나의 축복 황금 나침반, 아제나의 축복 전용 버프, 아제나 아르케 차이, 로아 패키지 효율, 로스트아크 패키지 효율, 로아로골',
      openGraph: {
        title: '아제나의 축복 효율 계산기 - 로아 28일 패키지 이득',
        description,
        url,
        siteName: '로아로골',
        locale: 'ko_KR',
        type: 'website',
        images: [{ url: ogImage, width: 1200, height: 630, alt: '아제나의 축복 효율 계산기' }],
      },
      twitter: {
        card: 'summary_large_image',
        title: '아제나의 축복 효율 계산기 - 로아 28일 패키지 이득',
        description,
        images: [ogImage],
      },
      alternates: { canonical: url },
    };
  }

  const post = await getPost(postId);

  if (!post) {
    return {
      title: '패키지를 찾을 수 없습니다',
    };
  }

  const isAvatar = post.packageType === '아바타';
  const title = isAvatar ? `${post.title} - 로스트아크 아바타 착용샷` : `${post.title} - 로스트아크 패키지 효율`;
  const description = isAvatar
    ? `${post.title} ${post.royalCrystalPrice?.toLocaleString() || ''}원. 직업별 실제 착용샷과 염색 코드를 확인하세요.`
    : `${post.title} 패키지의 효율을 확인하세요. ${post.royalCrystalPrice?.toLocaleString() || ''}원, ${post.packageType || '일반'} 타입. 실시간 시세 반영 골드 가치 계산.`;
  const url = `${SITE_URL}/package/${postId}`;

  return {
    title,
    description,
    keywords: `${post.title}, 로아 패키지, 로스트아크 패키지 효율, 로아 캐시샵, 로아로골`,
    openGraph: {
      title: `로아로골 | ${post.title}`,
      description,
      url,
      siteName: '로아로골',
      locale: 'ko_KR',
      type: 'article',
    },
    twitter: {
      card: 'summary',
      title: `로아로골 | ${post.title}`,
      description,
    },
    alternates: {
      canonical: url,
    },
    // 이 페이지 본문은 제목·가격·구성품 이름이 전부고, 골드값은 클라이언트에서 채워지므로
    // 봇이 받는 HTML 에는 0G 로 남는다. 같은 템플릿의 얇은 페이지가 무더기로 색인되지 않게 막는다.
    // follow 는 남겨 글 안의 내부 링크(가이드·계산기)는 그대로 전달한다.
    robots: INDEX_USER_PACKAGE_POSTS ? undefined : { index: false, follow: true },
  };
}

export default async function Page({ params }: Props) {
  const { postId } = await params;

  if (postId === ARKE_POST_ID) return <AzenaBlessingValue blessing="arke" />;
  if (postId === PCROOM_POST_ID) return <PcRoomEventValue />;

  if (postId === AZENA_POST_ID) {
    const url = `${SITE_URL}/package/${AZENA_POST_ID}`;
    return (
      <>
        <AzenaBlessingValue />
        {/* 구조화 데이터 — 사이트의 다른 계산기(WebApplication)와 같은 형식 */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebApplication',
              name: '아제나의 축복 효율 계산기',
              url,
              description:
                '로스트아크 아제나의 축복(28일) 패키지의 구성품을 거래소 실시간 시세로 환산해 28일 기대값과 결제 금액 대비 기대 효율을 계산합니다.',
              applicationCategory: 'GameApplication',
              operatingSystem: 'Any',
              inLanguage: 'ko-KR',
              isPartOf: { '@type': 'WebSite', name: '로아로골', url: SITE_URL },
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
              featureList: [
                '아제나의 축복 28일 구성품 실시간 시세 환산',
                '결제 금액(7,700원) 대비 기대 효율 계산',
                '아이템 레벨 1730 이상/이하별 융화·재련 재료 구성 반영',
                '공명의 기운·휴게 물약·PC방 이용 횟수에 따른 축복의 편린 기대 개수 계산',
                '일일 선택 상자 내용물 직접 선택 및 확률·상자 내용물 상세 표시',
              ],
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: '로아로골', item: SITE_URL },
                { '@type': 'ListItem', position: 2, name: '패키지 효율', item: `${SITE_URL}/package` },
                { '@type': 'ListItem', position: 3, name: AZENA_TITLE, item: url },
              ],
            }),
          }}
        />
      </>
    );
  }

  // 조회·따봉·흠만 최신 집계로 갈아 끼운다(packageStats 문서 1회 읽기). getPost 캐시 밖에서 하므로
  // generateMetadata 쪽은 그대로다. 이게 없으면 재방문자는 이관 시점에 멈춘 숫자를 계속 본다.
  // 글·댓글·집계는 서로 기다릴 필요가 없어 셋을 동시에 건다 — 캐시 미스 렌더의 왕복이 3번 → 1번.
  // (없는 글이면 댓글 읽기 1회가 헛돌 뿐이다.) catch 는 글이 없거나 먼저 실패했을 때 처리 안 된 거부 방지용.
  const commentsPromise = getComments(postId);
  commentsPromise.catch(() => {});
  const statsPromise = prefetchPackageStats();
  statsPromise.catch(() => {});
  const post = await getPost(postId);
  // 아바타 글 — 구성품·댓글 대신 착장 갤러리. (위에서 같이 건 댓글 읽기는 빈 컬렉션 1회로 끝난다 —
  // 일반 글의 병렬 읽기를 지키려고 분기를 글 조회 뒤에 둔다)
  if (post?.packageType === '아바타') {
    const [looks, applied] = await Promise.all([
      getAvatarLooks(postId),
      applyStatsToPosts([post], statsPromise),
    ]);
    return <AvatarPackageDetail initialPost={applied[0]} initialLooks={looks} />;
  }
  const [comments, statsApplied] = post
    ? await Promise.all([commentsPromise, applyStatsToPosts([post], statsPromise)])
    : [null, null];
  // 글에 저장된 아이콘 경로 중 그림이 바뀐 것은 새 그림으로 (renewPostIcons 주석 참조)
  const postWithStats = statsApplied ? renewPostIcons(statsApplied[0]) : null;

  return <PackageDetailPage initialPost={postWithStats} initialComments={comments} />;
}
