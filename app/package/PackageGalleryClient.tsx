'use client';

import React, { useState, useEffect, useCallback, useMemo, useDeferredValue } from 'react';
import { mergeKnownStats, fetchStats, seedStatsFromPosts, subscribeStats } from '@/lib/package-stats-client';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Container } from 'react-bootstrap';
import PackageGalleryCard from '@/components/package/PackageGalleryCard';
import AvatarFeatureCard from '@/components/package/AvatarFeatureCard';
import av from '@/components/package/Avatar.module.css';
import ClosedShopCard from '@/components/package/ClosedShopCard';
// package-service(→ Firestore SDK ~250KB)는 정적 import 하지 않는다 — 목록은 서버(ISR)가
// 통째로 넘겨주므로, 그 서버 조회가 실패했을 때만 지연 로드한다.
import { fetchLatestPrices } from '@/lib/price-history-client';
import { fetchLivePrices, getActiveLivePrices, setLiveOn, liveErrorMessage } from '@/lib/live-prices-client';
import { calculatePostEfficiency, isNewReleasePost, renewPostIcons } from '@/lib/package-shared';
import {
  AZENA_PRICE_WON,
  AZENA_DEFAULT_WON_PER_100_GOLD,
  AZENA_SHORT_TITLE,
  AZENA_EVENT,
  calcAzenaBenefit,
} from '@/lib/azena-blessing';
import { PCROOM_POST_ID, PCROOM_TITLE, PCROOM_WEEKS, PCROOM_WEEKLY_MAX_HOURS, PCROOM_DEFAULT_FEE, getPcroomValues, getPcroomLucky, pcroomDaysPerWeek, simulatePcroom } from '@/lib/pcroom-event';
import { useAzenaEventActive } from '@/components/package/useAzenaEvent';
import { questDefaultExpectedValue, calcAzenaBlessing, calcArkeBlessing, ARKE_POST_ID, AZENA_REVIEW_TEXT, ARKE_PENDING_TEXT } from '@/lib/blessing-value';
import { TICKET_GRADE } from '@/lib/hell-reward-calc';
import { isSaleEnded } from '@/lib/package-sale';
import type { PackagePost } from '@/types/package';
import AdBanner from '@/components/ads/AdBanner';
import AdUnit from '@/components/ads/AdUnit';
import dynamic from 'next/dynamic';

// 아제나의 축복 카드(418줄 + CSS)는 칩·타일을 눌러 팝업을 열 때만 쓴다 — 첫 로드 묶음에서 뺀다
const AzenaBlessingGalleryCard = dynamic(() => import('@/components/package/AzenaBlessingGalleryCard'), { ssr: false });
import useIsMobileViewport from '@/components/ads/useIsMobileViewport';
import { LEFT_RAIL_SLOT_ID, RIGHT_RAIL_SLOT_ID } from '@/components/ads/AdLayout';
import { AD_PREVIEW, ADFIT_UNITS, adSlotHeight } from '@/components/ads/adConfig';
import styles from './package.module.css';

// 집계를 다시 받는 최소 간격 — /api/package/stats 의 CDN s-maxage(300초)와 같은 값.
// 그보다 자주 물어봐야 같은 캐시가 나오므로 의미가 없다.
const STATS_REFRESH_MS = 300_000;

// 페이지당 글 6개 고정 — 데스크톱 2열 3줄이 빈칸 없이 맞는다(가뭄 카드를 켜면 1페이지는 가뭄 카드 + 글 5개).
// 데스크톱 그리드 안 칸 광고는 카드 사이에서 거슬려 뺐다(2026-10-30) — 레일·하단 사각 칸만 남긴다.
// 아제나 카드는 갤러리 칸을 차지하지 않는다 — 드롭다운 옆 칩(아이콘 + 효율)으로 접어 두고, 누르면 팝업으로 카드를 띄운다.
const PAGE_SIZE = 6;

// 모바일 인-콘텐츠 광고를 끼워 넣을 자리 — "이 인덱스의 글 카드 뒤"에 하나씩.
// 글 2개마다 하나: 글 1·2 → 광고 → 글 3·4 → 광고 → 글 5·6
// 공통 하단: 페이지 버튼 → 광고.
// 사이에 항상 글이 2개씩 끼므로 광고가 연달아 붙는 자리도 생기지 않는다.
// 페이지를 넘기면 이전 광고 DOM 이 사라지고 새로 로드되므로 페이지 수만큼 노출이 늘어난다.
const AD_AFTER_CARD_INDEX = [1, 3];

// 패키지 가뭄 카드 — 신규 패키지가 몇 주째 안 나올 때 1페이지 맨 앞에 끼운다. 다시 나오면 false 로 끈다.
// 2026-10-30 껐다(반응이 없었다). 다시 켤 일이 있으면 true 로만 바꾸면 된다.
const SHOW_CLOSED_SHOP_CARD = false;

// 페이지 번호 목록 — 많아지면 [1 … 4 5 6 … 20] 처럼 현재 페이지 주변만 남기고 접는다
function buildPageList(current: number, total: number): (number | 'gap')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const uniq = [...new Set([1, current - 1, current, current + 1, total])]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  uniq.forEach((n, i) => {
    if (i > 0) {
      const prev = uniq[i - 1];
      if (n - prev === 2) out.push(prev + 1);
      else if (n - prev > 2) out.push('gap');
    }
    out.push(n);
  });
  return out;
}

// 공통 환율(100골드당 원) 입력 범위. 기본값은 두지 않는다 —
// 비어 있으면 미적용이고, 각 카드가 등록 시점 환율을 그대로 쓴다.
const RATE_MIN = 1;
const RATE_MAX = 999;

const clampRate = (v: number) => (v <= 0 ? 0 : Math.max(RATE_MIN, Math.min(RATE_MAX, v)));

// 서버(ISR)가 실패했을 때만 쓰는 예비 조회 상한 — 서버 페이지의 MAX_POSTS 와 같은 값
const FALLBACK_MAX_POSTS = 200;

// 집계를 한 번에 물어보는 글 수 상한 — /api/package/stats 의 MAX_IDS 와 같은 값.
// 여기서 잘려 나간 오래된 글도 숫자는 맞다 — ISR 이 이미 최신 집계를 실어 보냈기 때문이다.
const STATS_MAX_IDS = 60;

// ─── 정렬·필터 ───
// 전부 이미 불러온 posts 배열 위에서만 도는 화면 기준 기능이다.
// Firestore 재조회를 절대 일으키지 않는다 — 예전에 정렬을 서버 쿼리로 돌리다
// 드롭다운을 건드릴 때마다 읽기가 한 페이지씩 더 나가서 뺐던 기능이다.
//
// 실시간 최저가(시세 갱신 버튼)의 캐시·쿨다운은 lib/live-prices-client 모듈에 있다.
// 상세 페이지와 공유해, 여기서 켠 상태로 상세에 들어가면 그대로 켜져 보인다.
type GallerySort = 'createdAt' | 'efficiency' | 'newRelease' | 'likeCount';
type SaleFilter = 'all' | 'onSale' | 'ended';

// 정렬과 판매 상태를 드롭다운 하나로 합쳤다. select 는 값이 하나뿐이라
// "판매중 + 효율순" 같은 조합은 안 된다 — 컨트롤 개수를 줄이는 쪽을 택한 결과다.
type GalleryView = GallerySort | 'onSale' | 'ended';

// optgroup 으로 묶으면 "정렬" 같은 그룹 헤더가 한 줄 차지하고 항목이 오른쪽으로
// 들여쓰기돼서 지저분하다 — 그냥 평평한 목록으로 둔다.
// 기본은 업로드순 — Firestore 가 내려주는 순서 그대로다
const VIEW_OPTIONS: [GalleryView, string][] = [
  ['createdAt', '업로드순'],
  ['efficiency', '효율순'],
  ['newRelease', '신작순'],
  ['likeCount', '따봉순'],
  ['onSale', '판매중'],
  ['ended', '판매종료'],
];

const SALE_VIEWS: SaleFilter[] = ['onSale', 'ended'];
const isSaleView = (v: GalleryView): v is Exclude<SaleFilter, 'all'> =>
  (SALE_VIEWS as string[]).includes(v);

type Props = {
  /** 서버(ISR)가 읽어 둔 글 전체. null 이면 서버 조회 실패 — 클라이언트가 직접 읽는다 */
  initialPosts: PackagePost[] | null;
  /** 그 스냅샷을 만든 시각(epoch ms). 집계를 다시 받을지 판단하는 데 쓴다 */
  statsAt: number | null;
};

export default function PackageGalleryClient({ initialPosts, statsAt }: Props) {
  // 목록은 서버가 통째로 넘겨준 것을 그대로 쓴다 — 브라우저는 Firestore 를 읽지 않는다.
  // 갤러리 ↔ 상세 왕복에서도 Next 가 /package 의 ISR 결과(CDN)를 다시 받아 오므로 재조회가 없다.
  const [posts, setPosts] = useState<PackagePost[]>(initialPosts ?? []);
  const [loading, setLoading] = useState(!initialPosts);
  // 페이지 번호 방식 — 나누는 일은 전부 이 배열 위에서 한다(네트워크 0).
  // 그래서 "판매중" 같은 필터가 1234 페이지 전체를 훑어 1페이지부터 다시 채운다.
  const [page, setPage] = useState(1);
  const [latestPrices, setLatestPrices] = useState<Record<string, number>>({});
  // 실시간 최저가 — 갱신 버튼을 누른 뒤에만 채워진다. 평균가(latestPrices) 위에 덮어쓴다.
  const [livePrices, setLivePrices] = useState<Record<string, number> | null>(getActiveLivePrices());
  const [liveLoading, setLiveLoading] = useState(false);
  // 현재가 조회 실패 안내 — 몇 초 보여주고 사라진다 (점검 중이면 점검이라고 알린다)
  const [liveError, setLiveError] = useState<string | null>(null);

  const applyLivePrices = useCallback(async () => {
    if (liveLoading) return;
    // 켜져 있으면 끈다(평균가로 복귀). 캐시는 그대로 남아 다시 켤 때 30분 안이면 조회하지 않는다
    if (livePrices) {
      setLiveOn(false);
      setLivePrices(null);
      return;
    }
    setLiveLoading(true);
    try {
      // 쿨다운 안이면 fetchLivePrices 가 조회 없이 캐시를 곧바로 돌려준다
      const prices = await fetchLivePrices();
      if (prices) {
        setLiveOn(true);
        setLivePrices(prices);
      }
    } catch (err) {
      console.error('현재가 조회 실패:', err);
      setLiveError(liveErrorMessage(err));
      setTimeout(() => setLiveError(null), 5000);
    } finally {
      setLiveLoading(false);
    }
  }, [liveLoading, livePrices]);

  // 카드·정렬이 실제로 쓰는 가격 — 갱신 전에는 평균가 그대로, 갱신 후에는 최저가가 덮는다
  const effectivePrices = useMemo(
    () => (livePrices ? { ...latestPrices, ...livePrices } : latestPrices),
    [latestPrices, livePrices],
  );

  // 갤러리 공통 환율(100골드당 원). 0 이면 미적용 — 각 카드가 등록 시점 환율을 그대로 쓴다.
  // 값이 들어오면 모든 카드가 이 값으로 맞춰지고, 이후 카드별 개별 수정은 그대로 가능하다.
  // 입력은 문자열로 든다 — number state 면 "16." 같은 타이핑 중간 상태가 지워져 소수(16.5) 입력이 안 된다.
  const [commonRateText, setCommonRateText] = useState<string>('');
  const commonWonPer100Gold = clampRate(parseFloat(commonRateText) || 0);
  // 페온 가치 제거 — 카드 안 토글로 바뀌는 뷰어 설정. 효율순 정렬이 카드 숫자와 같은 기준을 쓰도록 여기서도 읽는다
  // 목록은 항상 페온 제거 기준 — 포함으로 바꿔 보는 건 상세 화면에서 한다(2026-12-25, 목록의 토글 제거)
  const noPeon = true;
  // 카드 6장 재계산·재정렬은 키 입력보다 한 박자 늦게 — 입력칸 반응성은 유지하고 무거운 작업만 미룬다
  const deferredCommonRate = useDeferredValue(commonWonPer100Gold);
  // 하단 데스크톱 배너의 뷰포트 판정 (d-md-block 과 같은 768px 기준)
  const isMobileMd = useIsMobileViewport(767.98);

  const handleCommonRateInput = (v: string) => setCommonRateText(v);
  // 입력한 자릿수만큼만 넓힌다 — 고정 폭이면 뒷자리가 잘리거나 빈칸이 남는다
  const rateInputWidth = `calc(${Math.max(4, commonRateText.length)}ch + 0.4rem)`;

  // 패키지 효율 / 아바타 탭 — 같은 posts 를 나눠 보여줄 뿐이라 조회가 늘지 않는다.
  // 주소(?tab=avatar)와 맞춰 둔다 — 상세에서 뒤로 오면 아바타 탭으로 돌아온다.
  // useSearchParams 는 ISR 페이지 전체를 클라이언트 렌더로 떨어뜨려 쓰지 않고, 마운트 뒤 주소를 읽는다.
  const [tab, setTab] = useState<'pkg' | 'avatar'>('pkg');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'avatar') setTab('avatar');
  }, []);
  const changeTab = (next: 'pkg' | 'avatar') => {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === 'avatar') url.searchParams.set('tab', 'avatar');
    else url.searchParams.delete('tab');
    window.history.replaceState(window.history.state, '', url.toString());
  };

  // 화면 기준 정렬·필터 (Firestore 재조회 없음)
  const [view, setView] = useState<GalleryView>('createdAt');
  const sortBy: GallerySort = isSaleView(view) ? 'createdAt' : view;
  const saleFilter: SaleFilter = isSaleView(view) ? view : 'all';

  // 기본값이 없으므로 비어 있을 때 +는 최솟값부터 시작하고, −는 아무 일도 하지 않는다
  const stepCommonRate = (delta: number) => {
    const cur = clampRate(parseFloat(commonRateText) || 0);
    const next = cur <= 0
      ? (delta > 0 ? RATE_MIN : 0)
      : clampRate(Math.round((cur + delta) * 10) / 10);
    setCommonRateText(next > 0 ? String(next) : '');
  };

  useEffect(() => {
    // fetchLatestPrices 는 모듈 메모리 캐시가 있어 갤러리 ↔ 상세 왕복 시 재요청이 없다
    fetchLatestPrices()
      .then((data) => setLatestPrices(data))
      .catch((err) => console.error('가격 데이터 로딩 실패:', err));
  }, []);

  // 서버(ISR)가 목록을 못 읽었을 때만 도는 예비 경로. 정상 경로에서는 firebase SDK 청크조차
  // 내려받지 않는다 — 그래서 지연 import 로 둔다.
  useEffect(() => {
    if (initialPosts) return;
    let cancelled = false;
    (async () => {
      try {
        const { getPackagePosts } = await import('@/lib/package-service');
        const result = await getPackagePosts({ sortBy: 'createdAt', limit: FALLBACK_MAX_POSTS });
        // 서버 경로(app/package/page.tsx)와 같이 옛 아이콘을 새 그림으로 바꿔 넣는다
        if (!cancelled) setPosts(result.posts.map(renewPostIcons));
      } catch (err) {
        console.error('게시물 로딩 실패:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [initialPosts]);

  // 페이지 이동 — 목록을 이미 다 갖고 있으므로 조회 없이 잘라 보여주기만 한다
  const handlePageChange = (n: number) => {
    if (n === page) return;
    setPage(n);
    window.scrollTo({ top: 0 });
  };

  // 상호작용 집계(조회·따봉·흠)는 packageStats 문서에 따로 있고 ISR 스냅샷은 최대 5분 낡을 수 있다.
  // 목록 전체 ID 를 한 URL 로 — 예전엔 "보이는 6개" 라 페이지마다 URL(=캐시 키)이 갈렸고,
  // 필터·정렬이 전체를 훑는 지금 그대로 뒀다면 조합마다 URL 이 갈려 CDN 캐시가 통째로 헛돌았다.
  // 하나로 합치면 모든 방문자·모든 조합이 같은 캐시를 쓴다 — 함수 호출은 300초에 1회가 상한.
  const statsKey = posts
    .slice(0, STATS_MAX_IDS)
    .map((p) => p.id)
    .filter(Boolean)
    .sort()
    .join(',');
  // 다시 받게 만드는 열쇠 — 탭 복귀가 이 값을 올린다.
  const [statsEpoch, setStatsEpoch] = useState(0);
  useEffect(() => {
    if (!statsKey) return;
    let cancelled = false;
    // 서버(ISR)가 내려준 값을 먼저 심는다 — 이보다 낡은 응답이 와도 숫자가 뒤로 가지 않는다.
    seedStatsFromPosts(posts);
    // 서버가 방금 읽어 온 숫자면 조회 자체를 건너뛴다. stats 응답도 CDN 300초라 어차피 같은
    // 신선도이고, 그걸 물어보는 만큼 함수 호출만 는다. 탭 복귀(statsEpoch)는 이 조건과 무관하게 받는다.
    const seeded = statsAt != null && Date.now() - statsAt < STATS_REFRESH_MS;
    if (seeded && statsEpoch === 0) return;
    // 세션 캐시를 거친다 — 방금 올린 내 표보다 낡은 응답도 같은 이유로 버려진다.
    fetchStats(statsKey.split(',')).then((got) => {
      if (got && !cancelled) setPosts((prev) => mergeKnownStats(prev));
    });
    return () => { cancelled = true; };
    // posts·statsAt 은 조회 조건이 아니다 — 넣으면 집계가 갱신될 때마다 자기 자신을 다시 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statsKey, statsEpoch]);

  // 다른 탭에 갔다 돌아오면 집계를 한 번 다시 받는다 — "돌아왔더니 옛날 숫자" 를 없앤다.
  // 주기 폴링은 하지 않는다(함수 호출을 늘리지 않는다). 첫 화면 숫자는 이미 서버(ISR)가 옳게 내려준다.
  useEffect(() => {
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - last < STATS_REFRESH_MS) return;
      last = now;
      setStatsEpoch((e) => e + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // 카드에서 표를 누르거나 상세를 열어 최신값이 올라오면(react·view 응답) 목록 숫자도 바로 따라간다.
  // 메모리 이벤트라 요청 0 — 상세를 보고 목록으로 돌아왔을 때 숫자가 과거로 돌아가는 것도 이걸로 막힌다.
  useEffect(() => subscribeStats(() => setPosts((prev) => mergeKnownStats(prev))), []);

  // 이미 받아둔 posts 위에서만 도는 정렬·필터. 여기서 네트워크를 타는 건 아무것도 없다.
  // 효율 탭은 아바타 글을 뺀다(효율이 없는 글)
  const pkgPosts = useMemo(() => posts.filter((p) => p.packageType !== '아바타'), [posts]);
  // 아바타 탭 — 판매 중을 앞으로, 그 안에서는 업로드순 그대로
  const avatarPosts = useMemo(() => {
    const list = posts.filter((p) => p.packageType === '아바타');
    return [...list].sort((a, b) => Number(isSaleEnded(a)) - Number(isSaleEnded(b)));
  }, [posts]);

  const visiblePosts = useMemo(() => {
    let filtered = pkgPosts;

    if (saleFilter !== 'all') {
      const wantEnded = saleFilter === 'ended';
      filtered = filtered.filter((p) => isSaleEnded(p) === wantEnded);
    }

    // 업로드순은 Firestore 가 이미 그 순서로 내려준 것이라 다시 정렬할 필요가 없다
    if (sortBy === 'createdAt') return filtered;

    // 신작순 — NEW 배지가 붙은 글(신규 출시 + 30일 이내 + 판매중)을 앞으로.
    // 같은 그룹 안에서는 들어온 순서(=업로드순)를 그대로 둔다.
    if (sortBy === 'newRelease') {
      return [...filtered].sort(
        (a, b) => Number(isNewReleasePost(b)) - Number(isNewReleasePost(a)),
      );
    }

    // 따봉순 — 불러온 목록 안에서 따봉 많은 글을 앞으로(같으면 업로드순 유지).
    // 숫자는 /api/package/stats 로 덮어쓴 최신값. 카드에서 방금 누른 표는 다음 조회부터 순서에 반영된다.
    if (sortBy === 'likeCount') {
      return [...filtered].sort((a, b) => (b.likeCount || 0) - (a.likeCount || 0));
    }

    // 효율순 — 시세가 도착하기 전엔 전부 0이 나와 순서가 무의미하므로 원래 순서를 유지한다
    if (Object.keys(effectivePrices).length === 0) return filtered;
    const rateOverride = deferredCommonRate > 0 ? 100 / deferredCommonRate : 0;
    const eff = new Map(filtered.map((p) => [p.id, calculatePostEfficiency(p, effectivePrices, rateOverride, noPeon)]));
    return [...filtered].sort((a, b) => eff.get(b.id)! - eff.get(a.id)!);
  }, [pkgPosts, saleFilter, sortBy, effectivePrices, deferredCommonRate, noPeon]);

  // 필터를 걸었을 때 "몇 개 중 몇 개" — 이제 목록 전체가 기준이다
  const isNarrowed = saleFilter !== 'all';

  // 페이지는 걸러낸 결과 위에서 나눈다 — 필터를 걸면 남은 글이 1페이지부터 다시 채워진다.
  // 가뭄 카드가 1페이지 첫 칸을 차지하는 동안엔 1페이지만 글을 하나 덜 담아 6칸(가뭄+글4+광고)을 맞춘다.
  const firstPageSize = SHOW_CLOSED_SHOP_CARD ? PAGE_SIZE - 1 : PAGE_SIZE;
  const totalPages = Math.max(
    1,
    1 + Math.ceil(Math.max(0, visiblePosts.length - firstPageSize) / PAGE_SIZE),
  );
  // 필터로 목록이 줄면 지금 페이지가 범위를 벗어날 수 있어 항상 클램프해서 쓴다
  const curPage = Math.min(page, totalPages);
  const hasNext = curPage < totalPages;
  const pagedPosts = useMemo(() => {
    const start = curPage === 1 ? 0 : firstPageSize + (curPage - 2) * PAGE_SIZE;
    const end = curPage === 1 ? firstPageSize : start + PAGE_SIZE;
    return visiblePosts.slice(start, end);
  }, [visiblePosts, curPage, firstPageSize]);

  const showClosedShop = SHOW_CLOSED_SHOP_CARD && curPage === 1;

  // 정렬·필터를 바꾸면 1페이지부터 다시 본다
  useEffect(() => { setPage(1); }, [view]);

  // 아제나 칩 효율 — 카드와 같은 계산식, 옵션은 기본값. 공통 환율이 비어 있으면 기본 환율.
  // 한가위 1+1 기간엔 같은 값에 기대값이 두 배라 행사 효율을 앞에 세우고 단품 효율은 작게 곁들인다.
  const azenaEventOn = useAzenaEventActive();
  const azenaBenefit = useMemo(() => {
    // 2부(2026-12-23) 구성 — lib/blessing-value.ts. 보상 단계는 기본(TICKET_GRADE, 전투력 9,600 구간)
    const won = deferredCommonRate > 0 ? deferredCommonRate : AZENA_DEFAULT_WON_PER_100_GOLD;
    const goldPerWon = 100 / won;
    const questEV = questDefaultExpectedValue(TICKET_GRADE, effectivePrices);
    const { total } = calcAzenaBlessing(questEV, effectivePrices, goldPerWon, TICKET_GRADE);
    const cashGold = AZENA_PRICE_WON * goldPerWon;
    return calcAzenaBenefit(total, cashGold, azenaEventOn ? AZENA_EVENT.mult : 1);
  }, [effectivePrices, deferredCommonRate, azenaEventOn]);

  // 아르케 타일 효율 — 같은 기준(기본 환율 · 기본 보상 단계). 추가 의뢰 28회 + 나침반 원정대 보상 강화 4회
  const arkeBenefit = useMemo(() => {
    const won = deferredCommonRate > 0 ? deferredCommonRate : AZENA_DEFAULT_WON_PER_100_GOLD;
    const questEV = questDefaultExpectedValue(TICKET_GRADE, effectivePrices);
    return calcArkeBlessing(questEV, effectivePrices, 100 / won, TICKET_GRADE).benefit ?? 0;
  }, [effectivePrices, deferredCommonRate]);

  // 아제나 팝업 — ESC 로 닫고, 열린 동안 뒤 페이지 스크롤을 잠근다
  // PC방 접속 이벤트 타일 — 주 10시간씩 10주를 기본 요금으로 채울 때의 효율
  const pcroomBenefit = useMemo(() => {
    if (Object.keys(effectivePrices).length === 0) return null;
    const won = deferredCommonRate > 0 ? deferredCommonRate : AZENA_DEFAULT_WON_PER_100_GOLD;
    const goldPerWon = 100 / won;
    return simulatePcroom(getPcroomValues(effectivePrices, goldPerWon), PCROOM_WEEKLY_MAX_HOURS, PCROOM_WEEKS, 0, PCROOM_DEFAULT_FEE, goldPerWon, { ev: getPcroomLucky(effectivePrices, goldPerWon).ev, days: pcroomDaysPerWeek(PCROOM_WEEKLY_MAX_HOURS) }).benefit;
  }, [effectivePrices, deferredCommonRate]);
  const [azenaOpen, setAzenaOpen] = useState(false);
  // 2부 구성으로 바뀐 뒤로는 팝업 카드(옛 구성) 대신 바로 아제나 페이지로 간다
  const openAzenaPage = () => { window.location.assign('/package/azena-blessing'); };

  // 왼쪽 사이드 레일의 빈 프로모 자리(AdLayout 이 도킹 모드에서만 만든다). 있으면 세로 타일을
  // 그 자리에 포털로 띄우고, 없으면(좁은 화면·모바일) 드롭다운 옆 아이콘으로 대신한다.
  // 레일은 뷰포트 폭에 따라 생겼다 사라지므로 DOM 변화를 지켜본다.
  const [railSlot, setRailSlot] = useState<HTMLElement | null>(null);
  // 오른쪽 레일의 같은 자리 — 아르케의 축복 타일
  const [rightRailSlot, setRightRailSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => {
      setRailSlot(document.getElementById(LEFT_RAIL_SLOT_ID));
      setRightRailSlot(document.getElementById(RIGHT_RAIL_SLOT_ID));
    };
    find();
    let raf = 0;
    const mo = new MutationObserver(() => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; find(); });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, []);
  // 2부 구성으로 다시 계산하기 전까지는 효율 숫자 대신 안내 문구 (색 없이)
  // 2부 계산이 자리 잡을 때까지는 효율 숫자 대신 안내 문구 (색 없이) — 숫자는 아제나 페이지 안에서만 '재산정 중' 안내와 같이 보인다
  // 효율은 보여 주고 옆 · 아래에 '검토 중'을 붙인다
  const azenaBenefitText = `${azenaBenefit >= 0 ? '+' : ''}${azenaBenefit.toFixed(1)}%`;
  const azenaBenefitClass = azenaBenefit >= 0 ? styles.azenaChipUp : styles.azenaChipDown;
  const azenaName = azenaEventOn ? AZENA_EVENT.title : AZENA_SHORT_TITLE;
  // 1+1 표시 — 칩·플로팅 버튼의 숫자 앞에 붙는 작은 꼬리표
  const azenaEventMark = azenaEventOn ? <span className={styles.azenaMiniTag}>{AZENA_EVENT.tag}</span> : null;
  useEffect(() => {
    if (!azenaOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAzenaOpen(false); };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [azenaOpen]);

  const renderSkeletons = () =>
    Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className={styles.skeletonCard}>
        <div className={`${styles.skeletonBadge} ${styles.skeletonPulse}`} />
        <div className={`${styles.skeletonLine} ${styles.skeletonPulse}`} />
        <div className={`${styles.skeletonLine} ${styles.skeletonLineShort} ${styles.skeletonPulse}`} />
        <div className={`${styles.skeletonLineTiny} ${styles.skeletonPulse}`} />
      </div>
    ));

  return (
    <Container fluid style={{ maxWidth: '1400px' }}>
      {/* data-basis 하나로 토글 채움색과 모든 카드의 효율 배지 색이 같이 움직인다
          (색 값은 package.module.css 의 --benefit-up / --benefit-down 변수) */}
      <div className={styles.pageWrapper} data-basis={livePrices ? 'live' : 'avg'}>
        {liveError && <div className={styles.liveToast} role="status">{liveError}</div>}
        <div className={styles.pageHeader}>
          {/* h1·소제목이 검색어를 그대로 담는다 — 메타데이터만으로는 온페이지 신호가 비어 있었다 */}
          {/* 제목 옆 "새로 등장" 로티 — /extreme·/refining 과 같은 처리.
              inline-flex 는 이 h1 에만 인라인으로 준다 — .pageTitle 은 등록·수정 페이지와 공용이다.
              부모(.pageHeader)가 text-align:center 라 인라인 박스가 그대로 가운데 온다. */}
          <h1
            className={styles.pageTitle}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            로아 패키지 효율
          </h1>
          <p className={styles.pageSubtitle}>
            실시간 시세로 계산하는 로스트아크 패키지 효율
          </p>
        </div>

        <div className={av.galleryTabs} role="tablist" aria-label="패키지 종류">
          <button type="button" role="tab" aria-selected={tab === 'pkg'}
            className={`${av.galleryTab} ${tab === 'pkg' ? av.galleryTabOn : ''}`} onClick={() => changeTab('pkg')}>
            패키지 효율
          </button>
          <button type="button" role="tab" aria-selected={tab === 'avatar'}
            className={`${av.galleryTab} ${tab === 'avatar' ? av.galleryTabOn : ''}`} onClick={() => changeTab('avatar')}>
            아바타
          </button>
        </div>

        {tab === 'avatar' ? (
          <>
            <div className={av.avatarTabBar}>
              <span className={av.avatarTabCount}>아바타 패키지 {avatarPosts.length}개</span>
              <Link href="/package/register" className={styles.registerLink} prefetch={false}>
                + 등록하기
              </Link>
            </div>
            {avatarPosts.length === 0 ? (
              <div className={styles.emptyState}>
                <p className={styles.emptyText}>아직 등록된 아바타 패키지가 없습니다</p>
              </div>
            ) : (
              avatarPosts.map((post) => <AvatarFeatureCard key={post.id} post={post} />)
            )}
            {/* 아바타 탭은 하단 광고 없음 — 카드 바로 밑 큰 배너 + 옆 레일이 겹쳐 산만함(2026-11-07) */}
          </>
        ) : (
        <>
        <div className={styles.controls}>
          <div className={styles.filterRow}>
            <select
              className={styles.filterSelect}
              value={view}
              onChange={(e) => setView(e.target.value as GalleryView)}
              aria-label="정렬·판매 상태"
            >
              {VIEW_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {!railSlot && isMobileMd === false && (
              <button
                type="button"
                className={`${styles.azenaChip} ${azenaOpen ? styles.azenaChipOpen : ''}`}
                onClick={openAzenaPage}
                aria-expanded={azenaOpen}
                aria-label={`${azenaName} 효율 보기`}
                title={azenaName}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/azena-icon.webp" alt="" width={44} height={44} className={styles.azenaChipIcon} />
                {azenaEventMark}
                <span className={azenaBenefitClass}>{azenaBenefitText}</span>
                <span className={styles.azenaReviewNote}>{AZENA_REVIEW_TEXT}</span>
              </button>
            )}
            {/* 왼쪽 레일 광고 위 — 아제나 · 아르케 타일을 한 칸에 좌우로 나란히 둔다(칸 높이가 타일 하나치라 세로로는 못 쌓는다) */}
            {railSlot && createPortal(
              <div className={styles.azenaTilePair}>
              <button
                type="button"
                className={`${styles.azenaTile} ${azenaOpen ? styles.azenaTileOpen : ''} ${azenaEventOn ? styles.azenaTileHangawi : ''}`}
                /* 포털이라 .pageWrapper 밖 — 효율 색 변수를 스스로 받으려고 basis 를 같이 단다 */
                data-basis={livePrices ? 'live' : 'avg'}
                onClick={openAzenaPage}
                aria-expanded={azenaOpen}
                aria-label={`${azenaName} 효율 보기`}
                title={azenaName}
              >
                {/* 한가위 — 타일 윗변에 추석 카드와 같은 색동 띠(css). 제목 위에 "1+1" 큰 글자와 날짜,
                    효율은 갤러리 카드 배지처럼 굵게 세운다. 배지·꼬리표는 없다 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/azena-icon.webp" alt="" width={110} height={110} className={styles.azenaTileIcon} />
                {azenaEventOn && (
                  <span className={styles.azenaTileEvent}>
                    <span className={styles.azenaEventBig}>{AZENA_EVENT.tag}</span>
                    <span className={styles.azenaEventDate}>{AZENA_EVENT.periodText}</span>
                  </span>
                )}
                <span className={styles.azenaTileName}>{azenaName}</span>
                <span className={`${styles.azenaTileRate} ${azenaBenefitClass} ${azenaEventOn ? styles.azenaTileRateBold : ''}`}>{azenaBenefitText}</span>
                <span className={styles.azenaReviewNote}>{AZENA_REVIEW_TEXT}</span>
              </button>
              {/* 아르케의 축복 — 아제나 타일 옆, 같은 모양. 누르면 아르케 계산 페이지로 간다 */}
              <button
                type="button"
                className={styles.azenaTile}
                onClick={() => { window.location.assign(`/package/${ARKE_POST_ID}`); }}
                aria-label="아르케의 축복 효율 보기"
                title="아르케의 축복"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/content/blessing-arke.webp" alt="" width={110} height={110} className={`${styles.azenaTileIcon} ${styles.azenaTileIconZoom}`} />
                <span className={styles.azenaTileName}>아르케의 축복</span>
                {/* 아제나 타일과 같은 줄 구성 — 효율 + 상태 글 */}
                <span className={`${styles.azenaTileRate} ${arkeBenefit >= 0 ? styles.azenaChipUp : styles.azenaChipDown}`}>{`${arkeBenefit >= 0 ? '+' : ''}${arkeBenefit.toFixed(1)}%`}</span>
                <span className={styles.azenaReviewNote}>{ARKE_PENDING_TEXT}</span>
              </button>
              </div>,
              railSlot,
            )}
            {/* PC방 접속 이벤트 — 오른쪽 레일 광고 위, 아제나 · 아르케 타일과 같은 모양. 누르면 PC방 계산 페이지로 간다 */}
            {rightRailSlot && createPortal(
              <button
                type="button"
                className={`${styles.azenaTile} ${styles.azenaTileTop}`}
                data-basis={livePrices ? 'live' : 'avg'}
                onClick={() => { window.location.assign(`/package/${PCROOM_POST_ID}`); }}
                aria-label={`${PCROOM_TITLE} 효율 보기`}
                title={PCROOM_TITLE}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/pcroom-avatar-box.png?v=2" alt="" width={110} height={110} className={`${styles.azenaTileIcon} ${styles.azenaTileIconPc}`} />
                <span className={styles.azenaTileName}>{PCROOM_TITLE}</span>
                {pcroomBenefit != null && (
                  <span className={`${styles.azenaTileRate} ${pcroomBenefit >= 0 ? styles.azenaChipUp : styles.azenaChipDown}`}>{`${pcroomBenefit >= 0 ? '+' : ''}${pcroomBenefit.toFixed(1)}%`}</span>
                )}
                {/* 셋째 줄 — 아제나 · 아르케의 상태 글과 같은 줄. 효율이 어떤 경우의 값인지 적는다 */}
                <span className={styles.azenaReviewNote}>주 {PCROOM_WEEKLY_MAX_HOURS}시간 기준</span>
              </button>,
              rightRailSlot,
            )}
            {isNarrowed && (
              <span className={styles.filterCount}>
                {pkgPosts.length}개 중 {visiblePosts.length}개
              </span>
            )}
          </div>
          <div className={styles.commonRate}>
            <div className={styles.commonRateGroup}>
              <div className={styles.commonRateRow}>
                <button
                  type="button"
                  className={styles.commonRateStep}
                  onClick={() => stepCommonRate(-1)}
                  aria-label="공통 환율 1원 낮추기"
                >
                  −
                </button>
                <div className={styles.commonRateBox}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/gold.webp" alt="골드" className={styles.commonRateIcon} loading="lazy" decoding="async" />
                  <span className={styles.commonRateFixed}>100</span>
                  <span className={styles.commonRateSep}>:</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/royal.webp" alt="로얄" className={styles.commonRateIconRoyal} loading="lazy" decoding="async" />
                  <input
                    type="number"
                    className={styles.commonRateInput}
                    style={{ width: rateInputWidth }}
                    value={commonRateText}
                    onChange={(e) => handleCommonRateInput(e.target.value)}
                    min={RATE_MIN}
                    max={RATE_MAX}
                    step="any"
                    aria-label="갤러리 공통 환율 (100골드당 원화)"
                  />
                </div>
                <button
                  type="button"
                  className={styles.commonRateStep}
                  onClick={() => stepCommonRate(1)}
                  aria-label="공통 환율 1원 올리기"
                >
                  +
                </button>
              </div>
              {commonWonPer100Gold > 0 && (
                <div className={styles.commonRateStatus}>
                  <span className={styles.commonRateStatusLabel}>공통 환율 적용 중</span>
                  <button
                    type="button"
                    className={styles.commonRateClear}
                    onClick={() => setCommonRateText('')}
                  >
                    해제
                  </button>
                </div>
              )}
            </div>
          </div>
          {/* 시세 기준 토글 + 등록하기 — 컨트롤 바 오른쪽 끝 한 묶음.
              기준 토글은 이 페이지 전역 설정이라 정렬 필터가 아니라 이쪽에 선다. */}
          <div className={styles.rightControls}>
            {/* 계산 기준 두 개 — 최저가(어느 시세를 쓰나) · 페온 제거(페온을 값으로 치나).
                둘 다 이 화면 전체에 걸리는 설정이라 한 묶음으로 세운다. */}
            <div className={styles.basisGroup}>
            {/* 시세 기준 — 기본 "평균가"(오늘 거래 평균, 매시 갱신), 누르면 "현재가"(거래소 최저 매물, 30분 캐시).
                "최저가" 라 부르면 눌렀는데 값이 오를 때(매물이 평균보다 비쌀 때) 이름과 거꾸로 읽혀
                오르내림을 암시하지 않는 이름으로 바꿨다. 글자는 지금 적용 중인 기준을 말하고,
                켜짐은 채움색·오른쪽 점이 알린다. */}
            <button
              type="button"
              className={`${styles.liveBtn} ${livePrices ? styles.liveBtnOn : ''} ${liveLoading ? styles.liveSpinning : ''}`}
              onClick={applyLivePrices}
              disabled={liveLoading}
              aria-label={livePrices ? '현재가(거래소 최저 매물가)로 계산 중 — 누르면 평균가로 돌아갑니다' : '현재가(거래소 최저 매물가)로 계산'}
            >
              {/* 시계방향 원형 화살표 — 위 반원 끝에 오른쪽 위 화살촉, 아래 반원 끝에 왼쪽 아래 화살촉 */}
              <svg
                className={styles.liveIcon}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.5 12a8.5 8.5 0 0 0-14.6-5.9L3 9" />
                <path d="M3 3.5V9h5.5" />
                <path d="M3.5 12a8.5 8.5 0 0 0 14.6 5.9L21 15" />
                <path d="M21 20.5V15h-5.5" />
              </svg>
              <span className={styles.liveLabel}>{livePrices ? '현재가' : '평균가'}</span>
              <i className={styles.liveDot} />
              <span className={styles.basisTip} aria-hidden="true">
                <strong className={styles.basisTipHead}>
                  {livePrices ? '현재가' : '평균가'}
                </strong>
                {livePrices ? '거래소 최저 매물가 · 30분마다 갱신 · 누르면 평균가로 돌아갑니다' : '오늘 거래 평균가 · 매시 갱신 · 누르면 현재가로 계산합니다'}
              </span>
            </button>
            </div>
            {/* prefetch 끔: 화면에 보이는 순간 세그먼트별로 6건이 나갔다(2026-09-18 실측).
                등록은 로그인한 사람만 가끔 누르는 링크라 마우스를 올릴 때 받는 걸로 충분하다. */}
            <Link href="/package/register" className={styles.registerLink} prefetch={false}>
              + 등록하기
            </Link>
          </div>
        </div>

        {loading ? (
          <div className={styles.galleryGrid}>{renderSkeletons()}</div>
        ) : pkgPosts.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyText}>아직 등록된 패키지가 없습니다</p>
            <p className={styles.emptySubtext}>
              첫 번째로 패키지 효율을 공유해보세요!
            </p>
          </div>
        ) : (
          <>
            {pagedPosts.length === 0 ? (
              <div className={styles.emptyState}>
                <p className={styles.emptyText}>
                  {view === 'onSale' ? '지금 판매 중인 패키지가 없습니다' : '조건에 맞는 패키지가 없습니다'}
                </p>
                <p className={styles.emptySubtext}>
                  드롭다운을 &quot;업로드순&quot;으로 바꾸면 지난 패키지도 볼 수 있어요
                </p>
              </div>
            ) : (
              <div className={styles.galleryGrid}>
                {showClosedShop && <ClosedShopCard />}
                {pagedPosts.map((post, index) => {
                  // 마지막 카드 뒤에는 붙이지 않는다.
                  const adSlotIndex = AD_AFTER_CARD_INDEX.indexOf(index);
                  const showAd = adSlotIndex !== -1 && index < pagedPosts.length - 1;
                  return (
                    <React.Fragment key={post.id}>
                      <PackageGalleryCard
                        post={post}
                        latestPrices={effectivePrices}
                        commonWonPer100Gold={deferredCommonRate}
                        /* 실시간 최저가로 덮인 동안에만 평균가를 함께 넘긴다 — 카드가 변동폭을 표시한다 */
                        basePrices={livePrices ? latestPrices : undefined}
                      />
                      {/* 모바일 전용(d-md-none). */}
                      {showAd && (
                        <div className={`d-block d-md-none ${styles.mobileAdSlot} ${styles.betweenCardsAd}`}>
                          <AdBanner index={adSlotIndex} />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {/* 모바일 — 사이드 레일이 없으니 오른쪽 아래(하단 앵커 광고 위)에 떠 있는 버튼 줄로 둔다: 아르케 · PC방 · 아제나.
                레일 타일과 같은 그림 · 같은 효율. 팝업이 열린 동안엔 오버레이 뒤로 숨겨 겹치지 않게 한다 */}
            {isMobileMd === true && !azenaOpen && (
              <div className={styles.azenaFabRow}>
                <button
                  type="button"
                  className={styles.azenaFab}
                  onClick={() => { window.location.assign(`/package/${ARKE_POST_ID}`); }}
                  aria-label="아르케의 축복 효율 보기"
                  title="아르케의 축복"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/content/blessing-arke.webp" alt="" width={56} height={56} className={`${styles.azenaFabIcon} ${styles.azenaFabIconZoom}`} />
                  <span className={styles.azenaFabName}>아르케</span>
                  <span className={`${styles.azenaFabRate} ${arkeBenefit >= 0 ? styles.azenaChipUp : styles.azenaChipDown}`}>{`${arkeBenefit >= 0 ? '+' : ''}${arkeBenefit.toFixed(0)}%`}</span>
                </button>
                <button
                  type="button"
                  className={styles.azenaFab}
                  onClick={() => { window.location.assign(`/package/${PCROOM_POST_ID}`); }}
                  aria-label={`${PCROOM_TITLE} 효율 보기`}
                  title={PCROOM_TITLE}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/pcroom-avatar-box.png?v=2" alt="" width={56} height={56} className={styles.azenaFabIcon} />
                  <span className={styles.azenaFabName}>PC방</span>
                  {pcroomBenefit != null && (
                    <span className={`${styles.azenaFabRate} ${pcroomBenefit >= 0 ? styles.azenaChipUp : styles.azenaChipDown}`}>{`${pcroomBenefit >= 0 ? '+' : ''}${pcroomBenefit.toFixed(0)}%`}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={styles.azenaFab}
                  onClick={openAzenaPage}
                  aria-label={`${azenaName} 효율 보기`}
                  title={azenaName}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/azena-icon.webp" alt="" width={56} height={56} className={styles.azenaFabIcon} />
                  <span className={styles.azenaFabName}>아제나</span>
                  <span className={`${styles.azenaFabRate} ${azenaBenefitClass}`}>{azenaEventMark}{`${azenaBenefit >= 0 ? '+' : ''}${azenaBenefit.toFixed(0)}%`}</span>
                </button>
              </div>
            )}

            {/* 아제나 팝업 — 갤러리 카드를 그대로 화면 위에 띄운다. 바깥·ESC 로 닫고,
                카드 본체를 누르면 카드 자체 로직으로 상세(/package/azena-blessing)로 간다 */}
            {azenaOpen && (
              <div
                className={styles.azenaOverlay}
                onClick={(e) => { if (e.target === e.currentTarget) setAzenaOpen(false); }}
                role="dialog"
                aria-modal="true"
                aria-label={AZENA_SHORT_TITLE}
              >
                <div className={styles.azenaPopup}>
                  <AzenaBlessingGalleryCard
                    latestPrices={effectivePrices}
                    commonWonPer100Gold={deferredCommonRate}
                  />
                </div>
              </div>
            )}

            {totalPages > 1 && (
              <nav className={styles.pagination} aria-label="페이지 이동">
                <button
                  type="button"
                  className={styles.pageBtn}
                  onClick={() => handlePageChange(curPage - 1)}
                  disabled={curPage <= 1}
                >
                  이전
                </button>
                {/* 목록을 다 갖고 있으므로 어느 번호든 바로 열린다 — 예전의 "방문한 끝 + 1" 제한은 없다 */}
                {buildPageList(curPage, totalPages).map((p, i) =>
                  p === 'gap' ? (
                    <span key={`gap-${i}`} className={styles.pageGap}>…</span>
                  ) : (
                    <button
                      type="button"
                      key={p}
                      className={`${styles.pageBtn} ${p === curPage ? styles.pageBtnActive : ''}`}
                      onClick={() => handlePageChange(p)}
                    >
                      {p}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className={styles.pageBtn}
                  onClick={() => handlePageChange(curPage + 1)}
                  disabled={!hasNext}
                >
                  다음
                </button>
              </nav>
            )}

            {/* 페이지 버튼 아래 모바일 광고 — 얇은 320×100 세 번째 단위(카드 사이 자리가 0·1 을 쓴다).
                key={page}: 페이지를 넘길 때마다 새 광고를 받는다 (가운데 띠배너들은 글 목록이
                갈리면서 저절로 리마운트되지만 이 자리는 페이지 버튼처럼 남는 요소라 직접 갈아줘야 한다) */}
            <div key={`ad-bottom-${curPage}`} className={`d-block d-md-none ${styles.mobileAdSlot} ${styles.belowPagerAd}`}>
              {/* 2026-12-29: 목록을 다 본 뒤(페이지 버튼 아래) 자리라 큰 사각. 목록 사이 자리는 계속 얇은 띠 */}
              <AdBanner />
            </div>

            {/* 데스크톱·태블릿(≥768) — 페이지 버튼 아래 300×250 (모바일은 위 AdBanner 가 담당).
                728×90 이 아닌 이유: 2026-09~10 애드핏 보고서에서 이 300×250 은 eCPM 196~909원, 728×90 은 59~92원이었다.
                d-md-block 으로 숨겨도 모바일에서 마운트·요청은 나가므로 뷰포트가 확인될 때만 렌더. key: 페이지마다 새 광고 */}
            {(AD_PREVIEW || !!ADFIT_UNITS.packageGalleryBottomSquare.unit) && isMobileMd === false && (
              <div
                className={`d-none d-md-block ${styles.desktopAdSlot}`}
                style={{ minHeight: adSlotHeight(ADFIT_UNITS.packageGalleryBottomSquare) }}
              >
                <AdUnit
                  key={`ad-bottom-desktop-${curPage}`}
                  adfit={ADFIT_UNITS.packageGalleryBottomSquare}
                  label="갤러리 페이저 아래"
                />
              </div>
            )}
          </>
        )}
        </>
        )}

      </div>
    </Container>
  );
}
