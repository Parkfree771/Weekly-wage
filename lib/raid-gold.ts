// 레이드 클골 정리(/raid-gold) 계산. 수치는 전부 data/rewardTable.ts 에서 읽는다.
//
// 추천 기준: 전투력으로 갈 수 있는 것 중 레이드마다 가장 좋은 한 줄을 고르고, 거래 가능 골드가 많은 순으로 상위 2개.
import { RAID_TABLE, type RaidTableEntry } from '@/data/rewardTable';
import { raids } from '@/data/raids';
import { GOLD_RAID_LIMIT, type GoldSplit } from '@/lib/gold-projection';

export type RaidGroup = {
  group: string;
  image: string;
  entries: RaidTableEntry[]; // 입장 레벨 내림차순 (높은 난이도 먼저)
};

export type RankedGroup = { group: RaidGroup; entry: RaidTableEntry };

// 비활성(출시 예정) 레이드는 data/raids.ts 기준으로 뺀다
const ACTIVE_NAMES = new Set(raids.map((r) => r.name));

export const RAID_GROUPS: RaidGroup[] = Array.from(
  RAID_TABLE.filter((e) => ACTIVE_NAMES.has(e.name)).reduce((map, entry) => {
    const cur = map.get(entry.group);
    if (cur) cur.entries.push(entry);
    else map.set(entry.group, { group: entry.group, image: entry.image, entries: [entry] });
    return map;
  }, new Map<string, RaidGroup>()).values(),
).map((g) => ({ ...g, entries: [...g.entries].sort((a, b) => b.level - a.level) }));

// 레이드 목록에 까는 난이도별 전체 목록 (그룹끼리 붙여서 높은 난이도부터)
export const RAID_ENTRIES: RankedGroup[] = RAID_GROUPS.flatMap((group) =>
  group.entries.map((entry) => ({ group, entry })),
);

// 레이드 전 관문 클리어 골드 합 (더보기 비용 제외)
export function raidGold(entry: RaidTableEntry): GoldSplit {
  const total = entry.gates.reduce((s, g) => s + g.gold, 0);
  const bound = entry.gates.reduce((s, g) => s + g.boundGold, 0);
  return { free: total - bound, bound, total };
}

// ─── 전투력 기준 ───
// 2부부터 레이드 입장 기준은 아이템 레벨이 아니라 전투력이다(rewardTable 의 power).

const powerOf = (e: RaidTableEntry) => e.power ?? 0;

// 추천 순서 — 거래 가능(유통) 골드 우선, 같으면 총액. 그래도 같으면 표 순서(벨가르딘 · 세르카 · 성당)대로 고른다
const byGold = (a: RaidTableEntry, b: RaidTableEntry) => {
  const ga = raidGold(a);
  const gb = raidGold(b);
  return gb.free - ga.free || gb.total - ga.total;
};

// 그 전투력으로 골드를 받을 추천 레이드 — 레이드(그룹)마다 갈 수 있는 것 중 가장 좋은 한 줄, 그중 상위 2개
// mode '파티': 유통 골드가 나오는 파티 줄을 먼저 집고, 파티로 못 가는 구간만 동료(노말)로 채운다
// mode '동료': 동료 모드로 갈 수 있는 줄만 본다(전액 귀속)
export function pickByPower(power: number, mode: '파티' | '동료' = '파티'): RaidTableEntry[] {
  return RAID_GROUPS.flatMap((group) => {
    const best = group.entries
      .filter((e) => power >= powerOf(e) && (mode === '파티' || e.mode.includes('동료')))
      .sort(byGold)[0];
    return best ? [best] : [];
  }).sort(byGold).slice(0, GOLD_RAID_LIMIT)
    // 고른 둘을 늘어놓을 때는 골드가 같으면 입장 전투력이 높은 쪽을 앞에 둔다
    .sort((a, b) => byGold(a, b) || powerOf(b) - powerOf(a));
}

// 캐릭터 한 명이 주간 골드를 받는 레이드 칸 수
export const GOLD_RAID_SLOTS = GOLD_RAID_LIMIT;

export const sumGold = (entries: RaidTableEntry[]): GoldSplit =>
  entries.reduce((s, e) => {
    const g = raidGold(e);
    return { free: s.free + g.free, bound: s.bound + g.bound, total: s.total + g.total };
  }, { free: 0, bound: 0, total: 0 });

// 전투력 구간별 추천 레이드 — 입장 전투력마다 끊고, 추천이 같은 이웃 구간은 합친다. 높은 구간부터
export type PowerBracket = { min: number; max: number | null; picks: RaidTableEntry[] };
export const POWER_BRACKETS: PowerBracket[] = (() => {
  const cuts = [...new Set(RAID_ENTRIES.map((r) => powerOf(r.entry)))].sort((x, y) => x - y);
  const out: PowerBracket[] = [];
  cuts.forEach((min, i) => {
    const picks = pickByPower(min);
    const max = i + 1 < cuts.length ? cuts[i + 1] - 1 : null;
    const prev = out[out.length - 1];
    if (prev && prev.picks.length === picks.length && prev.picks.every((e, k) => e.name === picks[k].name)) prev.max = max;
    else out.push({ min, max, picks });
  });
  return out.reverse();
})();

// 난이도별 클리어 골드 표 — 파티 모드 줄과 노말(동료 전용), 입장 전투력 높은 순
const DIFFICULTY_ORDER = ['나이트메어', '마스터', '하드', '노말'];
export const GOLD_BY_DIFFICULTY: { difficulty: string; rows: RaidTableEntry[] }[] = DIFFICULTY_ORDER.map((difficulty) => ({
  difficulty,
  rows: RAID_ENTRIES.map((r) => r.entry)
    .filter((e) => e.difficulty === difficulty)
    .sort((x, y) => powerOf(y) - powerOf(x)),
})).filter((sec) => sec.rows.length > 0);

// 더보기 비용 정산 — 귀속에서 먼저 빠지고, 모자라면 유통에서 빠진다
export function settleMoreCost(gold: GoldSplit, moreCost: number): GoldSplit {
  const remain = gold.bound - moreCost;
  const bound = Math.max(remain, 0);
  const free = gold.free + Math.min(remain, 0);
  return { free, bound, total: free + bound };
}
