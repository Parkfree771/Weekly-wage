import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  saveHistoricalPrice,
  updateMarketTodayPrice,
  updateTodayCandle,
  generateAndUploadPriceJson,
  readHistorySnapshot,
  getLostArkDate,
  formatDateKey,
} from '@/lib/firestore-admin';
import { COLLECTED_ITEMS, CANDLE_ITEM_IDS, getItemsByCategory, type ItemCategory, type TrackedItem } from '@/lib/items-to-track';
import { purgePriceCache, PRICE_CACHE_TAG } from '@/lib/cache-purge';

/**
 * 거래소 시세 수집 크론 — 멱등. 언제 몇 번을 불러도 결과가 같다.
 *
 * 한 번 돌 때마다 종목별로 두 가지를 한다:
 *   1) 오늘 값 → latest_prices.json
 *      당일 거래 평균가(Stats[0]). 오늘 거래가 0건이면 등록 최저가로 대신한다(categoryCode 가 있는 종목만).
 *   1-1) 일봉 → candles.json  (CANDLE_ITEM_IDS 종목만)
 *      검색 API 의 최근 거래가를 찍어 그날의 시가·고가·저가·종가를 갱신한다.
 *      평균가는 당일 누적이라 하루 안의 움직임이 묻힌다 — 그래서 따로 찍는다.
 *   2) 지난 날짜 값 → history_all.json  (누락 방지)
 *      거래소 API 는 최근 며칠치 확정 평균가를 같이 준다. 그중 기록에 없는 날짜를 전부 채운다.
 *      예전엔 "00~01시 회차"만 어제 값을 저장해서 그 회차가 빠지면 하루가 비었다 —
 *      이제는 어느 회차든 빈 날짜를 메우므로, 하루에 한 번만 돌아도 기록이 끊기지 않는다.
 *
 * 호출하는 곳: Netlify 예약 함수(netlify/functions/collect-prices.mts, 매시) + GitHub Actions(보조).
 * 경매장은 2026-12-23 폐지 — 예전의 경매장 조회 · 날짜 버킷 롤오버는 여기서 뺐다.
 *
 * 사용법: GET /api/cron/collect-prices            (전 종목)
 *         GET /api/cron/collect-prices?category=jewel,engraving   (카테고리만)
 */

// 한 건의 외부 API 호출이 멈춰도 전체 수집이 타임아웃되지 않도록 fetch 타임아웃 래퍼
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// 동시성 제한 배치 실행 — fetch(읽기 전용)만 병렬화. 캐시 변경은 호출부에서 순차 처리해 경합 방지.
async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...await Promise.all(items.slice(i, i + size).map(fn)));
  }
  return out;
}

const API_BASE = 'https://developer-lostark.game.onstove.com';

// API Date("2026-06-04T00:00:00") → "2026-06-04"
const statsDateKey = (d: string) => d.substring(0, 10);

// 거래소 검색 API 의 현재 등록 최저가 · 최근 거래가 (묶음 가격 — markets/items/{id} 의 평균가와 같은 단위).
// 부분 일치 검색이라 여러 개가 올 수 있어 Id 로 정확히 하나를 집는다.
async function fetchMarketSearch(item: TrackedItem, apiKey: string): Promise<{ min: number | null; recent: number | null } | null> {
  const response = await fetchWithTimeout(`${API_BASE}/markets/items`, {
    method: 'POST',
    headers: { accept: 'application/json', authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ItemName: item.name, CategoryCode: item.categoryCode, PageNo: 1, SortCondition: 'ASC', Sort: 'CURRENT_MIN_PRICE' }),
  });
  if (!response.ok) return null;
  const data = await response.json();
  const hit = (data?.Items || []).find((x: { Id: number }) => String(x.Id) === item.id);
  const positive = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null);
  return { min: positive(hit?.CurrentMinPrice), recent: positive(hit?.RecentPrice) };
}

type ApiStat = { Date?: string; AvgPrice?: number };
type ApiVariant = { Stats?: ApiStat[] };

type Fetched =
  | { item: TrackedItem; ok: false; error: string }
  | {
    item: TrackedItem; ok: true;
    today: number;                              // 오늘 값 (평균가, 없으면 등록 최저가)
    todaySource: 'avg' | 'min';
    past: { date: string; price: number }[];    // 오늘보다 앞선 날짜의 확정 평균가
    recent: number | null;                      // 최근 거래가 (일봉 종목만)
  };

async function fetchItem(item: TrackedItem, apiKey: string, todayKey: string): Promise<Fetched> {
  try {
    // 일봉 종목은 검색 API 도 같이 부른다 — 실패해도 평균가 수집은 그대로 간다
    const [response, search] = await Promise.all([
      fetchWithTimeout(`${API_BASE}/markets/items/${item.id}`, {
        headers: { accept: 'application/json', authorization: `Bearer ${apiKey}` },
      }),
      CANDLE_ITEM_IDS.has(item.id) ? fetchMarketSearch(item, apiKey).catch(() => null) : null,
    ]);
    const recent = search?.recent ?? null;
    if (!response.ok) return { item, ok: false, error: `API 오류: ${response.status}` };
    const data = (await response.json()) as ApiVariant[];
    if (!Array.isArray(data) || data.length === 0) return { item, ok: false, error: '아이템 정보를 찾을 수 없음' };

    // 거래 가능한 버전 — 평균가 기록이 하나라도 있는 것.
    // 각인서 · 젬은 거래 불가 버전이 앞에 오고 그쪽 기록은 전부 0 이다. 예전엔 "오늘 평균가가 있는 버전"으로 골라서,
    // 자정 직후처럼 오늘 거래가 아직 0건이면 거래 불가 버전이 잡혀 어제 값도 못 채웠다.
    const tradable = data.find((v) => v.Stats?.some((s) => (s.AvgPrice ?? 0) > 0)) ?? data[0];
    // 거래 가능한 버전이 둘인 종목(에스더의 기운 — 2026-12-23 부터 "거래 1회 남음"과 "거래 횟수 0" 두 줄)은
    // 거래가 한쪽으로 몰린 날 다른 쪽 평균가가 0 이라 그 날이 비었다. 날짜마다, 고른 버전이 0 이면 다른 버전의 평균가로 채운다.
    const stats: ApiStat[] = (tradable.Stats ?? []).map((s) => {
      if ((s.AvgPrice ?? 0) > 0 || !s.Date) return s;
      for (const v of data) {
        if (v === tradable) continue;
        const other = v.Stats?.find((o) => o.Date === s.Date && (o.AvgPrice ?? 0) > 0);
        if (other) return other;
      }
      return s;
    });
    const past = stats
      .filter((s) => s.Date && (s.AvgPrice ?? 0) > 0 && statsDateKey(s.Date) < todayKey)
      .map((s) => ({ date: statsDateKey(s.Date!), price: s.AvgPrice! }));

    // 오늘 평균가 — 날짜가 오늘인 기록만 본다 (맨 앞 기록이 아직 어제 날짜여도 어제 값을 오늘로 찍지 않는다)
    const todayAvg = stats.find((s) => s.Date && statsDateKey(s.Date) === todayKey)?.AvgPrice ?? 0;
    if (todayAvg > 0) return { item, ok: true, today: todayAvg, todaySource: 'avg', past, recent };

    // 오늘 거래 0건 — 평균가가 없으니 등록 최저가로 대신 찍는다. 거래가 생기면 평균가로 돌아간다
    const minPrice = item.categoryCode ? (search ?? await fetchMarketSearch(item, apiKey))?.min ?? null : null;
    if (minPrice === null) {
      // 오늘 값은 못 구해도 지난 날짜 기록은 채울 수 있다
      return past.length > 0
        ? { item, ok: true, today: 0, todaySource: 'avg', past, recent }
        : { item, ok: false, error: '오늘 거래 없음 · 등록 매물 없음' };
    }
    return { item, ok: true, today: minPrice, todaySource: 'min', past, recent };
  } catch (error: any) {
    return { item, ok: false, error: error.message };
  }
}

export async function GET(request: Request) {
  // 프로덕션에서만 인증 확인
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction && (!cronSecret || authHeader !== `Bearer ${cronSecret}`)) {
    return NextResponse.json({ message: '인증되지 않은 요청입니다.' }, { status: 401 });
  }

  const apiKey = process.env.LOSTARK_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ message: 'API 키가 설정되지 않았습니다.' }, { status: 500 });
  }

  // 수요일 06:00~09:59 KST: 서버 점검으로 API 응답 없음 — 수집을 건너뛴다
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const kstHour = kst.getUTCHours();
  if (kst.getUTCDay() === 3 && kstHour >= 6 && kstHour < 10) {
    return NextResponse.json({
      success: true,
      skipped: true,
      message: `수요일 점검 시간 (${kstHour}시) - 수집 건너뜀`,
      timestamp: new Date().toISOString(),
    });
  }

  // 대상 종목 — 기본은 수집 대상 전부. category 를 주면 그 카테고리만(쉼표로 여러 개)
  const categoryFilter = new URL(request.url).searchParams.get('category');
  const items = categoryFilter
    ? categoryFilter.split(',').flatMap((c) => getItemsByCategory(c.trim() as ItemCategory)).filter((it) => COLLECTED_ITEMS.includes(it))
    : COLLECTED_ITEMS;

  const todayKey = formatDateKey(getLostArkDate());

  // ── 1단계: 외부 API 동시 조회 (배치 6, 읽기 전용) ──
  const fetched = await inBatches(items, 6, (item) => fetchItem(item, apiKey, todayKey));

  // ── 2단계: 캐시 변경 순차 적용 (경합 없음) ──
  const history = await readHistorySnapshot();
  const collected: { itemId: string; itemName: string; price: number; source: 'avg' | 'min' }[] = [];
  const backfilled: { itemId: string; itemName: string; date: string; price: number }[] = [];
  const errors: { itemId?: string; itemName?: string; message?: string; error: string }[] = [];

  for (const f of fetched) {
    if (!f.ok) {
      errors.push({ itemId: f.item.id, itemName: f.item.name, error: f.error });
      continue;
    }
    try {
      // 지난 날짜 중 기록에 없는 것을 채운다
      const have = new Set((history[f.item.id] || []).map((e) => e.date));
      for (const p of f.past) {
        if (have.has(p.date)) continue;
        await saveHistoricalPrice(f.item.id, p.price, p.date, f.item.name);
        backfilled.push({ itemId: f.item.id, itemName: f.item.name, date: p.date, price: p.price });
      }
      // 일봉 — 실패해도(candles.json 을 못 읽는 등) 아래 평균가 저장은 그대로 간다
      if (f.recent !== null) {
        try {
          await updateTodayCandle(f.item.id, f.recent);
        } catch (error: any) {
          console.error(`[collect-prices] 일봉 갱신 실패: ${f.item.name}`, error?.message || error);
        }
      }
      // 오늘 값
      if (f.today > 0) {
        await updateMarketTodayPrice(f.item.id, f.today, f.item.name);
        collected.push({ itemId: f.item.id, itemName: f.item.name, price: f.today, source: f.todaySource });
      } else {
        errors.push({ itemId: f.item.id, itemName: f.item.name, error: '오늘 값 없음 (지난 날짜만 처리)' });
      }
    } catch (error: any) {
      errors.push({ itemId: f.item.id, itemName: f.item.name, error: error.message });
    }
  }

  // ── 3단계: 저장 (history 먼저 → latest. 순서는 generateAndUploadPriceJson 이 보장) ──
  let uploaded = false;
  try {
    await generateAndUploadPriceJson();
    uploaded = true;
  } catch (error: any) {
    console.error('[collect-prices] 저장 실패:', error);
    errors.push({ message: 'JSON 저장 실패', error: error.message });
  }

  // ── 4단계: CDN 캐시 퍼지 (저장 성공 시) ──
  // latest 는 매번, history 는 이번에 실제로 채운 날짜가 있을 때만
  if (uploaded) {
    await purgePriceCache([
      PRICE_CACHE_TAG.latest,
      ...(backfilled.length > 0 ? [PRICE_CACHE_TAG.history] : []),
    ]);
    // 홈 시세 스냅샷 재생성
    revalidatePath('/');
  }

  console.log(`[collect-prices] 오늘 값 ${collected.length}개 · 지난 날짜 ${backfilled.length}건 채움 · 실패 ${errors.length}건 (대상 ${items.length}개)`);

  return NextResponse.json({
    success: uploaded,
    message: `가격 수집 완료: ${collected.length}개 성공, ${errors.length}개 실패`,
    timestamp: new Date().toISOString(),
    date: todayKey,
    collected,
    backfilled: backfilled.length > 0 ? backfilled : undefined,
    errors: errors.length > 0 ? errors : undefined,
  });
}
