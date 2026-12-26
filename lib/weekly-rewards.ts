// 숙제 달력 정산·동기화 헬퍼 — 앱 loalogol-app/src/data/weeklyRewards.ts + WeeklyScreen.tsx syncLogWithState 웹 포팅.
// 값 테이블은 앱과 1:1 동일해야 달력 기록(appActivityLog)이 웹·앱 어디서 만들어져도 같은 정산이 나온다.
import { raids } from '@/data/raids';
import { raidClearRewards } from '@/data/raidClearRewards';
import { raidRewards, MATERIAL_IDS } from '@/data/raidRewards';
import {
  Character, CommonContentState, DailyContentState, WeeklyChecklist,
  getRaidGroupName,
} from '@/types/user';
import {
  ActivityLog, ActivityEntry,
  decodeRaidLogValue, decodeSandLogValue, decodeCommonLogValue,
  encodeRaidLogValue, encodeSandLogValue, encodeCommonLogValue,
  withActivity, weekDayDateKey, todayGameDateKey,
} from '@/lib/activity-log';
import { getGoldCharNames } from '@/lib/gold-chars';
// 콘텐츠 수치는 전부 단일 원본 테이블에서 가져온다 (직접 하드코딩 금지)
import {
  EVENT_CONTENTS, EVENT_TIER_KEYS, GUARDIAN_TIERS, RAID_CARD_IMAGES, RIFT_TIERS, SAND_TABLE,
  SAND_GEM_TO_LV1, eventTierOf, sandTierOf, findTier, type SandRow,
} from '@/data/rewardTable';
import { getCurrentGuardian } from '@/lib/daily-content';
import { HELL_GRADES } from '@/lib/hell-reward-calc';

const raidMap = new Map(raids.map(r => [r.name, r]));

// 귀속 골드 표기 색 (웹 BOUND_GOLD_TEXT와 동일)
export const BOUND_GOLD_COLOR = '#e879f9';

// 일일 체크 횟수별 색 (mypage dailyX1~4와 동일)
export const DAILY_COLORS = ['', '#16a34a', '#2563eb', '#ea580c', '#9333ea'];
export const DAILY_LABELS = ['', '일반', '휴게', 'PC방', 'PC방+휴게'];
export const CHECKED_GREEN = '#16a34a';

export const EMPTY_DAILY: DailyContentState = { checks: [0, 0, 0, 0, 0, 0, 0] };

// 난이도 라벨 (그룹명 뒤 부분, 단일 난이도면 그룹명 그대로) — 앱 getRaidDifficultyLabel
export function getRaidDifficultyLabel(raidName: string): string {
  const group = getRaidGroupName(raidName);
  const rest = raidName.slice(group.length).trim();
  return rest || raidName;
}

// 레이드 그룹 카드 이미지 — 단일 원본 테이블에서 재수출 (앱과 동일)
export { RAID_CARD_IMAGES };

// ─── 원정대 공통 컨텐츠 (필보/카게) ───

export type CommonContentDef = {
  name: string; shortName: string; image: string; color: string;
  days: number[]; gold: number; level: number;
};

// 원정대 공통 콘텐츠 정의 — 단일 원본 테이블(EVENT_CONTENTS)에서 파생
export function getCommonContents(maxLevel: number): CommonContentDef[] {
  const tier = eventTierOf(maxLevel);
  return EVENT_CONTENTS.map(c => ({
    name: c.name,
    shortName: c.shortName,
    image: c.image,
    color: c.color,
    days: c.days,
    gold: c.gold[tier],
    level: Number(tier),
  }));
}

// 공통 컨텐츠 재화 보상 (1회 기준) — EVENT_CONTENTS 에서 파생, 좁은 칸이라 short 라벨을 쓴다
export type CommonMaterialReward = { image?: string; label: string; amount: number };
export const COMMON_CONTENT_MATERIALS_BY_LEVEL: Record<string, Record<string, CommonMaterialReward[]>> =
  Object.fromEntries(
    EVENT_CONTENTS.map(c => [
      c.name,
      Object.fromEntries(
        EVENT_TIER_KEYS.map(tier => [
          tier,
          c.byTier[tier].map(m => ({ image: m.image, label: m.short, amount: m.amount })),
        ]),
      ),
    ]),
  );

// ─── 2부 숙제 (레이드 외) ───
// · 모험가 의뢰: 캐릭터마다 하루 5회, 기간제 축복이 있으면 하루 1회 추가. 체크 값 = 그날 한 횟수(1 ~ 6)
// · 가디언 프론티어 · 낙원: 캐릭터 주간
// · 모험 섬(계정 하루 1회) · 월드 보스(원정대 주 1회, 화 · 금 · 일): 원정대 공통 — 카게 · 필보가 쓰던 commonContent 칸을 그대로 쓴다
export const QUEST_LABEL = '모험가 의뢰';
export const QUEST_IMAGE = '';   // 카드 그림 — 준비되면 경로만 넣는다
export const FRONTIER_LABEL = '가디언 프론티어';
export const FRONTIER_IMAGE = '/content/guardian-frontier.webp';

export const QUEST_DAILY = 5;       // 하루 기본 횟수
export const QUEST_DAILY_MAX = 7;   // 축복 추가 의뢰까지 — 아르케의 축복(원정대) +1, 아제나의 축복(캐릭터) +1. 둘 다 켜면 7회
// 횟수 → 색 단계 (0 = 없음, 1 = 5회 완료, 2 = 추가 1회까지, 3 = 하는 중)
export const questColorIdx = (count: number): number =>
  (count > QUEST_DAILY ? 2 : count >= QUEST_DAILY ? 1 : count > 0 ? 3 : 0);

// 전투력 → 보상 단계(1 ~ 9). 레이드 · 지옥 · 모험가 의뢰가 같은 구간을 쓴다. 전투력을 모르면 null
export function rewardGradeOf(power: number | undefined | null): number | null {
  if (power == null) return null;
  return HELL_GRADES.reduce((g, row) => (power >= row.powerMin ? row.grade : g), 1);
}

// 모험가 의뢰 보상 — 의뢰마다 보기 여러 개 중 하나를 고르고, 고른 자리에는 새 보기가 다시 뜬다(같은 보상이 또 나올 수 있다).
// 그래서 하루 5회(추가 1회)를 어떤 보상으로 채웠는지 사용자가 직접 고른다.
// 수량: 2026-12-26 제보 표 기준, 보상 6 ~ 9단계만 확인됨(그 아래 단계는 미확인 — 수량 없이 횟수만 센다).
export type QuestRewardDef = {
  key: string;
  label: string;
  image: string;
  gold?: boolean;                              // 귀속 골드
  amounts: Partial<Record<number, number>>;    // 보상 단계 → 1회 수량
  texts?: Partial<Record<number, string>>;     // 수량 대신 적는 글 (젬)
};
// 수량은 전부 비워 두었다(2026-12-26) — 지금은 받은 횟수만 센다. 확인되면 amounts 에 보상 단계 → 1회 수량을 채운다.
// 참고(미확정, 12-26 제보 표 9/8/7/6단계): 귀속 골드 2500/2400/2200/2100 · 보구 마력핵 5/5/4/4 · 장신구 마력핵 15/15/12/12 ·
//   각인 비법서 7/6/6/6 · 영웅 젬 선택3/선택2/선택1/랜덤2 · 파괴석 750/644/580/516 · 조율석(무기·보구 3, 장신구·방어구 9) · 장비 1
export const QUEST_REWARDS: QuestRewardDef[] = [
  { key: 'gold', label: '귀속 골드', image: '/gold.webp', gold: true, amounts: {} },
  { key: 'relicCore', label: '보구 마력핵', image: '/growth/core_relic.png', amounts: {} },
  { key: 'accCore', label: '장신구 마력핵', image: '/growth/core_acc.png', amounts: {} },
  { key: 'recipe', label: '각인 비법서', image: '/growth/engraving_recipe.png', amounts: {} },
  { key: 'gem', label: '영웅 젬', image: '/gem-hero.webp', amounts: {} },
  { key: 'destruction', label: '파괴석', image: '/growth/life_destruction.png', amounts: {} },
  // 수호석 — 파괴석과 따로 나오는 보상
  { key: 'guardian', label: '수호석', image: '/growth/life_guardian.png', amounts: {} },
  // 조율석 4종은 각각 따로 나온다.
  // 키 tuneWeaponRelic · tuneArmorAcc 는 둘로 묶어 저장하던 때(2026-12-26)의 이름 — 저장된 기록이 있어 무기 · 장신구에 그대로 쓴다
  { key: 'tuneWeaponRelic', label: '무기 조율석', image: '/growth/tune_weapon.png', amounts: {} },
  { key: 'tuneRelic', label: '보구 조율석', image: '/growth/tune_purple.png', amounts: {} },
  { key: 'tuneArmor', label: '방어구 조율석', image: '/growth/tune_blue.png', amounts: {} },
  { key: 'tuneArmorAcc', label: '장신구 조율석', image: '/growth/tune_acc.png', amounts: {} },
  { key: 'gear', label: '장비', image: '/growth/weapon.png', amounts: {} },
];
/** 요일별 그날 한 의뢰 수 — 휴게 보너스 계산용 (5회를 넘는 축복 추가분은 계산에서 빠진다) */
export const questNormalCounts = (questPicks: { [dayIdx: string]: Record<string, number> } | undefined): number[] =>
  Array.from({ length: 7 }, (_, d) => questPickTotal(questPicks?.[d]));
export const questPickTotal = (picks: Record<string, number> | undefined): number =>
  Object.values(picks || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);

export type ExpeditionContentDef = {
  name: string;
  image: string;      // 없으면 빈 문자열
  days: number[];     // 체크할 수 있는 요일 (JS getDay, 0 = 일)
  schedule: string;   // 카드에 적는 일정
  weekly: boolean;    // true = 주 1회 (이번 주 어느 날이든 한 번 체크하면 끝)
};
export const EXPEDITION_CONTENTS: ExpeditionContentDef[] = [
  { name: '모험 섬', image: '/content/adventure-island.webp', days: [0, 1, 2, 3, 4, 5, 6], schedule: '하루 1회', weekly: false },
  { name: '월드 보스', image: '/content/world-boss.webp', days: [5, 0, 2], schedule: '화 · 금 · 일', weekly: true },
];

// ─── 할의 모래시계 보상 (보상강화 레벨별) ───

type SandReward = SandRow;

export function getSandOfTimeRewards(itemLevel: number): SandReward[] {
  return SAND_TABLE[sandTierOf(itemLevel)];
}

// ─── 가디언 토벌 로테이션 ─── (단일 원본 테이블 기반, lib/daily-content 와 같은 함수)
export { getCurrentGuardian };

// ─── 카던(균열/전선)·가토 라벨 및 일일 재화 ───

// 라벨·일일 재화 전부 단일 원본 테이블(RIFT_TIERS / GUARDIAN_TIERS)에서 파생한다.
export function getChaosDungeonLabel(itemLevel: number): string {
  return findTier(RIFT_TIERS, itemLevel)?.label ?? '';
}

export function getGuardianRaidLabel(itemLevel: number): string {
  return findTier(GUARDIAN_TIERS, itemLevel)?.label ?? '';
}

// 균열/전선 카드의 Lv. 배지용 티어 하한 (앱 getChaosTierLabel 과 동일).
// 티어를 늘릴 때 카드가 따라오도록 RIFT_TIERS 에서 뽑는다 — 하드코딩 금지.
export function getChaosTierLabel(itemLevel: number): string {
  return String(findTier(RIFT_TIERS, itemLevel)?.minLevel ?? 1640);
}

// 가토 카드의 Lv. 배지용 티어 하한. 가토는 티어마다 보상이 달라 카드에 레벨이 보여야 한다.
export function getGuardianTierLabel(itemLevel: number): string {
  return String(findTier(GUARDIAN_TIERS, itemLevel)?.minLevel ?? 1640);
}

type DailyRewardDef = { minLevel: number; materials: { image: string; alt: string; daily: number }[] };

const toDaily = (tiers: typeof RIFT_TIERS): DailyRewardDef[] =>
  tiers.map(t => ({
    minLevel: t.minLevel,
    materials: t.materials.map(m => ({ image: m.image, alt: m.short, daily: m.amount })),
  }));

const CHAOS_DAILY_REWARDS: DailyRewardDef[] = toDaily(RIFT_TIERS);
const GUARDIAN_DAILY_REWARDS: DailyRewardDef[] = toDaily(GUARDIAN_TIERS);
export function getChaosDailyReward(itemLevel: number): DailyRewardDef | null {
  return CHAOS_DAILY_REWARDS.find(r => itemLevel >= r.minLevel) || null;
}

export function getGuardianDailyReward(itemLevel: number): DailyRewardDef | null {
  return GUARDIAN_DAILY_REWARDS.find(r => itemLevel >= r.minLevel) || null;
}

// ─── 달력 월간 정산 — 활동 로그 엔트리 → 골드/재료 역산 (앱 valueActivityEntry와 동일) ───
// · 레이드: «그룹 난이도» 라벨로 레이드 역조회, 전 관문 클리어 기준.
//   골드 미획득이면 골드 0(재료는 그대로), 더보기면 더보기 재료 추가 + 비용은 귀속 골드 먼저 차감(부족분 유통, 음수 가능)
// · 균열/전선·가토: 라벨의 티어(예: «1730 균열») × 체크값(휴게 2배 등)
// · 모래시계: value의 보상강화 레벨·티어로 보상표 조회 (보석은 1레벨 환산 — 주간 수급량과 동일)
// · 공통(카게/필보): value의 티어로 회당 보상표 (카게 골드는 귀속)
// · 낙원: 정산 대상 아님

// itemId → 이미지 (mypage itemIdInfoRef와 동일)
const ITEM_ID_INFO: Record<number, { name: string; image: string }> = {
  [MATERIAL_IDS.FATE_DESTRUCTION_STONE_CRYSTAL]: { name: '운명의 파괴석 결정', image: '/top-destiny-destruction-stone5.webp' },
  [MATERIAL_IDS.FATE_GUARDIAN_STONE_CRYSTAL]: { name: '운명의 수호석 결정', image: '/top-destiny-guardian-stone5.webp' },
  [MATERIAL_IDS.GREAT_FATE_BREAKTHROUGH_STONE]: { name: '위대한 운명의 돌파석', image: '/top-destiny-breakthrough-stone5.webp' },
  [MATERIAL_IDS.FATE_DESTRUCTION_STONE]: { name: '운명의 파괴석', image: '/destiny-destruction-stone5.webp' },
  [MATERIAL_IDS.FATE_GUARDIAN_STONE]: { name: '운명의 수호석', image: '/destiny-guardian-stone5.webp' },
  [MATERIAL_IDS.FATE_BREAKTHROUGH_STONE]: { name: '운명의 돌파석', image: '/destiny-breakthrough-stone5.webp' },
  [MATERIAL_IDS.FATE_FRAGMENT]: { name: '운명의 파편', image: '/destiny-shard-bag-large5.webp' },
  [MATERIAL_IDS.LIFE_DESTRUCTION_STONE]: { name: '생명의 파괴석', image: '/growth/life_destruction.png' },
  [MATERIAL_IDS.LIFE_GUARDIAN_STONE]: { name: '생명의 수호석', image: '/growth/life_guardian.png' },
};

export type EntryValuation = {
  goldFree: number;
  goldBound: number;
  mats: { image: string; amount: number }[];
};

// 로그 라벨(syncLogWithState와 동일한 «그룹 난이도» 형식) → 레이드
let raidByLogLabelCache: Map<string, (typeof raids)[number]> | null = null;
function raidByLogLabel(label: string) {
  if (!raidByLogLabelCache) {
    raidByLogLabelCache = new Map();
    raids.forEach(r => {
      const group = getRaidGroupName(r.name);
      raidByLogLabelCache!.set(`${group} ${getRaidDifficultyLabel(r.name)}`.trim(), r);
    });
  }
  return raidByLogLabelCache.get(label);
}

export function valueActivityEntry(
  id: string,
  entry: { label: string; value: number },
  maxLevel: number,
): EntryValuation | null {
  if (id.startsWith('raid|')) {
    const raid = raidByLogLabel(entry.label);
    if (!raid) return null;
    const { noGold, more, allBound } = decodeRaidLogValue(entry.value);
    let gold = 0;
    let bound = 0;
    let moreCost = 0;
    const amountMap: Record<number, number> = {};
    const addMats = (mats: { itemId: number; amount: number }[] | undefined) => {
      mats?.forEach(m => {
        if (m.itemId === 0 || m.amount === 0) return;
        amountMap[m.itemId] = (amountMap[m.itemId] || 0) + m.amount;
      });
    };
    raid.gates.forEach((g, i) => {
      if (!noGold) {
        gold += g.gold;
        bound += allBound ? g.gold : g.boundGold; // 골드 지정 밖 캐릭터 — 전부 귀속
      }
      if (more) moreCost += g.moreGold;
      addMats(raidClearRewards.find(r => r.raidName === raid.name && r.gate === i + 1)?.materials);
      if (more) addMats(raidRewards.find(r => r.raidName === raid.name && r.gate === i + 1)?.materials);
    });
    // 더보기 비용은 귀속 골드에서 우선 차감, 부족분은 유통에서 (음수 가능)
    const baseFree = gold - bound;
    const boundDeduct = Math.min(bound, moreCost);
    return {
      goldFree: baseFree - (moreCost - boundDeduct),
      goldBound: bound - boundDeduct,
      mats: Object.entries(amountMap)
        .filter(([iid]) => ITEM_ID_INFO[Number(iid)])
        .map(([iid, amt]) => ({ image: ITEM_ID_INFO[Number(iid)].image, amount: amt })),
    };
  }
  if (id.startsWith('daily|')) {
    const tier = parseInt(entry.label, 10);
    if (!tier) return null;
    const def = id.endsWith('|chaosDungeon')
      ? getChaosDailyReward(tier)
      : id.endsWith('|guardianRaid')
        ? getGuardianDailyReward(tier)
        : null;
    if (!def) return null;
    const mult = entry.value > 0 ? entry.value : 1;
    return {
      goldFree: 0,
      goldBound: 0,
      mats: def.materials.map(m => ({ image: m.image, amount: m.daily * mult })),
    };
  }
  if (id.startsWith('weekly|') && id.endsWith('|sandOfTime')) {
    const { level, tier } = decodeSandLogValue(entry.value, maxLevel);
    const reward = SAND_TABLE[tier][level];
    if (!reward) return null;
    return {
      goldFree: 0,
      goldBound: 0,
      mats: [
        // 보석은 1레벨 환산 (1730=2레벨 ×3, 1750·1770=3레벨 ×9 — 주간 수급량과 동일)
        { image: '/1fpqrjqghk.webp', amount: reward.gems * SAND_GEM_TO_LV1[tier] },
        { image: '/top-destiny-breakthrough-stone5.webp', amount: reward.stones },
        { image: '/breath-lava5.webp', amount: reward.lavaBreath },
        { image: '/breath-glacier5.webp', amount: reward.glacierBreath },
      ].filter(m => m.amount > 0),
    };
  }
  if (id.startsWith('common|')) {
    const name = id.slice('common|'.length);
    const tier = decodeCommonLogValue(entry.value, maxLevel);
    const rewards = COMMON_CONTENT_MATERIALS_BY_LEVEL[name]?.[tier];
    if (!rewards || rewards.length === 0) return null;
    const goldRow = rewards.find(r => r.image === '/gold.webp');
    return {
      goldFree: 0,
      goldBound: goldRow?.amount || 0,
      mats: rewards
        .filter(r => r.image && r.image !== '/gold.webp')
        .map(r => ({ image: r.image!, amount: r.amount })),
    };
  }
  return null;
}

// ─── 달력 로그 ↔ 체크리스트(DB 원본) 동기화 (이번 주) — 앱 syncLogWithState와 동일 ───
// 탭 순간에만 기록하면 기능 추가 전·앱/다른 기기에서 체크한 것이 달력에 안 보인다.
// 일숙(균열/가토)은 요일별 값이 상태에 그대로 있으므로 상태가 항상 원본.
// 레이드/모래시계/낙원/공통은 체크 날짜를 상태가 모르므로: 로그에 없으면 해당 날짜(공통은 요일, 그 외 오늘)로 보정,
// 상태에서 해제됐으면 이번 주 로그에서 제거. 변경이 없으면 같은 참조를 돌려줘 무한 갱신을 막는다.

export type ActivitySyncState = {
  characters: Character[];
  weeklyChecklist: WeeklyChecklist;
  commonContent?: CommonContentState;
  /** 카게·필보 티어 기준이 되는 대표 캐릭터 이름. 없으면 원정대 최고 레벨로 잡는다 */
  representativeChar?: string;
};

export function syncLogWithState(log: ActivityLog, state: ActivitySyncState): ActivityLog {
  let next = log;
  const weekKeys: string[] = [];
  for (let i = 0; i < 7; i++) weekKeys.push(weekDayDateKey(i));
  const todayKey = todayGameDateKey();

  const setIfDiff = (dateKey: string, id: string, entry: ActivityEntry | null) => {
    const curr = next[dateKey]?.[id];
    if (!entry) {
      if (curr) next = withActivity(next, dateKey, id, null);
      return;
    }
    if (curr && curr.value === entry.value && curr.label === entry.label && curr.image === entry.image) return;
    next = withActivity(next, dateKey, id, entry);
  };
  const hasInWeek = (id: string) => weekKeys.some(k => !!next[k]?.[id]);
  const removeInWeek = (id: string) => {
    weekKeys.forEach(k => { if (next[k]?.[id]) next = withActivity(next, k, id, null); });
  };

  const goldNames = getGoldCharNames(state.characters);
  state.characters.forEach(char => {
    const cs = state.weeklyChecklist[char.name];
    if (!cs) return;
    const lvl = char.itemLevel;
    const allBound = !goldNames.has(char.name);

    // 일숙 — 요일별 상태 그대로 반영 (값 0이면 제거)
    (['chaosDungeon', 'guardianRaid'] as const).forEach(field => {
      const st: DailyContentState =
        cs[field] && typeof cs[field] === 'object' ? cs[field] as DailyContentState : EMPTY_DAILY;
      for (let d = 0; d < 7; d++) {
        const raw = st.checks[d];
        const val = typeof raw === 'number' ? raw : (raw ? 1 : 0);
        setIfDiff(weekKeys[d], `daily|${char.name}|${field}`, val > 0 ? {
          label: (field === 'chaosDungeon' ? getChaosDungeonLabel(lvl) : getGuardianRaidLabel(lvl))
            || (field === 'chaosDungeon' ? '균열/전선' : '가디언 토벌'),
          image: field === 'chaosDungeon'
            ? (lvl >= 1730 ? '/content/chaos-dungeon.webp' : '/content/kurzan-front.webp')
            : (getCurrentGuardian(lvl).image || undefined),
          charName: char.name, kind: 'daily', value: val,
        } : null);
      }
    });

    // 모험가 의뢰 — 요일별 상태 그대로 반영 (값 = 그날 한 횟수, 0이면 제거)
    {
      const st: DailyContentState =
        cs.adventureQuest && typeof cs.adventureQuest === 'object' ? cs.adventureQuest : EMPTY_DAILY;
      for (let d = 0; d < 7; d++) {
        const val = Number(st.checks[d]) || 0;
        setIfDiff(weekKeys[d], `daily|${char.name}|adventureQuest`, val > 0 ? {
          label: QUEST_LABEL, image: QUEST_IMAGE || undefined, charName: char.name, kind: 'daily', value: val,
        } : null);
      }
    }

    // 레이드 — 전 관문 체크면 기록 보장, 해제면 이번 주에서 제거.
    // value에 골드 미획득/더보기 토글을 인코딩 — 토글을 나중에 바꿔도 이번 주 기록이 따라 갱신됨
    Object.entries(cs.raids || {}).forEach(([raidName, gates]) => {
      const group = getRaidGroupName(raidName);
      const id = `raid|${char.name}|${group}`;
      const checked = !!gates && gates.length > 0 && gates.every(Boolean);
      if (checked) {
        const dayKey = weekKeys.find(k => !!next[k]?.[id]) || todayKey;
        setIfDiff(dayKey, id, {
          label: `${group} ${getRaidDifficultyLabel(raidName)}`.trim(),
          image: RAID_CARD_IMAGES[group] || raidMap.get(raidName)?.image,
          charName: char.name, kind: 'raid',
          value: encodeRaidLogValue(
            cs.raidGoldReceive?.[raidName] === false,
            cs.raidMoreGoldExclude?.[raidName] === true,
            allBound,
          ),
        });
      } else {
        removeInWeek(id);
      }
    });

    // 모래시계 — value에 보상강화 레벨·티어 인코딩 (레벨을 나중에 바꿔도 이번 주 기록이 따라 갱신됨)
    {
      const id = `weekly|${char.name}|sandOfTime`;
      if (cs.sandOfTime) {
        const dayKey = weekKeys.find(k => !!next[k]?.[id]) || todayKey;
        setIfDiff(dayKey, id, {
          label: '모래시계', image: '/content/hal-sandglass.webp', charName: char.name, kind: 'weekly',
          value: encodeSandLogValue(cs.sandOfTimeLevel || 0, lvl),
        });
      } else {
        removeInWeek(id);
      }
    }
    // 가디언 프론티어
    {
      const id = `weekly|${char.name}|guardianFrontier`;
      if (cs.guardianFrontier) {
        if (!hasInWeek(id)) setIfDiff(todayKey, id, { label: FRONTIER_LABEL, image: FRONTIER_IMAGE, charName: char.name, kind: 'weekly', value: 1 });
      } else {
        removeInWeek(id);
      }
    }
    // 낙원
    {
      const id = `weekly|${char.name}|paradise`;
      if (cs.paradise) {
        if (!hasInWeek(id)) setIfDiff(todayKey, id, { label: '낙원', image: '/content/paradise.webp', charName: char.name, kind: 'weekly', value: 1 });
      } else {
        removeInWeek(id);
      }
    }
  });

  // 공통 컨텐츠 — key `${jsDay}-${이름}` → 이번 주 해당 요일 날짜로 기록, 해제분은 정리
  const JS_TO_WEEK: Record<number, number> = { 3: 0, 4: 1, 5: 2, 6: 3, 0: 4, 1: 5, 2: 6 };
  const maxLevel = state.characters.reduce((m, c) => Math.max(m, c.itemLevel), 0);
  // 카게·필보는 대표 캐릭터가 도는 콘텐츠라 대표 레벨로 티어를 잡는다 (mypage 표시와 같은 기준).
  // 대표를 못 찾으면 종전대로 원정대 최고 레벨.
  const commonLevel =
    state.characters.find(c => c.name === state.representativeChar)?.itemLevel ?? maxLevel;
  const commonDefs = getCommonContents(commonLevel);
  const checkedPairs = new Set<string>();
  Object.entries(state.commonContent?.checks || {}).forEach(([key, v]) => {
    if (v !== true) return;
    const dash = key.indexOf('-');
    const jsDay = Number(key.slice(0, dash));
    const name = key.slice(dash + 1);
    const wIdx = JS_TO_WEEK[jsDay];
    if (wIdx === undefined || Number.isNaN(wIdx)) return;
    const def = commonDefs.find(c => c.name === name);
    // 2부 원정대 공통(모험 섬 · 월드 보스)은 보상표가 없는 체크 전용 항목 — 이름 · 그림만 맞춘다
    const expDef = EXPEDITION_CONTENTS.find(c => c.name === name);
    const id = `common|${name}`;
    checkedPairs.add(`${weekKeys[wIdx]}|${id}`);
    setIfDiff(weekKeys[wIdx], id, {
      label: def?.shortName || name, image: def?.image ?? (expDef?.image || undefined), kind: 'common',
      value: encodeCommonLogValue(commonLevel),
    });
  });
  weekKeys.forEach(k => {
    const day = next[k];
    if (!day) return;
    Object.keys(day).forEach(id => {
      if (id.startsWith('common|') && !checkedPairs.has(`${k}|${id}`)) {
        next = withActivity(next, k, id, null);
      }
    });
  });

  return next;
}
