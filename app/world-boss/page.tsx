import WorldBoss from '@/components/world-boss/WorldBoss';
import { loadLatestPrices } from '@/lib/latest-prices-server';

// ISR: 시세를 서버에서 읽어 보상의 골드 가치까지 HTML 에 싣는다(지옥 보상 페이지와 같은 방식).
// 브라우저는 뜬 뒤에 최신 시세를 한 번 더 받아 바꿔 끼우므로, 여기 값은 한 시간 묵어도 된다.
export const revalidate = 3600;

export default async function WorldBossPage() {
  const prices = await loadLatestPrices();
  return <WorldBoss initialPrices={prices ?? undefined} />;
}
