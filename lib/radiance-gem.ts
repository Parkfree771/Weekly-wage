// 광휘의 보석 환산 — 1레벨 N개를 합쳤을 때 몇 레벨 몇 개인지, 그리고 그 골드 가치.
// 쓰는 곳: 월드보스 · 가디언 프론티어 보상(둘 다 1레벨 광휘의 보석을 수십 ~ 수백 개씩 준다).
//
// 3개를 합치면 한 레벨 오르므로 N레벨 1개 = 1레벨 3^(N-1)개. 시세를 모으는 건 7 ~ 10레벨뿐이라
// 1레벨 1개 값은 시세가 있는 가장 낮은 레벨(보통 7레벨)을 낱개로 나눈 값으로 쓴다.

const GEM_PRICE_ID: Record<number, string> = { 7: '65043070', 8: '65043080', 9: '65043090', 10: '65043100' };
const GEM_MAX_LEVEL = 10;

export const gemSize = (level: number) => 3 ** (level - 1);

/** 1레벨 N개를 높은 레벨부터 채워 나눈다 — 745개 = 7레벨 1개 + 3레벨 1개 + 2레벨 2개 + 1레벨 1개 */
export function mergeGems(count: number): { level: number; count: number }[] {
  const parts: { level: number; count: number }[] = [];
  let left = count;
  for (let level = GEM_MAX_LEVEL; level >= 1; level--) {
    const n = Math.floor(left / gemSize(level));
    if (n > 0) parts.push({ level, count: n });
    left -= n * gemSize(level);
  }
  return parts;
}

/** 1레벨 1개 값과, 그 값을 낸 기준 레벨 */
export function gemUnit(prices: Record<string, number>): { unit: number; level: number } {
  for (let level = 7; level <= GEM_MAX_LEVEL; level++) {
    const p = prices[GEM_PRICE_ID[level]] || 0;
    if (p > 0) return { unit: p / gemSize(level), level };
  }
  return { unit: 0, level: 7 };
}

/** 보석 묶음의 값 — 7레벨 이상으로 합쳐지는 몫은 그 레벨 시세 그대로, 나머지는 1레벨 환산값 */
export function gemGold(count: number, prices: Record<string, number>): number {
  const { unit } = gemUnit(prices);
  return mergeGems(count).reduce((sum, p) => {
    const market = prices[GEM_PRICE_ID[p.level]] || 0;
    return sum + p.count * (market > 0 ? market : gemSize(p.level) * unit);
  }, 0);
}
