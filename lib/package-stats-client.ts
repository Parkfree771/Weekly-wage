// 패키지 반응 집계(따봉·흠) 클라이언트 캐시 — 브라우저 세션 안에서 "지금까지 본 가장 새로운 값" 한 벌.
// (조회수는 2027-01-01 에 없앴다. viewCount 필드는 옛 값이 실려 올 뿐 어디에도 그리지 않는다.)
//
// 왜 필요한가:
// 숫자가 화면에 닿는 경로가 셋이고 신선도가 제각각이다.
//   1) ISR 스냅샷(갤러리·상세 HTML)      — 글·댓글이 바뀔 때만 다시 만들어져 오래 낡을 수 있음
//   2) GET /api/package/stats            — CDN 1800초 공유 캐시라 최대 30분 낡음
//   3) POST /api/package/react           — 캐시 없음, 항상 최신 (내 표가 이미 들어 있다)
// 아무 방어가 없으면 3번으로 올라간 내 표가 잠시 뒤 도착한 1·2번 응답에 덮여 숫자가 되돌아간다.
// (누른 게 안 먹은 것처럼 보이는 그 현상)
//
// 그래서 서버가 같이 내려주는 updated_at(epoch ms)을 버전으로 삼아, 더 낡은 스냅샷은 그냥 버린다.
// 전부 메모리 안에서 끝나므로 네트워크·DB 조회는 1도 늘지 않는다.

export type ClientStats = {
  viewCount: number;
  likeCount: number;
  sosoCount: number;
  /** epoch ms. 서버가 안 주는 낡은 응답이면 0 */
  updatedAt: number;
};

/** 집계를 달고 다니는 글 — 갤러리 카드·상세가 쓰는 최소 모양 */
type StatCarrier = { id: string; viewCount?: number; likeCount?: number; sosoCount?: number };

const store = new Map<string, ClientStats>();

// ─── 내 표가 든 값 보관 (새로고침 대비) ───
// react 응답은 내 표까지 들어간 최신값인데 메모리에만 두면 새로고침에 사라진다. 그 뒤 화면에 닿는 값은
// ISR 스냅샷이나 CDN 캐시(최대 30분 낡음)뿐이라, 방금 누른 표가 숫자에서 빠져 보인다.
// 그래서 react 응답만 브라우저에 남겨 두고 첫 사용 때 다시 심는다 — 더 낡은 응답은 updatedAt 비교에서 버려진다.
// 보관 기간은 CDN 캐시가 확실히 내 표를 따라잡는 시간(TTL + stale-while-revalidate)보다 길게 잡는다.
const OWN_KEY = 'pkg-stats-own';
const OWN_TTL_MS = 2 * 60 * 60 * 1000;
const OWN_MAX = 40;
let ownRestored = false;

function readOwn(): Record<string, ClientStats> {
  try {
    const parsed = JSON.parse(localStorage.getItem(OWN_KEY) || '{}') as Record<string, unknown>;
    const now = Date.now();
    const alive: Record<string, ClientStats> = {};
    for (const [id, raw] of Object.entries(parsed)) {
      const st = norm(raw);
      if (st && now - st.updatedAt < OWN_TTL_MS) alive[id] = st;
    }
    return alive;
  } catch {
    return {};
  }
}

function restoreOwn(): void {
  if (ownRestored || typeof window === 'undefined') return;
  ownRestored = true;
  for (const [id, st] of Object.entries(readOwn())) {
    const prev = store.get(id);
    if (!prev || st.updatedAt > prev.updatedAt) store.set(id, st);
  }
}

/** react 응답(내 표가 든 최신값)을 기억하고 알린다 — 새로고침 뒤에도 남는다 */
export function publishOwnStats(postId: string, raw: unknown): void {
  publishStats(postId, raw);
  const st = norm(raw);
  if (!st) return;
  try {
    const own = readOwn();
    own[postId] = st;
    const entries = Object.entries(own).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, OWN_MAX);
    localStorage.setItem(OWN_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // 저장 실패(사생활 모드 등)는 무시 — 이 탭 안에서는 세션 캐시가 그대로 지킨다
  }
}

const norm = (raw: unknown): ClientStats | null => {
  const st = raw as Partial<ClientStats> | null;
  if (!st || typeof st.viewCount !== 'number' || typeof st.likeCount !== 'number') return null;
  return {
    viewCount: st.viewCount,
    likeCount: st.likeCount,
    sosoCount: typeof st.sosoCount === 'number' ? st.sosoCount : 0,
    updatedAt: typeof st.updatedAt === 'number' ? st.updatedAt : 0,
  };
};

/**
 * 서버에서 받은 값을 기억한다. 이미 더 새 값을 알고 있으면 무시하고 false 를 준다.
 * 같은 updated_at 은 받아들인다 — 같은 스냅샷을 다시 받은 것뿐이라 값이 같다.
 */
export function recordStats(postId: string, raw: unknown): boolean {
  restoreOwn();
  const st = norm(raw);
  if (!st) return false;
  const prev = store.get(postId);
  if (prev && st.updatedAt < prev.updatedAt) return false;
  store.set(postId, st);
  return true;
}

export function getStats(postId: string): ClientStats | undefined {
  restoreOwn();
  return store.get(postId);
}

/**
 * 글 목록에 기억해 둔 값을 입힌다 — 값이 실제로 바뀐 글만 새 객체(불필요한 리렌더 방지).
 * 아는 게 없으면 원본을 그대로 돌려주므로 setState 에 그냥 물려도 안전하다.
 */
export function mergeKnownStats<T extends StatCarrier>(posts: T[]): T[] {
  restoreOwn();
  if (store.size === 0) return posts;
  let changed = false;
  const next = posts.map((p) => {
    const st = store.get(p.id);
    if (!st) return p;
    if ((p.viewCount || 0) === st.viewCount && (p.likeCount || 0) === st.likeCount && (p.sosoCount || 0) === st.sosoCount) return p;
    changed = true;
    return { ...p, viewCount: st.viewCount, likeCount: st.likeCount, sosoCount: st.sosoCount };
  });
  return changed ? next : posts;
}

// ─── 변경 알림 ───
// 카드의 ReactionBar 가 표를 올리면 그 글을 그리는 다른 곳(같은 페이지의 상세, 정렬 기준 숫자)도
// 곧바로 같은 숫자를 보게 한다. 네트워크 없이 메모리 이벤트만 돈다.
type Listener = (postId: string, stats: ClientStats) => void;
const listeners = new Set<Listener>();

export function subscribeStats(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** 기억 + 구독자에게 알림 */
export function publishStats(postId: string, raw: unknown): void {
  if (!recordStats(postId, raw)) return;
  const st = store.get(postId);
  if (!st) return;
  for (const fn of listeners) fn(postId, st);
}

/**
 * 서버(ISR)가 내려준 집계를 세션 캐시에 심는다 — 조회는 0.
 *
 * 이걸 안 하면 캐시가 비어 있는 상태에서 도착한 GET /api/package/stats 응답(최대 30분 낡음)이
 * 서버가 방금 렌더한 값보다 낡아도 그대로 화면에 얹혀 숫자가 뒤로 간다. 심어 두면 updatedAt
 * 비교에 걸려 그 응답이 버려진다.
 */
export function seedStatsFromPosts(
  posts: { id: string; viewCount?: number; likeCount?: number; sosoCount?: number; statsUpdatedAt?: number }[],
): void {
  for (const p of posts) {
    // statsUpdatedAt 이 없으면 집계를 못 읽고 내려온 글(=글 문서에 멈춘 옛 값)이라 심지 않는다
    if (!p.id || typeof p.statsUpdatedAt !== 'number') continue;
    recordStats(p.id, {
      viewCount: p.viewCount ?? 0,
      likeCount: p.likeCount ?? 0,
      sosoCount: p.sosoCount ?? 0,
      updatedAt: p.statsUpdatedAt,
    });
  }
}

// ─── 최신 집계 받아오기 ───
// GET /api/package/stats 한 번 — 쿼리 없이, 글 전체의 집계 한 벌. 갤러리·상세·앱이 전부 같은 URL 이라
// CDN 캐시 하나를 같이 쓴다(함수 실행은 1800초에 1회가 상한). 글 ID 를 쿼리에 넣지 말 것 — URL 이 갈리는 만큼
// 함수 호출이 는다(2026-12 초과의 한 갈래). 캐시버스팅 쿼리나 cache: 'no-store' 도 금지(엣지 캐시가 흘러간다).
// 받은 값은 세션 캐시에 넣고 구독자(ReactionBar·갤러리 카드)에게 알린다.
//
// 같은 탭에서는 STATS_REFRESH_MS 안에 다시 묻지 않는다 — 갤러리 ↔ 상세를 오가도 요청은 한 번이다.
// 그 안에 다시 물어봐야 같은 캐시가 나온다.
export const STATS_REFRESH_MS = 1_800_000; // /api/package/stats 의 s-maxage 와 같은 값
let lastFetchAt = 0;
let inflight: Promise<boolean> | null = null;

export function fetchStats(): Promise<boolean> {
  if (inflight) return inflight;
  if (lastFetchAt && Date.now() - lastFetchAt < STATS_REFRESH_MS) return Promise.resolve(false);
  inflight = (async () => {
    try {
      const res = await fetch('/api/package/stats');
      if (!res.ok) return false;
      const stats = (await res.json()) as Record<string, unknown> | null;
      if (!stats || typeof stats !== 'object') return false;
      lastFetchAt = Date.now();
      // 낡은 스냅샷은 recordStats 가 알아서 버린다(updatedAt 비교)
      for (const [id, st] of Object.entries(stats)) publishStats(id, st);
      return true;
    } catch {
      return false;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// ─── 최근에 본 것 기록 (아바타 착장 조회수용) ───
// 패키지 글 조회수는 없앴지만 아바타 착장 조회수는 남아 있다 — 브라우저가 Firestore 에 직접 +1 하는 것이라
// 함수 호출이 없다. 같은 기기에서 24시간 안에 다시 연 착장은 쓰기를 생략하려고 본 시각을 남겨 둔다.
const SEEN_KEY = 'pkg-viewed';
const SEEN_TTL_MS = 24 * 60 * 60 * 1000;
const SEEN_MAX = 60; // 비대화 방지

function readSeen(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    const alive: Record<string, number> = {};
    for (const [id, at] of Object.entries(parsed)) {
      if (typeof at === 'number' && now - at < SEEN_TTL_MS) alive[id] = at;
    }
    return alive;
  } catch {
    return {};
  }
}

export function wasViewedRecently(key: string): boolean {
  return key in readSeen();
}

export function markViewed(key: string): void {
  try {
    const seen = readSeen();
    seen[key] = Date.now();
    const entries = Object.entries(seen).sort((a, b) => b[1] - a[1]).slice(0, SEEN_MAX);
    localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // 저장 실패는 무시 — 다음에 열 때 +1 이 한 번 더 갈 뿐이다
  }
}
