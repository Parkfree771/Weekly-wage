import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  saveHistoricalPrice,
  generateAndUploadPriceJson,
  readHistorySnapshot,
  getLostArkDate,
  formatDateKey,
} from '@/lib/firestore-admin';
import { COLLECTED_ITEMS } from '@/lib/items-to-track';
import { purgePriceCache, PRICE_CACHE_TAG } from '@/lib/cache-purge';
import { getAdminStorage } from '@/lib/firebase-admin';

/**
 * 가격 데이터 자동 복구(self-heal) 크론 — 멱등
 *
 * 매일 1회 GitHub Actions 가 부른다. 하는 일은 둘이다.
 *   1) 수집이 살아 있는지 점검 — 마지막 수집 시각이 STALE_HOURS 보다 오래됐으면 오류로 보고한다
 *      (매시 도는 Netlify 예약 수집이 조용히 멈춘 경우를 잡는다. 오류면 워크플로가 실패 처리돼 메일이 간다).
 *   2) 최근 N일(HEAL_DAYS) 일별 기록의 빈칸 점검 — 빈칸이 있는 아이템만 LostArk markets API 의
 *      Stats 배열(며칠치 확정 평균)을 조회해 그 날짜만 채운다. 빈칸이 없으면 외부 호출 · 저장 · 캐시 퍼지 모두 0.
 * 수집 크론(collect-prices)도 돌 때마다 같은 식으로 빈 날짜를 채운다 — 이건 그 위의 한 겹 더다.
 *
 * 멱등하므로 매일 돌려도 안전하고, 같은 날 여러 번 돌려도 결과가 같다.
 *
 * 사용법: GET /api/cron/heal-prices  (선택: ?days=5)
 */

// 한 건의 외부 API 호출이 멈춰도 전체가 타임아웃되지 않도록 fetch 타임아웃 래퍼
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// 동시성 제한 배치 실행 (read-only fetch만 병렬 — 캐시 변경은 호출부에서 순차 처리)
async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    const chunk = items.slice(i, i + size);
    out.push(...await Promise.all(chunk.map(fn)));
  }
  return out;
}

// API Date("2026-06-04T00:00:00") → "2026-06-04"
const statsDateKey = (d: string) => d.substring(0, 10);

// 마지막 수집이 이보다 오래됐으면 수집이 멈춘 것으로 본다.
// 수집은 매시 돌지만 수요일 점검(06~10시)에는 건너뛰므로 넉넉히 잡는다.
const STALE_HOURS = 6;

/** 마지막 수집 시각(latest_prices.json 의 _meta.updatedAt)에서 지난 시간. 읽지 못하면 null */
async function hoursSinceLastCollect(): Promise<number | null> {
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
  if (!bucketName) return null;
  const [contents] = await getAdminStorage().bucket(bucketName).file('latest_prices.json').download();
  const updatedAt = JSON.parse(contents.toString())?._meta?.updatedAt;
  const at = updatedAt ? Date.parse(updatedAt) : NaN;
  return Number.isFinite(at) ? (Date.now() - at) / 3600_000 : null;
}

export async function GET(request: Request) {
  // 인증 (다른 크론과 동일)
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

  const { searchParams } = new URL(request.url);
  const HEAL_DAYS = Math.min(14, Math.max(1, Number(searchParams.get('days')) || 5));

  const summary: any = { market: {} };
  const errors: any[] = [];

  // ────────────────────────────────────────────────────────────
  // 0) 수집이 살아 있는지 — 마지막 수집 시각 점검
  // ────────────────────────────────────────────────────────────
  try {
    const hours = await hoursSinceLastCollect();
    summary.lastCollectHoursAgo = hours === null ? null : Math.round(hours * 10) / 10;
    if (hours === null) {
      errors.push({ stage: 'collect-alive', error: '마지막 수집 시각을 읽지 못했습니다' });
    } else if (hours > STALE_HOURS) {
      errors.push({ stage: 'collect-alive', error: `마지막 수집이 ${hours.toFixed(1)}시간 전입니다 (기준 ${STALE_HOURS}시간) — 예약 수집이 멈췄는지 확인하세요` });
    }
  } catch (error: any) {
    errors.push({ stage: 'collect-alive', error: error.message });
    console.error('[heal] 마지막 수집 시각 점검 실패:', error);
  }

  // ────────────────────────────────────────────────────────────
  // 1) 최근 N일 누락을 Stats에서 백필
  // ────────────────────────────────────────────────────────────
  let filledCount = 0;
  try {
    const todayKey = formatDateKey(getLostArkDate());
    // 점검 대상 날짜 = 어제 ~ (어제-N+1)  ※ 오늘은 아직 확정 전이라 제외
    const expectedDates: string[] = [];
    for (let i = 1; i <= HEAL_DAYS; i++) {
      const [y, m, d] = todayKey.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      dt.setUTCDate(dt.getUTCDate() - i);
      expectedDates.push(formatDateKey(dt));
    }

    const history = await readHistorySnapshot();
    const marketItems = COLLECTED_ITEMS;

    // 누락 날짜가 있는 아이템만 추림
    const needFetch = marketItems
      .map(it => {
        const present = new Set((history[it.id] || []).map(e => e.date));
        const missing = expectedDates.filter(d => !present.has(d));
        return { item: it, missing };
      })
      .filter(x => x.missing.length > 0);

    console.log(`[heal] 거래소 누락 점검: ${needFetch.length}/${marketItems.length}개 아이템에 누락(최근 ${HEAL_DAYS}일)`);

    // 누락 아이템만 Stats 병렬 조회 (read-only)
    const fetched = await inBatches(needFetch, 6, async ({ item, missing }) => {
      try {
        const res = await fetchWithTimeout(
          `https://developer-lostark.game.onstove.com/markets/items/${item.id}`,
          { headers: { accept: 'application/json', authorization: `Bearer ${apiKey}` } }
        );
        if (!res.ok) return { item, missing, stats: null as any, error: `HTTP ${res.status}` };
        const data = await res.json();
        if (!Array.isArray(data) || data.length === 0) return { item, missing, stats: null, error: 'no data' };
        // 거래 가능한 버전 — 평균가 기록이 하나라도 있는 것 (오늘 거래가 아직 0건이어도 지난 날짜는 채울 수 있다)
        for (const v of data) {
          if (v.Stats && v.Stats.some((s: { AvgPrice: number }) => s.AvgPrice > 0)) {
            return { item, missing, stats: v.Stats as Array<{ Date: string; AvgPrice: number }>, error: null };
          }
        }
        return { item, missing, stats: null, error: 'no tradeable variant' };
      } catch (e: any) {
        return { item, missing, stats: null as any, error: e.message };
      }
    });

    // 채우기 (순차 — 캐시 변경)
    const stillMissing: any[] = [];
    for (const r of fetched) {
      if (!r.stats) {
        stillMissing.push({ itemId: r.item.id, itemName: r.item.name, dates: r.missing, reason: r.error });
        continue;
      }
      const byDate = new Map(
        (r.stats as Array<{ Date: string; AvgPrice: number }>).map(s => [statsDateKey(s.Date), s.AvgPrice])
      );
      const remain: string[] = [];
      for (const date of r.missing) {
        const price = byDate.get(date);
        if (price && price > 0) {
          await saveHistoricalPrice(r.item.id, price, date, r.item.name);
          filledCount++;
          console.log(`[heal] 거래소 채움: ${r.item.name} ${date} = ${price}G`);
        } else {
          remain.push(date);
        }
      }
      if (remain.length > 0) {
        stillMissing.push({ itemId: r.item.id, itemName: r.item.name, dates: remain, reason: 'Stats에 해당 날짜 없음' });
      }
    }

    summary.market = {
      checkedDays: HEAL_DAYS,
      itemsWithGaps: needFetch.length,
      filled: filledCount,
      stillMissing: stillMissing.length > 0 ? stillMissing : undefined,
    };
  } catch (error: any) {
    errors.push({ stage: 'market-backfill', error: error.message });
    console.error('[heal] 거래소 백필 실패:', error);
  }

  // ────────────────────────────────────────────────────────────
  // 2) 채운 게 있을 때만 업로드 · 캐시 퍼지 (history 먼저 → latest 순서는 내부에서 보장)
  //    빈칸이 없는 날은 아무것도 쓰지 않는다 — 쓰면 시세 캐시와 홈이 이유 없이 비워져 함수 호출만 는다.
  // ────────────────────────────────────────────────────────────
  if (filledCount > 0) {
    let uploaded = false;
    try {
      await generateAndUploadPriceJson();
      uploaded = true;
    } catch (error: any) {
      errors.push({ stage: 'upload', error: error.message });
      console.error('[heal] 업로드 실패:', error);
    }
    if (uploaded) {
      await purgePriceCache([PRICE_CACHE_TAG.latest, PRICE_CACHE_TAG.history]);
      revalidatePath('/'); // 홈 시세 스냅샷도 복구된 값으로
    }
  }

  return NextResponse.json({
    success: errors.length === 0,
    message: errors.length === 0 ? (filledCount > 0 ? `빈칸 ${filledCount}건 채움` : '빈칸 없음') : '점검 중 오류',
    timestamp: new Date().toISOString(),
    summary,
    errors: errors.length > 0 ? errors : undefined,
  });
}
