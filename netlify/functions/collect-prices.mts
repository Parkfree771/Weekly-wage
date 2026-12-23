import type { Config } from '@netlify/functions';

// 시세 수집 예약 실행 — 매시 7분에 수집 크론(/api/cron/collect-prices)을 부른다.
//
// 예전엔 GitHub Actions 예약만 썼는데 실행이 자주 누락됐다(실측: 하루 72회 예약 중 8회 안팎, 몇 시간씩 공백).
// 사이트와 같은 곳(Netlify)에서 돌리는 이 함수가 주 실행이고, GitHub Actions 는 보조로 남긴다.
// 수집 크론은 멱등이라 둘이 겹쳐 돌아도 결과가 같다.
//
// 수집 자체는 4~6초 걸린다(2026-12-23 실측, 35종목). 예약 함수 제한 30초 안에 끝난다.
// 수요일 점검 시간(06~10시 KST)은 수집 크론이 알아서 건너뛴다.

export default async () => {
  const base = process.env.URL || 'https://loalogol.kr';
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[scheduled collect-prices] CRON_SECRET 이 없습니다');
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(`${base}/api/cron/collect-prices`, {
      headers: { Authorization: `Bearer ${secret}` },
      signal: controller.signal,
    });
    const body = (await res.json().catch(() => null)) as { message?: string; backfilled?: unknown[] } | null;
    console.log(`[scheduled collect-prices] HTTP ${res.status} · ${body?.message ?? '응답 없음'} · 지난 날짜 ${body?.backfilled?.length ?? 0}건 채움`);
  } catch (error) {
    console.error('[scheduled collect-prices] 호출 실패:', error);
  } finally {
    clearTimeout(timer);
  }
};

export const config: Config = {
  schedule: '7 * * * *',
};
