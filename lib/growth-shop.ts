// 성장 이관 상점 "일반 교환" — 운명의 성장 주화로 바꿀 수 있는 품목 (2026-12-23 인게임 화면 값).
// 홈의 교환 효율 카드(components/GrowthShopEfficiency.tsx)와 레이드 클골 정리의 주화 가치가 같이 쓴다.
// id = 거래소 아이템 id (없으면 시세 없음). 고대의 백금화는 실링으로 바뀌는 아이템이라 골드 값을 매기지 않는다.
export const GROWTH_SHOP: { name: string; icon: string; id: string | null; amount: number; cost: number }[] = [
  { name: '생명의 파괴석', icon: '/growth/life_destruction.png', id: '66420011', amount: 3, cost: 10 },
  { name: '생명의 수호석', icon: '/growth/life_guardian.png', id: '66420012', amount: 30, cost: 10 },
  { name: '루멘테르 융화 재료', icon: '/growth/fusion.png', id: '66420015', amount: 1, cost: 20 },
  { name: '실링 (고대의 백금화)', icon: '/shilling.webp', id: null, amount: 1, cost: 20 },
  { name: '장신구 마력핵', icon: '/growth/core_acc.png', id: '66420001', amount: 1, cost: 125 },
  { name: '보구 마력핵', icon: '/growth/core_relic.png', id: '66420003', amount: 1, cost: 375 },
];

/** 주화 1개의 골드 가치 — 상점에서 가장 비싸게 바꾸는 품목(교환 효율 1위) 기준. 시세가 하나도 없으면 0 */
export function growthCoinValue(prices: Record<string, number>): number {
  return GROWTH_SHOP.reduce((best, it) => {
    const price = it.id ? prices[it.id] ?? 0 : 0;
    return Math.max(best, (price * it.amount) / it.cost);
  }, 0);
}
