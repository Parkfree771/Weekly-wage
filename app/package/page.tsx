import { getAdminFirestore } from '@/lib/firebase-admin';
import { applyStatsToPosts, prefetchPackageStats } from '@/lib/package-stats';
import { renewPostIcons } from '@/lib/package-shared';
import type { AvatarLook, PackagePost } from '@/types/package';
import PackageGalleryClient from './PackageGalleryClient';

// ISR: 갤러리 글을 서버에서 한 번에 다 읽어 1시간 재사용한다.
// - Firestore 읽기가 "방문자당 N회" 에서 "1시간당 1회" 로 줄고, 카드가 HTML 에 실려 온다.
// - 조회·따봉·흠 숫자는 스냅샷이 5분보다 낡으면 클라이언트가 /api/package/stats(CDN 300초, 전원 공유
//   URL 1개)로 받아 덮는다 — 숫자 신선도는 5분 그대로, 페이지 재생성만 1/12 (2026-10-10, 함수 호출 절감).
// - 등록·수정·삭제·판매종료는 /api/package/revalidate 가 /package 를 즉시 재생성한다.
// - 시세(평균가·최저가), 광고, 반응 버튼은 전부 클라이언트에서 지금까지와 같이 동작한다.
// - **페이지 나누기·정렬·필터는 전부 클라이언트에서 이 배열 위에서 돈다.** 예전엔 6개씩 커서로
//   이어 읽어서 "판매중" 을 걸어도 그 페이지의 6개 안에서만 걸렸다. 브라우저가 Firestore 를
//   직접 읽는 경로(2페이지 이후 + firebase SDK 250KB 청크)도 이걸로 사라진다.
// 상세 페이지(app/package/[postId]/page.tsx)와 같은 방식이다.
// 86400: 글 · 댓글 쓰기는 /api/package/revalidate 가 즉시 재생성하고 조회 · 반응 숫자는 클라이언트가 5분 기준으로 덮는다.
// 시간마다 다시 만들 이유가 없어 하루로 늘렸다(2026-12-31, 함수 호출 절감 — 변형마다 시간당 2~3회 호출이 들었다).
export const revalidate = 86400;

// 한 번에 내려보내는 글 수 상한 — 앱 fetchAllPackagePosts(200) 와 같은 값으로 맞춘다.
// 실측(2026-09-10): 글 20개 = JSON 35KB(gzip 6.3KB). 100개를 넘어가면 첫 응답이 무거워지므로
// 그때는 "최근 N개만 내려보내고 나머지는 더보기" 로 나눠야 한다 — docs/DATA-AND-CACHE.md 참조.
const MAX_POSTS = 200;

/** Firestore Timestamp → ISO 문자열 (서버→클라이언트 prop은 직렬화 가능해야 함) */
function toISO(value: unknown): string | null {
  const v = value as { toDate?: () => Date } | null | undefined;
  if (v && typeof v.toDate === 'function') return v.toDate().toISOString();
  return null;
}

// 아바타 탭 카드에 얹는 인기 착장 수
const AVATAR_TOP_LOOKS = 4;

/**
 * 아바타 글마다 좋아요 상위 착장 몇 개 + 착장 수를 붙인다. 아바타 글 수만큼 (착장 4건 + 집계 1회) 읽기 —
 * 갤러리 재생성 1회당이라 방문자 수와 무관하다. 실패해도 갤러리는 그대로(카드가 착장 없이 나간다).
 */
async function attachAvatarLooks(posts: PackagePost[]): Promise<PackagePost[]> {
  const db = getAdminFirestore();
  return Promise.all(posts.map(async (p) => {
    if (p.packageType !== '아바타') return p;
    try {
      const col = db.collection('packagePosts').doc(p.id).collection('avatarLooks');
      const [top, count] = await Promise.all([
        // 정렬 필드 하나만 — 둘이면 복합 색인을 따로 만들어야 한다
        col.orderBy('likeCount', 'desc').limit(AVATAR_TOP_LOOKS).get(),
        col.count().get(),
      ]);
      const avatarTopLooks = top.docs.map((d) => {
        const data = d.data();
        return { ...data, id: d.id, createdAt: toISO(data.createdAt) } as AvatarLook;
      });
      return { ...p, avatarTopLooks, avatarLookCount: count.data().count };
    } catch (err) {
      console.error('아바타 착장 조회 실패:', p.id, err);
      return p;
    }
  }));
}

type GalleryData = {
  posts: PackagePost[];
  /** 이 스냅샷을 만든 시각(epoch ms). 클라이언트가 "집계를 다시 받을 필요가 있나" 를 이걸로 판단한다 */
  statsAt: number;
};

async function loadGallery(): Promise<GalleryData | null> {
  try {
    const db = getAdminFirestore();
    // 집계 문서는 글과 무관하니 글 조회와 동시에 받는다 (실패는 applyStatsToPosts 가 삼키고 원본 유지).
    // catch 를 미리 달아 두는 건 글 조회가 먼저 실패했을 때 처리 안 된 거부로 남지 않게 하려는 것.
    const statsPromise = prefetchPackageStats();
    statsPromise.catch(() => {});
    const snap = await db
      .collection('packagePosts')
      .orderBy('createdAt', 'desc')
      .limit(MAX_POSTS)
      .get();
    const rawPosts = snap.docs.map((d) => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        createdAt: toISO(data.createdAt),
        updatedAt: toISO(data.updatedAt),
        saleStartAt: toISO(data.saleStartAt),
        saleEndAt: toISO(data.saleEndAt),
      } as PackagePost;
    // 글에 저장된 아이콘 경로 중 그림이 바뀐 것은 새 그림으로 (renewPostIcons 주석 참조)
    }).map(renewPostIcons);
    // 조회·따봉·흠은 packageStats 문서가 진실이다. 글 문서의 카운터는 2026-08-26 에 멈춰 있어 여기서 갈아 끼운다
    // — 이러지 않으면 첫 화면이 옛날 숫자로 떴다가 클라이언트 조회가 오면 확 바뀐다.
    // 집계 문서 1회 읽기로 글 전체를 덮으므로, 목록의 모든 글이 처음부터 최신 숫자를 들고 나간다.
    const posts = await attachAvatarLooks(await applyStatsToPosts(rawPosts, statsPromise));
    return { posts, statsAt: Date.now() };
  } catch (err) {
    // 실패는 던진다 — null 로 넘기면 "글 없는 갤러리" 가 1시간 ISR 에 실리고, 그동안 방문자마다
    // 클라이언트 예비 경로가 Firestore 를 최대 200건씩 읽는다. 던지면 Next 가 마지막으로
    // 성공한 페이지를 그대로 내보내고 다음 요청에서 다시 시도한다 (첫 렌더부터 실패면 error.tsx).
    console.error('갤러리 서버 조회 실패:', err);
    // 빌드 중 프리렌더에서만은 예전처럼 null — Firestore 한 번 삐끗했다고 배포 전체가 실패하면 안 된다.
    // 이 빈 사본은 ISR 창(1시간)이 지나면 배경 재생성으로 교체된다.
    if (process.env.NEXT_PHASE === 'phase-production-build') return null;
    throw err;
  }
}

export default async function PackageGalleryPage() {
  const data = await loadGallery();
  return (
    <>
      <PackageGalleryClient
        initialPosts={data?.posts ?? null}
        statsAt={data?.statsAt ?? null}
      />
      {/* 전체 패키지 제목 목록 — 갤러리는 한 쪽에 6개만 그리고(나머지는 쪽 넘기기), 카드는 링크가 아니라
          눌렀을 때 이동하는 방식이라, 검색 봇은 2쪽 이후 패키지 제목을 알 수 없었다.
          화면에는 보이지 않는 목록이다 — 화면 낭독기와 검색 봇이 읽는다.
          상세 글은 색인 제외(INDEX_USER_PACKAGE_POSTS)라 링크는 걸지 않는다 — 제목 검색은 이 갤러리 주소가 받는다. */}
      {data?.posts?.length ? (
        <nav className="visually-hidden" aria-label="로스트아크 패키지 효율 전체 목록">
          <h2>로아 패키지 효율 전체 목록</h2>
          <ul>
            {data.posts.map((p) => (
              <li key={p.id}>{p.title} 효율</li>
            ))}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
