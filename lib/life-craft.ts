// 영지 생활 제작(2부) 제작법 — 생활 제작 계산기(/life-master)와 아르케의 축복 가치(lib/blessing-value.ts)가 같이 쓴다.
// 생명의 결정 + 제작 비용 -> 결과물 10개. 게임 제작 창에서 확인한 값(docs/season3-patchnote-2026-12-23/img/38).
// goldCost 는 비용 감소가 없을 때의 값이다. 게임 화면은 17% 감소 상태(431 · 1,494 · 498골드)였고
// 520 · 1,800 · 600 에 0.83 을 곱해 내림하면 그 값이 나온다.
import { PRICE_BUNDLE_SIZE } from '@/data/priceItems';

export interface Recipe { id: string; name: string; icon: string; crystal: number; goldCost: number; output: number; }
export const RECIPES: Recipe[] = [
  { id: '66420015', name: '루멘테르 융화 재료', icon: '/growth/fusion.png', crystal: 120, goldCost: 520, output: 10 },
  { id: '66420003', name: '보구 마력핵', icon: '/growth/core_relic.png', crystal: 900, goldCost: 1800, output: 10 },
  { id: '66420001', name: '장신구 마력핵', icon: '/growth/core_acc.png', crystal: 300, goldCost: 600, output: 10 },
];

// 재료 정보 - 시세는 묶음(PRICE_BUNDLE_SIZE) 기준 가격
export const CRYSTAL = { id: '6899001', name: '생명의 결정', icon: '/life-crystal.png' };
export const CRYSTAL_BUNDLE = PRICE_BUNDLE_SIZE[CRYSTAL.id];

export const SALE_FEE_PERCENT = 5;

/** 제작 1회 순익 — 결정을 전부 사서 만들고, 결과물을 거래소에 판다(수수료 5%). feeReduction = 제작 비용 감소 % */
export function craftProfit(recipe: Recipe, prices: Record<string, number>, feeReduction: number): number {
  const sale = recipe.output * (prices[recipe.id] || 0) * (1 - SALE_FEE_PERCENT / 100);
  const crystalCost = recipe.crystal * ((prices[CRYSTAL.id] || 0) / CRYSTAL_BUNDLE);
  const craftGold = Math.floor(recipe.goldCost * (100 - feeReduction) / 100);
  return sale - crystalCost - craftGold;
}
