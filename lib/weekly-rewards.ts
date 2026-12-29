// 숙제 체크 보상 헬퍼 — 카드 라벨 · 모험가 의뢰 보상 · 전투력 단계. (달력 정산 · 동기화는 2026-12-28 제거)
import { getRaidGroupName } from '@/types/user';
import { HELL_GRADES } from '@/lib/hell-reward-calc';

// 난이도 라벨 (그룹명 뒤 부분, 단일 난이도면 그룹명 그대로) — 앱 getRaidDifficultyLabel
export function getRaidDifficultyLabel(raidName: string): string {
  const group = getRaidGroupName(raidName);
  const rest = raidName.slice(group.length).trim();
  return rest || raidName;
}

// ─── 2부 숙제 (레이드 외) ───
// · 모험가 의뢰: 캐릭터마다 하루 5회, 기간제 축복이 있으면 하루 1회 추가. 체크 값 = 그날 한 횟수(1 ~ 6)
// · 가디언 프론티어 · 낙원: 캐릭터 주간
// · 모험 섬(계정 하루 1회) · 월드 보스(원정대 주 1회, 화 · 금 · 일): 원정대 공통 — 카게 · 필보가 쓰던 commonContent 칸을 그대로 쓴다
export const QUEST_LABEL = '모험가 의뢰';
export const FRONTIER_LABEL = '가디언 프론티어';
export const FRONTIER_IMAGE = '/content/guardian-frontier.webp';
// 황금 나침반 — 캐릭터마다 주 1회 보상 확인. 한 주에 캐릭터 600XP · 원정대 400XP 까지 쌓이고(보상 칸 최대 6 · 4),
// 다음 주에 열어 받는다. 안 연 보상은 수요일 06시에 사라진다 (공식 게임 가이드 2026-12-23)
export const COMPASS_LABEL = '황금 나침반';
export const COMPASS_IMAGE = '/content/golden-compass.webp';

export const QUEST_DAILY = 5;       // 하루 기본 횟수
export const QUEST_DAILY_MAX = 7;   // 축복 추가 의뢰까지 — 아르케의 축복(원정대) +1, 아제나의 축복(캐릭터) +1. 둘 다 켜면 7회
// 전투력 → 보상 단계(1 ~ 9). 레이드 · 지옥 · 모험가 의뢰가 같은 구간을 쓴다. 전투력을 모르면 null
export function rewardGradeOf(power: number | undefined | null): number | null {
  if (power == null) return null;
  return HELL_GRADES.reduce((g, row) => (power >= row.powerMin ? row.grade : g), 1);
}

// 모험가 의뢰 보상 — 의뢰마다 보기 여러 개 중 하나를 고르고, 고른 자리에는 새 보기가 다시 뜬다(같은 보상이 또 나올 수 있다).
// 그래서 하루 5회(추가 1회)를 어떤 보상으로 채웠는지 사용자가 직접 고른다.
// 수량: 공식 확률 표 + 인게임 보상 표(2026-12-28) 기준, 보상 1 ~ 9단계 전부.
export type QuestRewardDef = {
  key: string;
  label: string;
  image: string;
  gold?: boolean;                              // 귀속 골드
  amounts: Partial<Record<number, number>>;    // 보상 단계 → 1회 수량
  texts?: Partial<Record<number, string>>;     // 수량 대신 적는 글 (카드 팩 · 젬)
};
// 수량 · 구성: 공식 확률 정보 공개 "모험가 의뢰"(2026-12-23 수정본, docs/probability-2026-12-23/README.md) 기준.
//   보상 단계 1 ~ 9 = 전투력 구간(rewardGradeOf). 조율석 4종 · 젬 · 장비의 수량은 공식 표에 없다.
//   조율석 · 젬은 공식 표에 없어 2026-12-28 사용자가 준 인게임 보상 표(1 ~ 9단계 전부) 값을 넣었다.
//   조율석: 무기 · 보구 1,1,1,2,2,2,3,3,3 / 방어구 · 장신구 3,3,3,6,6,6,9,9,9
//   젬: 랜덤 3 · 랜덤 5 · 영웅 1 · 영웅 1 · 영웅 2 · 영웅 2 · 영웅 선택 1 · 2 · 3
//   파괴석 · 수호석 · 각인 비법서 · 마력핵은 1 ~ 8단계 캐릭터 귀속, 9단계 원정대 귀속.
const byGrade = (...v: number[]): Partial<Record<number, number>> => Object.fromEntries(v.map((n, i) => [i + 1, n]));
const textByGrade = (...v: string[]): Partial<Record<number, string>> => Object.fromEntries(v.map((t, i) => [i + 1, t]));
export const QUEST_REWARDS: QuestRewardDef[] = [
  { key: 'gold', label: '귀속 골드', image: '/gold.webp', gold: true, amounts: byGrade(1400, 1500, 1700, 1800, 1900, 2100, 2200, 2400, 2500) },
  { key: 'relicCore', label: '보구 마력핵', image: '/growth/core_relic.png', amounts: byGrade(2, 2, 2, 3, 4, 4, 4, 5, 5) },
  { key: 'accCore', label: '장신구 마력핵', image: '/growth/core_acc.png', amounts: byGrade(6, 6, 6, 9, 12, 12, 12, 15, 15) },
  { key: 'recipe', label: '각인 비법서', image: '/growth/engraving_recipe.png', amounts: byGrade(5, 5, 5, 5, 6, 6, 6, 6, 7) },
  { key: 'gem', label: '젬', image: '/gem-hero.webp', amounts: byGrade(3, 5, 1, 1, 2, 2, 1, 2, 3), texts: textByGrade('랜덤 3개', '랜덤 5개', '영웅 1개', '영웅 1개', '영웅 2개', '영웅 2개', '영웅 선택 1개', '영웅 선택 2개', '영웅 선택 3개') },
  // 카드 팩 · 젬 — 고르는 칸에는 "등급 범위 + 개수" 글을 적고, 주간 수급량에는 개수(amounts)로 쌓는다
  {
    key: 'cardPack', label: '카드 팩', image: '/cardpack-legendary.webp', amounts: byGrade(1, 1, 2, 2, 2, 2, 3, 2, 2),
    texts: textByGrade('희귀~전설 1개', '희귀~전설 1개', '희귀~전설 2개', '희귀~전설 2개', '희귀~전설 2개', '희귀~전설 2개', '희귀~전설 3개', '영웅~전설 2개', '영웅~전설 2개'),
  },
  { key: 'gear', label: '장비', image: '/growth/weapon.png', amounts: {} },
  { key: 'destruction', label: '파괴석', image: '/growth/life_destruction.png', amounts: byGrade(216, 236, 280, 344, 450, 516, 580, 644, 750) },
  // 수호석 — 파괴석과 따로 나오는 보상
  { key: 'guardian', label: '수호석', image: '/growth/life_guardian.png', amounts: byGrade(648, 708, 840, 1032, 1350, 1548, 1740, 1932, 2250) },
  // 조율석 4종은 각각 따로 나온다.
  // 키 tuneWeaponRelic · tuneArmorAcc 는 둘로 묶어 저장하던 때(2026-12-26)의 이름 — 저장된 기록이 있어 무기 · 장신구에 그대로 쓴다
  { key: 'tuneWeaponRelic', label: '무기 조율석', image: '/growth/tune_weapon.png', amounts: byGrade(1, 1, 1, 2, 2, 2, 3, 3, 3) },
  { key: 'tuneRelic', label: '보구 조율석', image: '/growth/tune_purple.png', amounts: byGrade(1, 1, 1, 2, 2, 2, 3, 3, 3) },
  { key: 'tuneArmor', label: '방어구 조율석', image: '/growth/tune_blue.png', amounts: byGrade(3, 3, 3, 6, 6, 6, 9, 9, 9) },
  { key: 'tuneArmorAcc', label: '장신구 조율석', image: '/growth/tune_acc.png', amounts: byGrade(3, 3, 3, 6, 6, 6, 9, 9, 9) },
];
/** 이번 주 받은 모험가 의뢰 보상 합계 — 주간 수급량에 누적으로 올린다.
 *  요일마다 받은 횟수(questPicks) × 그 캐릭터 보상 단계의 1회 수량. 수량이 없는 보상(장비)은 빠진다.
 *  gold = 캐릭터 귀속 골드 / items = 나머지(파괴석 · 수호석 · 마력핵 · 각인 비법서 · 젬 · 카드 팩 · 조율석), 보상표 순서 */
export type QuestSupplyItem = { key: string; label: string; image: string; amount: number };
export function calcQuestSupply(
  questPicks: { [dayIdx: string]: Record<string, number> } | undefined,
  grade: number | null,
): { gold: number; items: QuestSupplyItem[] } {
  const result: { gold: number; items: QuestSupplyItem[] } = { gold: 0, items: [] };
  if (grade == null || !questPicks) return result;
  const counts: Record<string, number> = {};
  Object.values(questPicks).forEach(day => {
    Object.entries(day || {}).forEach(([key, n]) => { counts[key] = (counts[key] || 0) + (Number(n) || 0); });
  });
  QUEST_REWARDS.forEach(r => {
    const amount = (r.amounts[grade] || 0) * (counts[r.key] || 0);
    if (amount <= 0) return;
    if (r.gold) result.gold += amount;
    else result.items.push({ key: r.key, label: r.label, image: r.image, amount });
  });
  return result;
}
/** 요일별 그날 한 의뢰 수 — 휴게 보너스 계산용 (5회를 넘는 축복 추가분은 계산에서 빠진다) */
export const questNormalCounts = (questPicks: { [dayIdx: string]: Record<string, number> } | undefined): number[] =>
  Array.from({ length: 7 }, (_, d) => questPickTotal(questPicks?.[d]));
export const questPickTotal = (picks: Record<string, number> | undefined): number =>
  Object.values(picks || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);

export type ExpeditionContentDef = {
  name: string;       // 체크 저장 키로도 쓴다 (요일-이름)
  label?: string;     // 카드에 적는 이름 — 없으면 name
  image: string;      // 없으면 빈 문자열
  days: number[];     // 체크할 수 있는 요일 (JS getDay, 0 = 일)
  schedule: string;   // 카드에 적는 일정
  weekly: boolean;    // true = 주 1회 (이번 주 어느 날이든 한 번 체크하면 끝)
};
export const EXPEDITION_CONTENTS: ExpeditionContentDef[] = [
  { name: '모험 섬', image: '/content/adventure-island.webp', days: [0, 1, 2, 3, 4, 5, 6], schedule: '하루 1회', weekly: false },
  { name: '월드 보스', image: '/content/world-boss.webp', days: [5, 0, 2], schedule: '화 · 금 · 일', weekly: true },
  // 황금 나침반 원정대 보상 — 주 1회 열어 받는다. 캐릭터 보상은 캐릭터 카드마다 따로 있다(goldenCompass)
  { name: '원정대 나침반', label: '황금 나침반', image: '/content/golden-compass.webp', days: [0, 1, 2, 3, 4, 5, 6], schedule: '원정대 · 주 1회', weekly: true },
];
