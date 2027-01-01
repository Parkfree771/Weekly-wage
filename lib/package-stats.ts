// 패키지 게시판 상호작용 집계(조회수·따봉·흠) — Firestore `packageStats` 의 샤드 문서 3개(all, s1, s2).
//
// 조회수는 2027-01-01 에 없앴다(함수 호출 절감) — view 값은 그날까지의 숫자로 멈춰 있고 어디에도 보이지 않는다.
//
// 구조: 문서마다 { [postId]: { view, like, soso, updatedAt } }. 실제 값 = 세 문서의 합(updatedAt 은 최댓값).
// `all` 은 2026-12 이전의 누적값을 그대로 들고 있고, 이후 증감은 세 문서 중 하나에 무작위로 더해진다.
// 어디서 읽든(갤러리 전체든 글 하나든) 읽기 3회라, 글 수·방문자 수가 늘어도 읽기가 늘지 않는다.
//
// 왜 Neon 에서 돌아왔나 (2026-09-25):
// Neon 무료 플랜은 "깨어 있는 시간"으로 과금한다. 5분 안에 요청이 한 번만 와도 계속 깨어 있어서,
// 방문자가 꾸준한 게시판은 최적화와 무관하게 월 한도(100 CU-시간)를 넘겼다(9/25 소진).
// Firestore 는 읽기·쓰기 횟수 과금이라 이 사이트 규모에서는 무료 한도 안에서 끝난다.
//
// 무결성: 이 문서는 서버(Admin SDK)만 쓴다. 브라우저·앱은 /api/package/* 응답만 받는다.
// 콘솔 보안 규칙에서 packageStats 쓰기를 허용하지 말 것(Admin SDK 는 규칙과 무관하게 쓴다).
//
// 비용 원칙:
// - 읽기: 문서 1회. /api/package/stats 는 CDN durable 300초, ISR 은 재생성 때만 — 방문자 수와 무관.
// - 쓰기: 행동 1번 = increment 쓰기 1회 + 최신값 읽기 3회. 최신값을 돌려줘야 화면이 서버 값으로 되맞춰진다.
// - 왜 샤드인가 (2026-12-19): 예전엔 문서 1개에 트랜잭션이었다. 한 문서의 지속 쓰기 한계(초당 1회 정도)와
//   트랜잭션 잠금 경합 때문에 새 패키지에 조회가 몰리면 지연·실패가 난다. 트랜잭션 없는 increment 를
//   세 문서에 나눠 쓰면 경합이 없고 한계도 3배가 된다.
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore } from './firebase-admin';

// updatedAt = 이 글의 숫자가 마지막으로 바뀐 시각(epoch ms). 클라이언트가 스냅샷의 신선도를 비교하는 데 쓴다 —
// /api/package/stats 는 CDN 에 300초 캐시되므로, 방금 내 표가 반영된 값보다 낡은 응답이 나중에 도착할 수 있다.
// 그때 이 값이 작으면 클라이언트가 버린다(내 표가 잠깐 사라졌다 돌아오는 현상 방지).
// 그래서 이 값은 글마다 절대 줄어들면 안 된다 — 쓸 때 max(지금, 이전 + 1) 로 기록한다.
export type PackageStats = { viewCount: number; likeCount: number; sosoCount: number; updatedAt: number };

type Entry = { view?: number; like?: number; soso?: number; updatedAt?: number };

const SHARD_IDS = ['all', 's1', 's2'];
const shardDocs = () => {
  const col = getAdminFirestore().collection('packageStats');
  return SHARD_IDS.map((id) => col.doc(id));
};

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const toStats = (e: Entry): PackageStats => ({
  viewCount: Math.max(0, num(e.view)),
  likeCount: Math.max(0, num(e.like)),
  sosoCount: Math.max(0, num(e.soso)),
  updatedAt: num(e.updatedAt),
});

const isEntry = (v: unknown): v is Entry => !!v && typeof v === 'object';

/**
 * 샤드를 전부 읽어 글별로 합친 원본을 돌려준다 — ISR 페이지가 글 조회와 동시에 걸어 왕복 한 번을 줄인다.
 * 결과는 applyStatsToPosts 의 두 번째 인자로 넘긴다. 읽기 3회(getAll 한 번).
 * 합은 음수일 수 없게 toStats 에서 자른다 — 샤드 하나만 보면 음수가 정상이다(따봉은 s1, 취소는 s2 등).
 */
export async function prefetchPackageStats(): Promise<Record<string, unknown>> {
  const snaps = await getAdminFirestore().getAll(...shardDocs());
  const out: Record<string, Entry> = {};
  for (const snap of snaps) {
    for (const [id, raw] of Object.entries(snap.data() || {})) {
      if (!isEntry(raw)) continue;
      const acc = (out[id] ??= { view: 0, like: 0, soso: 0, updatedAt: 0 });
      acc.view = num(acc.view) + num(raw.view);
      acc.like = num(acc.like) + num(raw.like);
      acc.soso = num(acc.soso) + num(raw.soso);
      acc.updatedAt = Math.max(num(acc.updatedAt), num(raw.updatedAt));
    }
  }
  return out;
}

/** 여러 글의 집계를 한 번에(읽기 3회). 기록이 없는 글은 결과에서 빠진다(= 0 취급) */
export async function readPackageStats(
  ids: string[],
  prefetched?: Promise<Record<string, unknown>>,
): Promise<Record<string, PackageStats>> {
  if (ids.length === 0) return {};
  const data = await (prefetched ?? prefetchPackageStats());
  const out: Record<string, PackageStats> = {};
  for (const id of ids) {
    const e = data[id];
    if (isEntry(e)) out[id] = toStats(e);
  }
  return out;
}

/** 글 전체의 집계 한 벌(읽기 3회) — /api/package/stats 가 쿼리 없이 불렸을 때 쓴다 */
export async function readAllPackageStats(): Promise<Record<string, PackageStats>> {
  const data = await prefetchPackageStats();
  const out: Record<string, PackageStats> = {};
  for (const [id, e] of Object.entries(data)) {
    if (isEntry(e)) out[id] = toStats(e);
  }
  return out;
}

/**
 * 증감 적용 + 최신값 반환. 전부 0 이면 읽기만 한다.
 * 기록이 없는 글이면 새로 만든다 — 새 글도 첫 상호작용에서 자연히 생긴다.
 * 돌려주는 숫자는 0 아래로 내려가지 않는다(toStats).
 */
export async function bumpPackageStats(
  postId: string,
  delta: { view?: number; like?: number; soso?: number },
): Promise<PackageStats> {
  const v = delta.view ?? 0;
  const l = delta.like ?? 0;
  const s = delta.soso ?? 0;
  if (v === 0 && l === 0 && s === 0) {
    const got = await readPackageStats([postId]);
    return got[postId] ?? { viewCount: 0, likeCount: 0, sosoCount: 0, updatedAt: 0 };
  }
  const docs = shardDocs();
  const ref = docs[Math.floor(Math.random() * docs.length)];
  // merge 는 맵을 깊게 합친다 — 객체 키로 쓰므로 글 ID 가 필드 경로 문법으로 해석되지 않는다
  await ref.set(
    {
      [postId]: {
        view: FieldValue.increment(v),
        like: FieldValue.increment(l),
        soso: FieldValue.increment(s),
        updatedAt: Date.now(),
      },
    },
    { merge: true },
  );
  const got = await readPackageStats([postId]);
  return got[postId] ?? { viewCount: 0, likeCount: 0, sosoCount: 0, updatedAt: Date.now() };
}

/**
 * ISR 서버 페이지용 — 글 목록에 최신 집계를 입힌다.
 *
 * 글 문서의 viewCount·likeCount·sosoCount 는 2026-08-26 시점 값에서 멈춰 있다(그 뒤로는 집계가 따로 산다).
 * 그대로 내려보내면 첫 화면이 몇 달 전 숫자로 떴다가 클라이언트 조회가 도착할 때 확 바뀐다
 * (숫자가 사라졌다 나오는 현상). 여기서 갈아 끼우면 HTML 이 처음부터 옳은 값을 들고 나간다.
 *
 * 비용: 문서 읽기 3회 — ISR 재생성 때(구간당 5분에 1번)만 돈다. 방문자당 조회는 0.
 * 실패하면 원본을 그대로 돌려준다 — 화면은 예전과 같이 동작한다.
 */
export async function applyStatsToPosts<
  T extends { id: string; viewCount?: number; likeCount?: number; sosoCount?: number },
>(posts: T[], prefetched?: Promise<Record<string, unknown>>): Promise<T[]> {
  if (posts.length === 0) return posts;
  try {
    const stats = await readPackageStats(posts.map((p) => p.id), prefetched);
    return posts.map((p) => {
      const st = stats[p.id];
      // updatedAt 도 같이 보낸다 — 클라이언트가 이 값을 기준으로 낡은 CDN 응답을 걸러낸다
      return st
        ? { ...p, viewCount: st.viewCount, likeCount: st.likeCount, sosoCount: st.sosoCount, statsUpdatedAt: st.updatedAt }
        : p;
    });
  } catch (err) {
    console.error('집계 병합 실패 — 글 문서 값 유지:', err);
    return posts;
  }
}
