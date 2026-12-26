// 조율석 교환 환산가 — 조율석 4종은 거래소에 없어 시세를 추적할 수 없다(사고팔 수 없음).
// 대신 재료를 주고 바꿀 수 있어, 그 교환 비용을 가격처럼 쓴다.
//
//   생명의 파괴석 1,000개 → 고대 무기 조율석 / 고대 보구 조율석 1개 (주 5회)
//   생명의 수호석 1,000개 → 고대 방어구 조율석 / 고대 장신구 조율석 1개 (주 15회)
//
// 주의: 시세가 아니라 "주간 횟수 안에서 바꿀 때 드는 비용"이다. 교환은 한 방향이고 횟수가 막혀 있어
// 조율석의 실제 가치와 같다고 볼 수는 없다 — 쓰는 곳에서는 '교환 환산가'라고 밝힌다.
// 쓰는 곳: 홈 시세 차트 — 파괴석 · 수호석 이름 옆의 조율석 그림 버튼. 패키지 효율 · 모험가 의뢰 가치에는 아직 연결하지 않았다.

export type TuneExchange = {
  sourceId: string;      // 재료의 거래소 아이템 id (lib/items-to-track.ts)
  sourceName: string;
  cost: number;          // 조율석 1개에 드는 재료 수
  weeklyLimit: number;   // 주간 교환 횟수
  stones: string[];      // 바꿀 수 있는 조율석
  short: string;         // 짧은 이름
  images: string[];      // 조율석 그림 (stones 와 같은 순서)
};

export const TUNE_EXCHANGES: TuneExchange[] = [
  { sourceId: '66420011', sourceName: '생명의 파괴석', cost: 1000, weeklyLimit: 5, stones: ['고대 무기 조율석', '고대 보구 조율석'], short: '무기 · 보구', images: ['/growth/tune_weapon.png', '/growth/tune_purple.png'] },
  { sourceId: '66420012', sourceName: '생명의 수호석', cost: 1000, weeklyLimit: 15, stones: ['고대 방어구 조율석', '고대 장신구 조율석'], short: '방어구 · 장신구', images: ['/growth/tune_blue.png', '/growth/tune_acc.png'] },
];

/** 이 종목(파괴석 · 수호석)으로 바꿀 수 있는 조율석 교환 정보. 해당 없으면 null */
export const getTuneExchange = (itemId: string | undefined | null): TuneExchange | null =>
  TUNE_EXCHANGES.find((e) => e.sourceId === itemId) ?? null;

/** 조율석 1개의 교환 환산가(골드). prices = 아이템 id → 개당 시세. 조율석이 아니거나 시세가 없으면 0 */
export function tuneStoneValue(stoneName: string, prices: Record<string, number>): number {
  const exchange = TUNE_EXCHANGES.find((e) => e.stones.includes(stoneName));
  if (!exchange) return 0;
  return (prices[exchange.sourceId] || 0) * exchange.cost;
}
