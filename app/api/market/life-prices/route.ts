import { NextResponse } from 'next/server';
import { isLostArkMaintenance } from '@/lib/lostark-maintenance';

// 생활 제작(/life-master)의 "시세 갱신" 버튼 전용 — 거래소 현재 최저가 4종.
//
// 수집 파이프라인(cron → latest_prices.json, 당일 거래 평균가)과는 따로 논다: 아무것도 저장하지 않고
// 로아 검색 API 의 CurrentMinPrice 를 그대로 돌려준다. 패키지용 live-prices 와 같은 방식이고,
// 그쪽은 종목이 40개 넘고 캐시가 10분이라 5분 쿨다운인 이 버튼과 안 맞아 따로 뒀다.
//
// 단위: CurrentMinPrice 는 인게임 거래소 표시가와 같은 "묶음 가격"이다
// (생명의 결정 = 100개 묶음, 나머지 = 1개). latest_prices.json 과 같은 규약이라 그대로 덮어쓸 수 있다.

const API_BASE = 'https://developer-lostark.game.onstove.com';

// 검색 카테고리 코드 (GET /markets/options 실측, 2026-12-23)
const CAT = { growth: 50010, life: 90000 } as const;

const ITEMS: { id: string; searchName: string; cat: number }[] = [
  { id: '6899001', searchName: '생명의 결정', cat: CAT.life },
  { id: '66420015', searchName: '루멘테르 융화 재료', cat: CAT.growth },
  { id: '66420003', searchName: '보구 마력핵', cat: CAT.growth },
  { id: '66420001', searchName: '장신구 마력핵', cat: CAT.growth },
];

// 개별 요청 상한 — Netlify 함수 기본 실행 제한(10초) 안에서 확실히 끝낸다
const REQ_TIMEOUT_MS = 4000;
// 클라이언트 쿨다운(LifeCraftCalculator 의 REFRESH_COOLDOWN_MS)과 같은 값이어야 한다 —
// 캐시가 더 길면 쿨다운이 끝나고 눌러도 같은 값이 온다
const CACHE_SECONDS = 300;

async function searchMin(item: (typeof ITEMS)[number], apiKey: string): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQ_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/markets/items`, {
      method: 'POST',
      headers: { accept: 'application/json', authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ItemName: item.searchName, CategoryCode: item.cat, PageNo: 1, SortCondition: 'ASC', Sort: 'CURRENT_MIN_PRICE' }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    // 부분 일치 검색이라 여러 개가 올 수 있다 — Id 로 정확히 하나를 집는다
    const hit = (data?.Items || []).find((x: { Id: number }) => String(x.Id) === item.id);
    const min = hit?.CurrentMinPrice;
    return typeof min === 'number' && min > 0 ? min : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 실패도 200 으로 내려 CDN 에 짧게 싣는다(Netlify 는 5xx 를 캐시하지 않는다) — 장애 중 클릭마다 함수가 돌지 않게
function failResponse(error: string, maxAge = 60) {
  return NextResponse.json(
    { error, prices: {}, fetchedAt: new Date().toISOString() },
    {
      headers: {
        'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${maxAge}`,
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    },
  );
}

export async function GET() {
  // 수요일 점검 중엔 로아 API 가 응답하지 않는다 — 호출하지 않고 5분 캐시로 답한다
  if (isLostArkMaintenance()) return failResponse('로아 서버 점검 중 (수요일 06:00~10:00)', 300);

  const apiKey = process.env.LOSTARK_LIVE_API_KEY || process.env.LOSTARK_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'API 키가 없습니다' }, { status: 500 });

  const results = await Promise.all(ITEMS.map(async (item) => ({ id: item.id, price: await searchMin(item, apiKey) })));
  const prices: Record<string, number> = {};
  for (const r of results) if (r.price !== null) prices[r.id] = r.price;

  if (Object.keys(prices).length === 0) return failResponse('시세 조회 실패');

  return NextResponse.json(
    { fetchedAt: new Date().toISOString(), prices },
    {
      headers: {
        // durable: 전 세계 공유 캐시 — 5분 안에는 몇 명이 누르든 함수 실행 1회
        'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${CACHE_SECONDS}`,
        'Cache-Control': 'public, max-age=0, must-revalidate',
      },
    },
  );
}
