// 2부 보석 — 광휘 1~10, 성휘 1~2 (11/25 공식 공지 · 12/7 수정본 기준)
// 광휘: 같은 레벨 3개 → 다음 레벨 1개 / 광휘 10 ×3 → 성휘 1 / 성휘: 같은 레벨 2개 → 다음 레벨 1개
// 성휘는 이번 겨울 2레벨까지. 상한이 늘면 SEONGHWI_MAX 만 올린다.

export type GemKind = 'gwanghwi' | 'seonghwi';

export interface GemStep {
  key: string;
  kind: GemKind;
  level: number;
  name: string;
  /** 광휘 1레벨 몇 개에 해당하는지 */
  unit: number;
}

export const GWANGHWI_MAX = 10;
export const SEONGHWI_MAX = 2;

export const GEM_STEPS: GemStep[] = [
  ...Array.from({ length: GWANGHWI_MAX }, (_, i) => ({
    key: `gwanghwi-${i + 1}`,
    kind: 'gwanghwi' as const,
    level: i + 1,
    name: `${i + 1}레벨 광휘의 보석`,
    unit: 3 ** i,
  })),
  ...Array.from({ length: SEONGHWI_MAX }, (_, i) => ({
    key: `seonghwi-${i + 1}`,
    kind: 'seonghwi' as const,
    level: i + 1,
    name: `${i + 1}레벨 성휘의 보석`,
    unit: 3 ** GWANGHWI_MAX * 2 ** i,
  })),
];

export const shortName = (s: GemStep) => `${s.kind === 'gwanghwi' ? '광휘' : '성휘'} ${s.level}`;

/** 다음 단계로 갈 때 필요한 개수 — 성휘부터 2개 */
export const mergeCount = (s: GemStep) => (s.kind === 'seonghwi' ? 2 : 3);
