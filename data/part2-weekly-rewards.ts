// 2부 주간 콘텐츠 보상 — 가디언 프론티어 주간 보상 · 월드보스 전투력별 보상의 단일 원본.
// 쓰는 곳: 가디언 프론티어 · 월드보스 보상 정리 페이지, 숙제 체크(app/mypage)의 주간 수급량.
// 수치는 2026-12-28 사용자 제공 표(인게임 표기) 기준 — 고칠 때는 이 파일만 고친다.

export type Part2Grade = '희귀' | '영웅' | '전설' | '유물' | '고대';

/** 주간 수급량에 올리는 보상 한 줄. mat = 레이드 재료와 같은 칸에 합칠 재료(파괴석 · 수호석) */
export type Part2SupplyItem = { label: string; image: string; amount: number; mat?: 'destruction' | 'guardian' };

const IMG = {
  radiance: '/gem-radiance-7.png', // 1레벨 그림이 따로 없어 사이트에 있는 광휘의 보석 그림을 쓴다
  destruction: '/growth/life_destruction.png',
  guardian: '/growth/life_guardian.png',
  tuneWeapon: '/growth/tune_weapon.png',
  tuneArmor: '/growth/tune_blue.png',
  tuneRelic: '/growth/tune_purple.png',
  tuneAcc: '/growth/tune_acc.png',
  coreRelic: '/growth/core_relic.png',
  coreAcc: '/growth/core_acc.png',
  engraving: '/engraving2.webp',
};

// ─── 가디언 프론티어 주간 보상 ─── 이번 주 완료한 가장 높은 단계 하나, 정기 점검 때 우편 지급.
// 광휘의 보석 + 장비·장신구 중 1개(등급 · 아이템 레벨) + 재료 택1(장비 재료 네 가지 묶음 / 장신구 재료 네 가지 묶음).
// 한 줄 = [단계, 광휘의 보석, 등급, 아이템 레벨, 파괴석, 수호석, 무기 조율석, 방어구 조율석, 보구 마력핵, 장신구 마력핵, 보구 조율석, 장신구 조율석]. 0 = 없음
export const FRONTIER_WEEKLY: [number, number, Part2Grade, number, ...number[]][] = [
  [1, 41, '희귀', 1700, 51, 153, 0, 0, 7, 21, 0, 0],
  [2, 45, '희귀', 1700, 60, 180, 0, 0, 8, 24, 0, 0],
  [3, 50, '희귀', 1700, 69, 207, 0, 0, 9, 27, 0, 0],
  [4, 70, '영웅', 1725, 78, 234, 0, 0, 10, 30, 0, 0],
  [5, 87, '영웅', 1725, 87, 261, 3, 9, 11, 33, 3, 9],
  [6, 100, '전설', 1750, 96, 288, 3, 9, 11, 33, 3, 9],
  [7, 108, '전설', 1750, 105, 315, 3, 9, 12, 36, 3, 9],
  [8, 116, '전설', 1750, 114, 342, 4, 12, 13, 39, 4, 12],
  [9, 125, '유물', 1775, 123, 369, 4, 12, 15, 45, 4, 12],
  [10, 133, '유물', 1775, 132, 396, 4, 12, 16, 48, 4, 12],
  [11, 141, '고대', 1800, 141, 423, 4, 12, 17, 51, 4, 12],
  [12, 149, '고대', 1800, 150, 450, 4, 12, 18, 54, 4, 12],
  [13, 158, '고대', 1800, 159, 477, 5, 15, 20, 60, 5, 15],
  [14, 166, '고대', 1800, 168, 504, 6, 18, 22, 66, 6, 18],
  [15, 208, '고대', 1800, 211, 633, 7, 21, 28, 84, 7, 21],
];
export const FRONTIER_STAGE_MAX = FRONTIER_WEEKLY.length;

export type FrontierPick = 'gear' | 'acc';
/** 재료 택1 — 묶음마다 재료 네 가지. from = FRONTIER_WEEKLY 한 줄에서 이 묶음이 시작하는 자리 */
export const FRONTIER_PICKS: { key: FrontierPick; label: string; short: string; from: number; mats: { label: string; image: string; mat?: 'destruction' | 'guardian' }[] }[] = [
  {
    key: 'gear', label: '장비 재료', short: '장비', from: 4,
    mats: [
      { label: '생명의 파괴석', image: IMG.destruction, mat: 'destruction' },
      { label: '생명의 수호석', image: IMG.guardian, mat: 'guardian' },
      { label: '고대 무기 조율석', image: IMG.tuneWeapon },
      { label: '고대 방어구 조율석', image: IMG.tuneArmor },
    ],
  },
  {
    key: 'acc', label: '장신구 재료', short: '장신구', from: 8,
    mats: [
      { label: '보구 마력핵', image: IMG.coreRelic },
      { label: '장신구 마력핵', image: IMG.coreAcc },
      { label: '고대 보구 조율석', image: IMG.tuneRelic },
      { label: '고대 장신구 조율석', image: IMG.tuneAcc },
    ],
  },
];

/** 가디언 프론티어 주간 보상 — 그 단계의 광휘의 보석 + 고른 재료 묶음(수량 0 은 빠진다). 장비·장신구 1개는 수량으로 셀 수 없어 뺀다 */
export function frontierWeeklySupply(stage: number, pick: FrontierPick): Part2SupplyItem[] {
  const row = FRONTIER_WEEKLY.find((r) => r[0] === stage);
  if (!row) return [];
  const p = FRONTIER_PICKS.find((x) => x.key === pick) ?? FRONTIER_PICKS[0];
  return [
    { label: '1레벨 광휘의 보석', image: IMG.radiance, amount: row[1] },
    ...p.mats.map((m, i) => ({ ...m, amount: row[p.from + i] as number })),
  ].filter((it) => it.amount > 0);
}

// ─── 가디언 프론티어 최초 완료 보상 ───
export type FrontierFirstReward = { name: string; qty: number; icon: string; unit?: string };
export type FrontierFirstStage = { stage: number; rewards: FrontierFirstReward[] };

export const SILVER = { name: '실링', icon: '/shilling.webp' };
export const ELIXIR = { name: '성장의 비약', icon: '/companion/growth-elixir.png' };
export const TUNE_WEAPON = { name: '고대 무기 조율석', icon: '/growth/tune_weapon.png' };
export const TUNE_ARMOR = { name: '고대 방어구 조율석', icon: '/growth/tune_blue.png' };
export const TUNE_RELIC = { name: '고대 보구 조율석', icon: '/growth/tune_purple.png' };
export const TUNE_ACC = { name: '고대 장신구 조율석', icon: '/growth/tune_acc.png' };
export const BOUND_GOLD = { name: '귀속 골드', icon: '/gold-bound.webp', unit: ' G' };
export const DESTRUCTION = { name: '생명의 파괴석', icon: '/growth/life_destruction.png' };
export const GUARDIAN = { name: '생명의 수호석', icon: '/growth/life_guardian.png' };
export const CORE_RELIC = { name: '보구 마력핵', icon: '/growth/core_relic.png' };
export const CORE_ACC = { name: '장신구 마력핵', icon: '/growth/core_acc.png' };
export const ENGRAVING = { name: '각인 비법서', icon: '/growth/engraving_recipe.png' };
export const AWAKEN_LEGEND = { name: '전설 각성의 비약', icon: '/companion/awakening-elixir-legend.png' };

// ─── 최초 완료 보상 ─── 가디언마다 단계별로 한 번, 건너뛴 단계 포함. 귀속 골드는 금괴의 액면.
// 1 ~ 10단계는 2026-12-25 인게임 상자 미리보기, 11 ~ 15단계는 2026-12-28 사용자 제공 표.
export const FRONTIER_FIRST: FrontierFirstStage[] = [
  { stage: 1, rewards: [{ ...SILVER, qty: 500000 }, { ...ELIXIR, qty: 300 }] },
  { stage: 2, rewards: [{ ...DESTRUCTION, qty: 300 }, { ...GUARDIAN, qty: 900 }] },
  { stage: 3, rewards: [{ ...SILVER, qty: 1000000 }, { ...ENGRAVING, qty: 30 }] },
  // 영웅 각성의 비약 — 사이트에 있는 각성의 비약 그림은 전설 등급(금색) 하나뿐이라 그것을 쓴다. 영웅(보라) 그림이 생기면 경로만 바꾼다
  { stage: 4, rewards: [{ ...ELIXIR, qty: 500 }, { name: '영웅 각성의 비약', icon: '/companion/awakening-elixir-legend.png', qty: 20 }] },
  { stage: 5, rewards: [{ ...TUNE_WEAPON, qty: 5 }, { ...TUNE_ARMOR, qty: 15 }] },
  { stage: 6, rewards: [{ ...BOUND_GOLD, qty: 10000 }, { ...ELIXIR, qty: 1000 }] },
  { stage: 7, rewards: [{ ...CORE_RELIC, qty: 100 }, { ...CORE_ACC, qty: 300 }] },
  { stage: 8, rewards: [{ ...SILVER, qty: 2000000 }, { name: '영웅 젬 선택 상자', icon: '/gem-hero.webp', qty: 3 }] },
  { stage: 9, rewards: [{ ...TUNE_WEAPON, qty: 10 }, { ...TUNE_ARMOR, qty: 30 }] },
  { stage: 10, rewards: [{ ...BOUND_GOLD, qty: 50000 }, { name: '루멘테르 융화 재료', icon: '/growth/fusion.png', qty: 50 }] },
  { stage: 11, rewards: [{ ...ENGRAVING, qty: 60 }, { ...AWAKEN_LEGEND, qty: 10 }] },
  { stage: 12, rewards: [{ ...SILVER, qty: 3000000 }, { ...DESTRUCTION, qty: 2000 }, { ...GUARDIAN, qty: 6000 }] },
  { stage: 13, rewards: [{ ...TUNE_WEAPON, qty: 15 }, { ...TUNE_ARMOR, qty: 45 }] },
  { stage: 14, rewards: [{ ...AWAKEN_LEGEND, qty: 30 }, { ...DESTRUCTION, qty: 3000 }, { ...GUARDIAN, qty: 9000 }] },
  { stage: 15, rewards: [{ ...BOUND_GOLD, qty: 100000 }, { name: '고정형 영웅 젬 선택 상자', icon: '/fixed-hero-gem-select.webp', qty: 3 }, { ...CORE_RELIC, qty: 300 }, { ...CORE_ACC, qty: 900 }] },
];

/** 숙제 체크용 — 이번 주에 새로 받는 최초 완료 보상.
 *  받은 적 있는 단계(first, 없으면 0) 다음부터 이번 주 완료한 단계(stage)까지 — 건너뛴 단계도 한꺼번에 받는다.
 *  gold = 귀속 골드(금괴 액면) / items = 나머지. 프론티어를 체크하지 않았으면 비어 있다 */
export function frontierFirstSupply(cs: { guardianFrontier?: boolean; guardianFrontierStage?: number; guardianFrontierFirst?: number } | undefined): { gold: number; items: Part2SupplyItem[] } {
  const out: { gold: number; items: Part2SupplyItem[] } = { gold: 0, items: [] };
  if (!cs?.guardianFrontier) return out;
  const from = cs.guardianFrontierFirst || 0;
  const to = cs.guardianFrontierStage || 1;
  for (const s of FRONTIER_FIRST) {
    if (s.stage <= from || s.stage > to) continue;
    for (const r of s.rewards) {
      if (r.name === '귀속 골드') { out.gold += r.qty; continue; }
      const mat = r.name === '생명의 파괴석' ? 'destruction' as const : r.name === '생명의 수호석' ? 'guardian' as const : undefined;
      const hit = out.items.find((it) => it.label === r.name);
      if (hit) hit.amount += r.qty;
      else out.items.push({ label: r.name, image: r.icon, amount: r.qty, ...(mat ? { mat } : {}) });
    }
  }
  return out;
}

// ─── 월드보스 전투력별 보상 ─── 원정대 주 1회. 유물 각인서(43종 중 1종)는 단계와 상관없이 1개.
// 6 · 8 · 9단계는 2026-12-28 유저 정리글과도 일치.
// [단계, 전투력 하한, 광휘의 보석, 파괴석, 수호석, 보구 마력핵, 장신구 마력핵]
export const WORLD_BOSS_TIERS: number[][] = [
  [1, 0, 83, 177, 531, 6, 18],
  [2, 1100, 91, 195, 585, 7, 21],
  [3, 2200, 100, 230, 690, 8, 24],
  [4, 4750, 108, 283, 849, 10, 30],
  [5, 6100, 116, 372, 1116, 13, 39],
  [6, 7500, 125, 425, 1275, 14, 42],
  [7, 9600, 133, 478, 1434, 16, 48],
  [8, 12700, 141, 531, 1593, 18, 54],
  [9, 16100, 149, 620, 1860, 21, 63],
];

/** 팀 순위에 따른 배수 — 1등 팀은 기본 보상의 5배, 1등과 같은 색 팀은 2배(유저 제보, 사용자 확인 2026-12-28) */
export const WORLD_BOSS_RANKS = [
  { mult: 1, label: '기본 보상', short: '기본', desc: '팀 순위와 상관없이' },
  { mult: 2, label: '같은 색 1등', short: '같은 색 ×2', desc: '내 팀과 같은 색 팀이 1등' },
  { mult: 5, label: '1등 팀', short: '1등 ×5', desc: '같은 시간대 DPS 1등' },
];

/** 월드보스 보상 — 전투력 단계(1 ~ 9) × 배수 */
export function worldBossSupply(tier: number, mult: number): Part2SupplyItem[] {
  const row = WORLD_BOSS_TIERS.find((r) => r[0] === tier);
  if (!row) return [];
  return [
    { label: '1레벨 광휘의 보석', image: IMG.radiance, amount: row[2] * mult },
    { label: '생명의 파괴석', image: IMG.destruction, amount: row[3] * mult, mat: 'destruction' as const },
    { label: '생명의 수호석', image: IMG.guardian, amount: row[4] * mult, mat: 'guardian' as const },
    { label: '보구 마력핵', image: IMG.coreRelic, amount: row[5] * mult },
    { label: '장신구 마력핵', image: IMG.coreAcc, amount: row[6] * mult },
    { label: '유물 각인서', image: IMG.engraving, amount: mult },
  ];
}
