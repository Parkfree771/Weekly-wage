// 최신 시세(latest_prices.json) 서버 스냅샷 (서버 전용).
//
// 시세로 값을 매기는 페이지(지옥 보상 등)를 ISR 로 미리 그릴 때 쓴다. 브라우저가 시세를 받아야만
// 내용이 뜨면 첫 화면이 비고, JS 를 돌리지 않는 검색 봇(네이버 등)에는 본문이 통째로 안 보인다.
// 브라우저 쪽 fetchLatestPrices(lib/price-history-client)와 같은 모양으로 돌려준다 —
// 숫자만 남기고, 이전 종목의 값을 잇는 규칙(HISTORY_PREDECESSOR)도 같이 적용한다.

import { getAdminStorage } from './firebase-admin';
import { HISTORY_PREDECESSOR } from './items-to-track';

export async function loadLatestPrices(): Promise<Record<string, number> | null> {
  try {
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
    if (!bucketName) return null;
    const [buf] = await getAdminStorage().bucket(bucketName).file('latest_prices.json').download();
    const raw = JSON.parse(buf.toString()) as Record<string, unknown>;

    const latest: Record<string, number> = {};
    for (const [id, value] of Object.entries(raw)) {
      if (typeof value === 'number' && Number.isFinite(value)) latest[id] = value;
    }
    for (const [itemId, prevId] of Object.entries(HISTORY_PREDECESSOR)) {
      if (latest[itemId] === undefined && latest[prevId] !== undefined) latest[itemId] = latest[prevId];
    }
    return Object.keys(latest).length > 0 ? latest : null;
  } catch {
    return null;
  }
}
