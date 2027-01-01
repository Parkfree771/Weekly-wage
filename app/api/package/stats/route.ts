import { NextRequest, NextResponse } from 'next/server';
import { POST_ID_RE } from '@/lib/package-hit-guard';
import { readAllPackageStats, readPackageStats } from '@/lib/package-stats';

// 패키지 반응 집계(따봉·흠) 조회 — GET /api/package/stats
//
// 비용 설계 (2027-01-01 개정 — 함수 호출 절감):
// - **쿼리 없이 부른다. 응답은 글 전체의 집계 한 벌.** 갤러리·상세·앱이 전부 같은 URL 이라 CDN 캐시가 하나뿐이고,
//   몇 명이 어느 화면에서 오든 함수 실행은 TTL 당 1회가 상한이다(하루 48회).
//   예전엔 갤러리가 ?ids=목록, 상세가 ?ids=글하나 로 물어 URL(=캐시 키)이 글 수만큼 갈렸고, 상세 방문마다 함수가 돌았다.
// - TTL 1800초. 남의 표가 최대 30분 늦게 보일 뿐이고, 내 표는 react 응답이 곧바로 화면에 올린다
//   (새로고침해도 유지 — package-stats-client 가 내 표가 든 값을 브라우저에 남겨 둔다).
// - durable: 엣지 노드별이 아닌 전 세계 공유 캐시.
// - 이 응답은 낡을 수 있다. 그래서 화면은 이 값을 그냥 덮어쓰지 않는다 — ISR 이 내려준 값·내 표보다 낡으면
//   (updatedAt 비교) 세션 캐시가 버린다. 숫자가 뒤로 가는 걸 막는 장치다.
// - ?ids= 는 옛 화면(배포 전에 열어 둔 탭 · 업데이트 전 앱)용으로만 남긴다. 새 코드는 쓰지 않는다.
//   옛 화면이 사라지면(앱 업데이트 배포 후 몇 주) 이 분기를 지운다.
const MAX_IDS = 60;
const STATS_TTL_S = 1800;

const CACHE_HEADERS = {
  'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${STATS_TTL_S}, stale-while-revalidate=${STATS_TTL_S}`,
  // 쿼리를 캐시 키에 넣는다. 이게 없으면 Next 런타임 기본값(Netlify-Vary: query=__nextDataReq|_rsc)이 적용돼
  // ?ids= 요청과 쿼리 없는 요청이 같은 캐시를 나눠 쓴다(2026-09-18 실측). /api/lostark 와 같은 처리.
  'Netlify-Vary': 'query',
  'Cache-Control': 'public, max-age=0, must-revalidate',
};

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('ids');
  try {
    if (raw == null) {
      return NextResponse.json(await readAllPackageStats(), { headers: CACHE_HEADERS });
    }
    const ids = [...new Set(raw.split(',').filter((id) => id && POST_ID_RE.test(id)))].slice(0, MAX_IDS);
    if (ids.length === 0) {
      return NextResponse.json({ error: 'ids required' }, { status: 400 });
    }
    return NextResponse.json(await readPackageStats(ids), { headers: CACHE_HEADERS });
  } catch (err) {
    console.error('집계 조회 실패:', err);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
