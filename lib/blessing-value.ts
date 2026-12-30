// ─── 아제나의 축복 가치 계산 (2부, 2026-12-23 구성) ───
// 아르케의 축복도 같은 식으로 낸다(2026-12-29) — 추가 의뢰는 원정대 하루 1회(캐릭터마다가 아니다), 황금 나침반 원정대 보상 강화 4회.
// 패키지 효율 안의 한 페이지(/package/azena-blessing)가 쓴다. 유저 등록 글이 아니라 코드에 박아 둔 고정 계산이라 DB 를 쓰지 않는다.
// 수량 · 확률: 공식 확률 정보 공개(모험가 의뢰 · 기간제 서비스) + 상점 안내문 — docs/probability-2026-12-23/README.md
//
// 값을 매기는 규칙
// · 거래소 시세가 있는 것(생명의 파괴석 · 수호석, 보구 · 장신구 마력핵, 유물 각인서)은 시세 그대로. 귀속이어도 시세로 친다.
// · 조율석 = 인게임 보상 표 수량(1 ~ 9단계) × 교환 환산가(파괴석 · 수호석 1,000개 값 — lib/tune-stone-value.ts).
//   교환은 주간 횟수가 막힌 한 방향이라 실제 가치보다 높게 잡힐 수 있다 — 기본은 0골드(QUEST_DEFAULT_OFF), 체크를 켜면 이 값으로 넣는다.
// · 젬 = 인게임 보상 표 수량 × 영웅 젬 시세 (영웅 = 6종 평균, 영웅 선택 = 최고가). 1 ~ 2단계는 등급 랜덤이라 가치 모름.
// · 카드 팩은 전부 0골드(확정).
// · 값을 모르는 것은 화면에 '가치 모름', 계산에서는 0골드 — 장비 · 각인 비법서, 1 ~ 2단계의 젬(등급 랜덤).
// · 황금 나침반 보상 강화 = 강화로 늘어나는 몫만 (아래 compassGain). 스페셜 등급은 기본 30% · 강화 50% 로 넣는다
//   (공식 게임 가이드 '황금 나침반' 2026-12-23: 노멀 70% · 스페셜 30%, 보상 강화 시 50% · 50%).
// · 전용 버프는 계산하지 않는다.

import { HELL_GRADES, ENGRAVING_IDS, HERO_GEM_IDS, CELESTIAL_TICKET_PRICE, calcEngravingExpectedValue, calcFixedHeroGemBoxUnit } from '@/lib/hell-reward-calc';
import { gemGold } from '@/lib/radiance-gem';
import { tuneStoneValue } from '@/lib/tune-stone-value';
import { QUEST_REWARDS } from '@/lib/weekly-rewards';
import { RECIPES, craftProfit, type Recipe } from '@/lib/life-craft';

export const BLESSING_DAYS = 28;
export const BLESSING_WEEKS = 4;
export const AZENA_BLESSING_PRICE_WON = 7700;
/** 계산에 넣지 않은 혜택 — 상세 페이지 아래에 그대로 적는다 */
export const AZENA_EXCLUDED: string[] = [];
// 전용 버프(힘 · 민첩 · 지능 6,000 등) — 요리 효과 자리를 차지하므로 [일품] 명인의 허브 스테이크 정식을 아끼는 값으로 친다.
// 시세를 수집하지 않는 아이템이라 고정가 — 2026-12-28 거래소 최저가 800골드(10개 묶음) → 1개 80골드. 개수는 주 4개(레이드 주 2회 × 1회에 2개).
export const AZENA_BUFF_STEAK_GOLD = 80;
export const AZENA_BUFF_STEAK_PER_WEEK = 4;
/** 효율 옆에 붙이는 상태 글 — 아제나 · 아르케 모두 효율을 보여 주되 '검토 중' (아르케는 2026-12-29 부터 효율 표시) */
export const AZENA_REVIEW_TEXT = '검토 중';
export const ARKE_PENDING_TEXT = '검토 중';
/** 아르케의 축복 계산 페이지 주소 — /package/arke-blessing (아제나처럼 코드에 박아 둔 페이지) */
export const ARKE_POST_ID = 'arke-blessing';
export const ARKE_BLESSING_PRICE_WON = 19800;
// 모험가 의뢰 무료 갱신 — 매일 3회(공식 패치 노트 2026-12-23), 1회 = 블루 크리스탈 20개 값(2026-12-30 사용자 확인)
export const ARKE_REFRESH_PER_DAY = 3;
export const ARKE_REFRESH_BC = 20;
// 영지 제작 — 제작 칸 3 → 4칸(칸마다 하루 10회 → 하루 30회 → 40회), 제작 비용 감소 최대 15% → 19%(설치물 · 의상 추가 슬롯).
// 가장 많이 남는 제작법을 하루치 다 돌려 거래소에 판다고 보고(결정은 사서, 판매 수수료 5%), 아르케가 있을 때와 없을 때의 차이만 넣는다 (2026-12-30)
// 하루에 두 바퀴 돌릴 수도 있다(시간상 가능) — rounds 로 고른다. 기본은 한 바퀴
export const ARKE_CRAFTS_PER_DAY = { base: 30, blessed: 40 };
export const ARKE_CRAFT_ROUNDS_MAX = 2;
/** 기간제 자동 연장 할인 — 로스트아크 샵에서 자동 연장으로 사면 10% 싸다. 상세 페이지에서 켜면 가격에 반영한다 */
export const BLESSING_AUTO_RENEW_DISCOUNT = 0.1;
export const blessingPrice = (priceWon: number, autoRenew?: boolean) => (autoRenew ? priceWon * (1 - BLESSING_AUTO_RENEW_DISCOUNT) : priceWon);
export const ARKE_CRAFT_FEE_REDUCTION = { base: 15, blessed: 19 };
export const ARKE_EXCLUDED = ['동료 원정대 · 비프로스트 슬롯', '원정대 경험치'];

/** 보상 단계 1 ~ 9 와 그 단계가 시작되는 전투력 */
export const BLESSING_GRADES = HELL_GRADES;

// 거래소 아이템 id
const ID = { destruction: '66420011', guardian: '66420012', accCore: '66420001', relicCore: '66420003' } as const;
// 모험가 의뢰 보상 키 → 시세를 볼 아이템 id (없는 키는 0골드)
const QUEST_PRICE_ID: Record<string, string> = {
  destruction: ID.destruction, guardian: ID.guardian, accCore: ID.accCore, relicCore: ID.relicCore,
};
// 조율석 보상 키 → 조율석 이름 (교환 환산가 조회용)
const QUEST_TUNE_NAME: Record<string, string> = {
  tuneWeaponRelic: '고대 무기 조율석', tuneRelic: '고대 보구 조율석', tuneArmor: '고대 방어구 조율석', tuneArmorAcc: '고대 장신구 조율석',
};
// 젬 — 3 ~ 6단계 영웅(종류 랜덤) = 영웅 젬 6종 평균가, 7 ~ 9단계 영웅 선택 = 최고가. 1 ~ 2단계(등급 랜덤 3 · 5개)는 값을 모른다
const QUEST_GEM: Record<number, { pick: 'random' | 'select'; count: number }> = {
  3: { pick: 'random', count: 1 }, 4: { pick: 'random', count: 1 }, 5: { pick: 'random', count: 2 },
  6: { pick: 'random', count: 2 }, 7: { pick: 'select', count: 1 }, 8: { pick: 'select', count: 2 }, 9: { pick: 'select', count: 3 },
};
// 등장 확률(%) — 12종 각 8%, 장비 · 장신구 16칸 합 4%. QUEST_REWARDS 의 조율석 4종은 각각 8%
const QUEST_RATE = (key: string): number => (key === 'gear' ? 4 : 8);

export type QuestRewardValue = {
  key: string;
  label: string;
  image: string;
  gold?: boolean;
  rate: number;          // 등장 확률 %
  amountText: string;    // '580' · '희귀~전설 3개' · '-'
  value: number;         // 1회 가치 (골드)
  known: boolean;        // 값을 매긴 보상인지 (false = '가치 모름' — 계산에서는 0골드)
};

/** 모험가 의뢰 1회 보상의 단계별 가치 — 보상표(QUEST_REWARDS) 순서 그대로 */
export function getQuestRewardValues(grade: number, prices: Record<string, number>): QuestRewardValue[] {
  return QUEST_REWARDS.map((r) => {
    const amount = r.amounts[grade];
    const priceId = QUEST_PRICE_ID[r.key];
    const tuneName = QUEST_TUNE_NAME[r.key];
    let value = 0;
    let known = false;
    if (r.gold && amount != null) { value = amount; known = true; }
    else if (priceId && amount != null) { value = amount * (prices[priceId] || 0); known = true; }
    else if (r.key === 'cardPack') { known = true; } // 카드 팩은 '가치 모름'이 아니라 0골드로 확정
    else if (tuneName && amount != null) { value = amount * tuneStoneValue(tuneName, prices); known = true; }
    else if (r.key === 'gem' && QUEST_GEM[grade]) {
      const gemPrices = HERO_GEM_IDS.map((id) => prices[id] || 0).filter((v) => v > 0);
      if (gemPrices.length > 0) {
        const g = QUEST_GEM[grade];
        const unit = g.pick === 'select' ? Math.max(...gemPrices) : gemPrices.reduce((a, b) => a + b, 0) / gemPrices.length;
        value = unit * g.count;
        known = true;
      }
    }
    return {
      key: r.key, label: r.label, image: r.image, gold: r.gold,
      rate: QUEST_RATE(r.key),
      amountText: r.texts?.[grade] ?? (amount != null ? amount.toLocaleString('ko-KR') : '-'),
      value, known,
    };
  });
}

/** 의뢰 1회 기댓값 — 등장 확률대로 받는다고 본 단순 평균 */
export const questExpectedValue = (rows: QuestRewardValue[]): number =>
  rows.reduce((sum, r) => sum + r.value * (r.rate / 100), 0);

/** 처음에 체크를 꺼 두는 보상(0골드) — 조율석 4종. 거래가 안 되고 교환 환산가는 낼 수 있는 가장 비싼 값이라
 *  기본 효율에서는 빼고, 보는 사람이 체크를 켜면 교환 환산가로 넣는다 (2026-12-28 결정, 2026-12-30 다시 확인).
 *  아르케의 축복이 깃든 상자에 든 조율석도 이 체크를 같이 따른다(ARKE_DAILY_BOX 의 questKey) */
export const QUEST_DEFAULT_OFF: Record<string, boolean> = { tuneWeaponRelic: true, tuneRelic: true, tuneArmor: true, tuneArmorAcc: true };
/** 기본 기준(조율석 0골드)의 의뢰 1회 기댓값 — 목록 타일처럼 체크를 바꿀 수 없는 곳이 쓴다 */
export const questDefaultExpectedValue = (grade: number, prices: Record<string, number>): number =>
  questExpectedValue(getQuestRewardValues(grade, prices).filter((r) => !QUEST_DEFAULT_OFF[r.key]));

// ─── 아제나: 축복의 편린 (캐릭터 단위 의뢰에서 15%) ───
export const FRAGMENT_RATE = 0.15;
export const FRAGMENT_GOLD: { gold: number; p: number }[] = [
  { gold: 10000, p: 40 }, { gold: 20000, p: 25 }, { gold: 50000, p: 9.6 },
  { gold: 100000, p: 3 }, { gold: 200000, p: 1.6 }, { gold: 300000, p: 0.8 },
];
export const FRAGMENT_ENGRAVING_RANDOM_P = 4.5; // 축복의 유물 각인서 주머니 (랜덤)
export const FRAGMENT_ENGRAVING_SELECT_P = 0.5; // 축복의 유물 각인서 주머니 (선택)
// 전설 카드 팩류 15% 는 0골드
export const FRAGMENT_CARD_PACK_P = 15;

/** 편린 1개를 열었을 때 나오는 것 — 상세 페이지의 편린 표. value = 그 보상 1개의 가치, ev = value × 확률 */
export type FragmentOutcome = { key: string; name: string; icon: string; p: number; value: number; ev: number };
export function getFragmentOutcomes(prices: Record<string, number>): FragmentOutcome[] {
  const engravingAvg = calcEngravingExpectedValue(prices);
  const engravingMax = Math.max(0, ...ENGRAVING_IDS.map((id) => prices[id] || 0));
  const list: Omit<FragmentOutcome, 'ev'>[] = [
    ...FRAGMENT_GOLD.map((r) => ({ key: `gold-${r.gold}`, name: `${r.gold.toLocaleString('ko-KR')} 골드`, icon: '/gold.webp', p: r.p, value: r.gold })),
    { key: 'engraving-random', name: '유물 각인서 주머니 (랜덤)', icon: '/engraving-box.webp', p: FRAGMENT_ENGRAVING_RANDOM_P, value: engravingAvg },
    { key: 'engraving-select', name: '유물 각인서 주머니 (선택)', icon: '/engraving-box.webp', p: FRAGMENT_ENGRAVING_SELECT_P, value: engravingMax },
    { key: 'card', name: '전설 카드 팩', icon: '/legendary-cardpack.webp', p: FRAGMENT_CARD_PACK_P, value: 0 },
  ];
  return list.map((o) => ({ ...o, ev: o.value * (o.p / 100) }));
}

// ─── 아제나: 엔드 콘텐츠 1관문 클리어 보너스 (아제나의 축복이 깃든 랜덤 상자 III, 주 2회) ───
export const AZENA_BOX_PER_WEEK = 2;
export const AZENA_BOX_MATS: { p: number; destruction: number; guardian: number }[] = [
  { p: 56, destruction: 150, guardian: 450 },
  { p: 16, destruction: 300, guardian: 900 },
  { p: 8, destruction: 600, guardian: 1800 },
];
export const AZENA_BOX_GOLD: { p: number; gold: number }[] = [{ p: 18, gold: 3000 }, { p: 2, gold: 6000 }];

/** 클리어 랜덤 상자 1개를 열었을 때 나오는 것 — 상세 페이지의 상자 표 (모양은 편린 표와 같다) */
export function getAzenaBoxOutcomes(prices: Record<string, number>): FragmentOutcome[] {
  const pDes = prices[ID.destruction] || 0;
  const pGua = prices[ID.guardian] || 0;
  const list: Omit<FragmentOutcome, 'ev'>[] = [
    ...AZENA_BOX_MATS.map((r) => ({
      key: `mat-${r.destruction}`, name: `파괴석 ${r.destruction.toLocaleString('ko-KR')} + 수호석 ${r.guardian.toLocaleString('ko-KR')}`,
      icon: '/growth/life_destruction.png', p: r.p, value: r.destruction * pDes + r.guardian * pGua,
    })),
    ...AZENA_BOX_GOLD.map((r) => ({ key: `gold-${r.gold}`, name: `${r.gold.toLocaleString('ko-KR')} 골드`, icon: '/gold.webp', p: r.p, value: r.gold })),
  ];
  return list.map((o) => ({ ...o, ev: o.value * (o.p / 100) }));
}

// ─── 아제나: 일일 접속 보상 (아제나의 축복이 깃든 선택 상자 III, 매일 1개) ───
// 2026-12-23 패치 노트: 환희의 전설 ~ 희귀 카드 팩 1 / 루멘테르 융화 재료 10 / 재련 보조 재료 선택 상자(위대한 불씨 3 또는 위대한 바늘 9) 중 택 1.
// 기본은 시세가 가장 높은 것. 상세 페이지에서 보는 사람이 다른 것을 고를 수 있다. 카드 팩은 0골드.
export const AZENA_DAILY_BOX: { id: string; name: string; amount: number; icon: string }[] = [
  { id: '66420015', name: '루멘테르 융화 재료', amount: 10, icon: '/growth/fusion.png' },
  { id: '66420013', name: '위대한 불씨', amount: 3, icon: '/growth/great_ember.png' },
  { id: '66420014', name: '위대한 바늘', amount: 9, icon: '/growth/great_needle.png' },
  { id: 'card', name: '전설 ~ 희귀 카드 팩', amount: 1, icon: '/cardpack-legendary.webp' },
];
/** 상자 그림 — 구성 카드에 쓴다(고른 내용물은 카드 안의 고르는 칸에 보인다) */
export const AZENA_BOX_ICON = '/azena-box-art.webp';
export type AzenaDailyOption = { id: string; name: string; amount: number; icon: string; gold: number; off?: boolean };
/** 일일 선택 상자 선택지 — 가치 높은 순 */
export const getAzenaDailyOptions = (prices: Record<string, number>): AzenaDailyOption[] =>
  AZENA_DAILY_BOX.map((o) => ({ ...o, gold: (prices[o.id] || 0) * o.amount })).sort((a, b) => b.gold - a.gold);

// ─── 아르케: 일일 우편 보상 (아르케의 축복이 깃든 상자, 매일 1개) ───
// 2026-12-30 인게임 상자 구성(사용자 캡쳐): 7종 중 택 1. 조율석은 교환 환산가(lib/tune-stone-value.ts)로 값을 매긴다.
// 기본은 가치가 가장 높은 것. 상세 페이지에서 보는 사람이 다른 것을 고를 수 있다.
// questKey = 같은 조율석의 의뢰 보상 키 — 의뢰 보상에서 그 조율석을 빼면(기본이 빼 둔 상태) 상자에서도 0골드로 빠진다
export const ARKE_DAILY_BOX: { id: string; name: string; amount: number; icon: string; questKey?: string }[] = [
  { id: '66420015', name: '루멘테르 융화 재료', amount: 10, icon: '/growth/fusion.png' },
  { id: ID.relicCore, name: '보구 마력핵', amount: 3, icon: '/growth/core_relic.png' },
  { id: ID.accCore, name: '장신구 마력핵', amount: 9, icon: '/growth/core_acc.png' },
  { id: 'tune-weapon', name: '고대 무기 조율석', amount: 1, icon: '/growth/tune_weapon.png', questKey: 'tuneWeaponRelic' },
  { id: 'tune-armor', name: '고대 방어구 조율석', amount: 3, icon: '/growth/tune_blue.png', questKey: 'tuneArmor' },
  { id: 'tune-relic', name: '고대 보구 조율석', amount: 1, icon: '/growth/tune_purple.png', questKey: 'tuneRelic' },
  { id: 'tune-acc', name: '고대 장신구 조율석', amount: 3, icon: '/growth/tune_acc.png', questKey: 'tuneArmorAcc' },
];
/** 상자 그림 — 구성 카드에 쓴다(고른 내용물은 카드 안의 고르는 칸에 보인다). 고대 등급 바탕색을 깔아 둔 그림 */
export const ARKE_BOX_ICON = '/arke-box-art.webp';
/** 아르케 일일 상자 선택지 — 가치 높은 순. off = 의뢰 보상에서 뺀 보상 키(없으면 기본: 조율석 4종). 빠진 조율석은 off 표시 + 0골드 */
export const getArkeDailyOptions = (prices: Record<string, number>, off: Record<string, boolean> = QUEST_DEFAULT_OFF): AzenaDailyOption[] =>
  ARKE_DAILY_BOX.map(({ questKey, ...o }) => {
    if (questKey && off[questKey]) return { ...o, gold: 0, off: true };
    return { ...o, gold: (questKey ? tuneStoneValue(o.name, prices) : prices[o.id] || 0) * o.amount };
  }).sort((a, b) => b.gold - a.gold);

// ─── 황금 나침반 보상 강화 (축복 구매 시 4회, 보상 확인 때마다 1회 차감) ───
// 2026-12-23 패치 노트: 매주 쌓인 보상 슬롯(캐릭터 최대 6 · 원정대 최대 4)을 열면 슬롯마다 종류가 확률로 정해지고 그중 1종을 골라 받는다.
// 강화: 슬롯 2개 추가 + 고를 수 있는 개수 1개 추가 + 스페셜 등급 확률 30% → 50%.
// 슬롯마다 등급(노말 / 스페셜)이 따로 정해지고, 같은 등급 슬롯끼리는 종류가 겹치지 않는다(패치 노트) —
// 등급별로 종류를 확률 비례로 하나씩 뽑되 뽑힌 종류는 빼고 다시 뽑는다고 보고 정확히 센다(2026-12-30, 그전에는 슬롯을 독립으로 본 근사).
// 원정대 보상은 종류가 6가지뿐이라 겹치지 않는 효과가 크다(강화 6칸이면 같은 등급에서 값 있는 종류가 훨씬 자주 보인다).
// 노말과 스페셜은 서로 다른 칸이라 같은 종류가 등급만 달리 둘 나올 수 있고, 둘 다 고를 수 있다고 본다.
const COMPASS_WEEKS = 4;
/** 스페셜 등급이 나올 확률 — 기본 / 보상 강화(축복) */
export const COMPASS_SPECIAL_RATE = 0.3;
export const COMPASS_SPECIAL_RATE_BLESSED = 0.5;
/** 한 주에 쌓을 수 있는 보상 칸 — 캐릭터 600XP / 원정대 400XP 를 다 채웠을 때. 강화하면 2칸 더 */
export const COMPASS_SLOTS_CHARACTER = 6;
export const COMPASS_SLOTS_ROSTER = 4;
export const COMPASS_BLESSED_USES = COMPASS_WEEKS;
// 값 있는 종류(노말 값 · 스페셜 값)와, 값 없는 종류 묶음(확률 w 짜리가 count 가지)
type CompassPair = { p: number; normal: number; special: number };
type CompassFiller = { w: number; count: number };
// 한 등급의 칸 n개를 겹치지 않게 뽑았을 때, 값 있는 종류 중 어느 것들이 나왔는지(비트마스크)의 확률
function compassDrawDist(valued: CompassPair[], fillers: CompassFiller[], n: number): Map<number, number> {
  // 상태 = 값 있는 종류 마스크 + 묶음별로 이미 뽑은 개수
  type State = { mask: number; used: number[]; prob: number };
  let states = new Map<string, State>([['0', { mask: 0, used: fillers.map(() => 0), prob: 1 }]]);
  for (let step = 0; step < n; step++) {
    const next = new Map<string, State>();
    const add = (mask: number, used: number[], prob: number) => {
      const key = `${mask}|${used.join(',')}`;
      const cur = next.get(key);
      if (cur) cur.prob += prob; else next.set(key, { mask, used, prob });
    };
    for (const st of states.values()) {
      const rem = valued.reduce((a, k, i) => a + (st.mask & (1 << i) ? 0 : k.p), 0)
        + fillers.reduce((a, f, i) => a + (f.count - st.used[i]) * f.w, 0);
      if (rem <= 1e-12) { add(st.mask, st.used, st.prob); continue; } // 뽑을 종류가 더 없다
      valued.forEach((k, i) => {
        if (!(st.mask & (1 << i)) && k.p > 0) add(st.mask | (1 << i), st.used, st.prob * (k.p / rem));
      });
      fillers.forEach((f, i) => {
        const left = f.count - st.used[i];
        if (left > 0 && f.w > 0) add(st.mask, st.used.map((u, j) => (j === i ? u + 1 : u)), st.prob * ((left * f.w) / rem));
      });
    }
    states = next;
  }
  const dist = new Map<number, number>();
  for (const st of states.values()) dist.set(st.mask, (dist.get(st.mask) ?? 0) + st.prob);
  return dist;
}
// 나침반 1회 기댓값 — 칸 slots 개, 스페셜 확률 s, 가장 비싼 picks 개를 고른다
function compassBestEV(valued: CompassPair[], fillers: CompassFiller[], slots: number, s: number, picks: number): number {
  let ev = 0;
  let comb = 1; // slots C nS
  for (let nS = 0; nS <= slots; nS++) {
    if (nS > 0) comb = (comb * (slots - nS + 1)) / nS;
    const pGrade = comb * Math.pow(s, nS) * Math.pow(1 - s, slots - nS);
    if (pGrade > 0) {
      const distN = compassDrawDist(valued, fillers, slots - nS);
      const distS = compassDrawDist(valued, fillers, nS);
      for (const [maskN, pN] of distN) {
        for (const [maskS, pS] of distS) {
          const values: number[] = [];
          valued.forEach((k, i) => {
            if (maskN & (1 << i)) values.push(k.normal);
            if (maskS & (1 << i)) values.push(k.special);
          });
          const best = values.sort((a, b) => b - a).slice(0, picks).reduce((a, b) => a + b, 0);
          ev += pGrade * pN * pS * best;
        }
      }
    }
  }
  return ev;
}
// 캐릭터 보상의 장비 · 장신구 — 표에는 두 줄(각 40%)로 묶어 보여 주지만 실제 종류는 14가지다(공식 확률 공개 3-1):
// 장비 8부위 · 인장 · 성물 · 목걸이 · 팔찌 각 5%(12가지), 귀걸이 · 반지 각 10%(2가지)
const COMPASS_CHAR_FILLERS: CompassFiller[] = [{ w: 0.05, count: 12 }, { w: 0.1, count: 2 }];

// 캐릭터 보상(노말 수량, 스페셜은 2배 · 젬만 따로) — 귀속 골드 · 젬 · 보구 마력핵 · 장신구 마력핵 각 5%. 장비 · 장신구 80% 는 0골드
const COMPASS_CHAR = {
  gold: [15000, 16500, 19500, 24000, 31500, 36000, 40500, 45000, 52500],
  relicCore: [6, 7, 8, 10, 13, 14, 16, 18, 21],
  accCore: [18, 21, 24, 30, 39, 42, 48, 54, 63],
  gem: [['random', 2], ['random', 2], ['random', 3], ['random', 3], ['random', 4], ['random', 4], ['select', 1], ['select', 2], ['select', 3]] as ['random' | 'select', number][],
  // 스페셜 젬 — 9단계는 고정형 영웅 젬 선택 상자 2개
  gemSpecial: [['random', 4], ['random', 5], ['random', 6], ['select', 3], ['select', 4], ['select', 5], ['select', 6], ['select', 7], ['fixed', 2]] as ['random' | 'select' | 'fixed', number][],
};
// 원정대 보상(노말 수량, 스페셜은 2배) — 6종 각 1/6. 유물 각인서 랜덤 주머니 1개 · 루멘테르 융화 재료 · 1레벨 광휘의 보석에 값을 매긴다
// (카드 팩 0골드 확정 · 비법서 · 실링 0골드). 보석은 lib/radiance-gem 환산 — 월드보스 · 가디언 프론티어와 같은 값
const COMPASS_EXP_FUSION = [40, 44, 52, 64, 84, 96, 108, 120, 140];
const COMPASS_EXP_GEM = [35, 39, 42, 46, 49, 53, 56, 60, 63];
const FUSION_ID = '66420015';

function heroGemUnit(prices: Record<string, number>, pick: 'random' | 'select'): number {
  const list = HERO_GEM_IDS.map((id) => prices[id] || 0).filter((v) => v > 0);
  if (list.length === 0) return 0;
  return pick === 'select' ? Math.max(...list) : list.reduce((a, b) => a + b, 0) / list.length;
}

/** 황금 나침반 보상 한 종류 — p = 칸 하나가 이 종류일 확률(%), 노말 / 스페셜의 수량 글과 가치. known = 값을 매긴 보상인지 */
export type CompassReward = { key: string; name: string; icon: string; p: number; normalText: string; specialText: string; normal: number; special: number; known: boolean;
  /** 받는 개수(노말 / 스페셜) — 숙제 체크의 주간 수급량에 쌓는 수. 골드는 골드 금액 */
  normalQty: number; specialQty: number };
const GEM_PICK_TEXT = { random: '영웅 랜덤', select: '영웅 선택', fixed: '고정형 영웅' } as const;
const n0 = (v: number) => v.toLocaleString('ko-KR');
const cardQty = (text: string) => Number(text.replace(/[^0-9]/g, '')) || 0;
const man = (v: number) => `${v / 10000}만`;
// 원정대 보상 — 값을 매기지 않는 것들의 수량(노말 / 스페셜)
const COMPASS_EXP_RECIPE = [6, 7, 7, 8, 8, 9, 10, 10, 11];
const COMPASS_EXP_SHILLING: [number, number][] = [[160, 320], [170, 350], [190, 380], [200, 410], [220, 440], [240, 480], [250, 510], [270, 540], [280, 570]];
const COMPASS_EXP_CARD: [string, string][] = [
  ['희귀~전설 10', '영웅~전설 5'], ['희귀~전설 10', '영웅~전설 6'], ['영웅~전설 5', '영웅~전설 7'], ['영웅~전설 6', '전설 랜덤 2'], ['영웅~전설 7', '전설 랜덤 2'],
  ['영웅~전설 8', '전설 랜덤 3'], ['전설 랜덤 2', '전설 랜덤 3'], ['전설 랜덤 2', '전설 랜덤 4'], ['전설 랜덤 2', '전설 랜덤 4'],
];

/** 황금 나침반 보상 표 — part: 캐릭터 보상(아제나가 강화) / 원정대 보상(아르케가 강화). 공식 확률 공개 2026-12-23 */
export function getCompassRewards(part: 'character' | 'roster', grade: number, prices: Record<string, number>, goldPerWon: number): CompassReward[] {
  const gi = Math.max(0, Math.min(8, grade - 1));
  if (part === 'character') {
    const [gemPick, gemCount] = COMPASS_CHAR.gem[gi];
    const [spPick, spCount] = COMPASS_CHAR.gemSpecial[gi];
    const spUnit = spPick === 'fixed' ? calcFixedHeroGemBoxUnit(prices, goldPerWon * 2750) : heroGemUnit(prices, spPick);
    const gold = COMPASS_CHAR.gold[gi], rc = COMPASS_CHAR.relicCore[gi], ac = COMPASS_CHAR.accCore[gi];
    return [
      { key: 'gold', name: '귀속 골드', icon: '/gold.webp', p: 5, normalText: n0(gold), specialText: n0(gold * 2), normal: gold, special: gold * 2, known: true, normalQty: gold, specialQty: gold * 2 },
      { key: 'gem', name: '젬', icon: '/gem-hero.webp', p: 5, normalText: `${GEM_PICK_TEXT[gemPick]} ${gemCount}`, specialText: `${GEM_PICK_TEXT[spPick]} ${spCount}`, normal: gemCount * heroGemUnit(prices, gemPick), special: spCount * spUnit, known: true, normalQty: gemCount, specialQty: spCount },
      { key: 'relicCore', name: '보구 마력핵', icon: '/growth/core_relic.png', p: 5, normalText: n0(rc), specialText: n0(rc * 2), normal: rc * (prices[ID.relicCore] || 0), special: rc * 2 * (prices[ID.relicCore] || 0), known: true, normalQty: rc, specialQty: rc * 2 },
      { key: 'accCore', name: '장신구 마력핵', icon: '/growth/core_acc.png', p: 5, normalText: n0(ac), specialText: n0(ac * 2), normal: ac * (prices[ID.accCore] || 0), special: ac * 2 * (prices[ID.accCore] || 0), known: true, normalQty: ac, specialQty: ac * 2 },
      { key: 'gear', name: '장비 8부위', icon: '/growth/weapon.png', p: 40, normalText: '1', specialText: '2', normal: 0, special: 0, known: false, normalQty: 1, specialQty: 2 },
      { key: 'acc', name: '장신구 · 인장 · 성물', icon: '/growth/necklace.png', p: 40, normalText: '1', specialText: '2', normal: 0, special: 0, known: false, normalQty: 1, specialQty: 2 },
    ];
  }
  const engraving = calcEngravingExpectedValue(prices);
  const fusion = COMPASS_EXP_FUSION[gi], gem = COMPASS_EXP_GEM[gi], recipe = COMPASS_EXP_RECIPE[gi];
  const P = 100 / 6;
  return [
    { key: 'engraving', name: '유물 각인서 랜덤 주머니', icon: '/engraving-box.webp', p: P, normalText: '1', specialText: '2', normal: engraving, special: engraving * 2, known: true, normalQty: 1, specialQty: 2 },
    { key: 'fusion', name: '루멘테르 융화 재료', icon: '/growth/fusion.png', p: P, normalText: n0(fusion), specialText: n0(fusion * 2), normal: fusion * (prices[FUSION_ID] || 0), special: fusion * 2 * (prices[FUSION_ID] || 0), known: true, normalQty: fusion, specialQty: fusion * 2 },
    { key: 'radiance', name: '1레벨 광휘의 보석', icon: '/gem-radiance-7.png', p: P, normalText: n0(gem), specialText: n0(gem * 2), normal: gemGold(gem, prices), special: gemGold(gem * 2, prices), known: true, normalQty: gem, specialQty: gem * 2 },
    // 카드 팩 · 실링은 0골드로 확정, 각인 비법서는 값을 모른다
    { key: 'card', name: '카드 팩', icon: '/cardpack-legendary.webp', p: P, normalText: COMPASS_EXP_CARD[gi][0], specialText: COMPASS_EXP_CARD[gi][1], normal: 0, special: 0, known: true, normalQty: cardQty(COMPASS_EXP_CARD[gi][0]), specialQty: cardQty(COMPASS_EXP_CARD[gi][1]) },
    { key: 'shilling', name: '실링', icon: '/shilling.webp', p: P, normalText: man(COMPASS_EXP_SHILLING[gi][0] * 10000), specialText: man(COMPASS_EXP_SHILLING[gi][1] * 10000), normal: 0, special: 0, known: true, normalQty: COMPASS_EXP_SHILLING[gi][0] * 10000, specialQty: COMPASS_EXP_SHILLING[gi][1] * 10000 },
    { key: 'recipe', name: '각인 비법서', icon: '/growth/engraving_recipe.png', p: P, normalText: n0(recipe), specialText: n0(recipe * 2), normal: 0, special: 0, known: false, normalQty: recipe, specialQty: recipe * 2 },
  ];
}

/** 나침반 1회 기댓값 — base = 강화 없이(칸 6 · 4, 1개 선택, 스페셜 30%), blessed = 강화(칸 +2, 2개 선택, 스페셜 50%), gain = 그 차이 */
export type CompassValue = { slots: number; base: number; blessed: number; gain: number };
export function getCompassValue(part: 'character' | 'roster', grade: number, prices: Record<string, number>, goldPerWon: number): CompassValue {
  // 값 있는 종류만 하나씩 따로 세고, 값 없는 종류는 확률만 같은 묶음으로 둔다 (장비 · 장신구 두 줄은 COMPASS_CHAR_FILLERS 로 대신한다)
  const rewards = getCompassRewards(part, grade, prices, goldPerWon).filter((r) => r.key !== 'gear' && r.key !== 'acc');
  const valued: CompassPair[] = rewards.filter((r) => r.normal > 0 || r.special > 0).map((r) => ({ p: r.p / 100, normal: r.normal, special: r.special }));
  const fillers: CompassFiller[] = [
    ...(part === 'character' ? COMPASS_CHAR_FILLERS : []),
    ...rewards.filter((r) => !(r.normal > 0 || r.special > 0)).map((r) => ({ w: r.p / 100, count: 1 })),
  ];
  const slots = part === 'character' ? COMPASS_SLOTS_CHARACTER : COMPASS_SLOTS_ROSTER;
  const base = compassBestEV(valued, fillers, slots, COMPASS_SPECIAL_RATE, 1);
  const blessed = compassBestEV(valued, fillers, slots + 2, COMPASS_SPECIAL_RATE_BLESSED, 2);
  return { slots, base, blessed, gain: blessed - base };
}

// 도약의 정수 — 블루 크리스탈 10개 값 (패키지 효율과 같은 환산: 블크 1 = 27.5원)
export const LEAP_ESSENCE_BC = 10;
/** 블루 크리스탈 1개 값(원) — 도약의 정수 · 의뢰 무료 갱신을 골드로 바꿀 때 쓴다 */
export const BLUE_CRYSTAL_WON = 27.5;

/** 구성 한 줄 — icon 그림 + count(몇 개 · 몇 회) × unit(1개 가치) = gold */
export type BlessingRow = { key: string; name: string; icon: string; count: string; unit: number; gold: number };
export type BlessingResult = { rows: BlessingRow[]; total: number; priceGold: number; benefit: number | null };

const finish = (rows: BlessingRow[], priceWon: number, goldPerWon: number): BlessingResult => {
  const total = rows.reduce((s, r) => s + r.gold, 0);
  const priceGold = priceWon * goldPerWon;
  return { rows, total, priceGold, benefit: priceGold > 0 ? ((total - priceGold) / priceGold) * 100 : null };
};

/** 아제나의 축복 28일 기대값 — 캐릭터 1명 기준 */
export function calcAzenaBlessing(
  questEV: number, prices: Record<string, number>, goldPerWon: number, grade: number,
  dailyChoice?: string | null, // 일일 선택 상자에서 고른 것(AZENA_DAILY_BOX id). 없으면 최고가
  opts: { autoRenew?: boolean } = {}, // 자동 연장 10% 할인
): BlessingResult {
  const fragGold = FRAGMENT_GOLD.reduce((s, r) => s + r.gold * (r.p / 100), 0);
  const engravingMax = Math.max(0, ...ENGRAVING_IDS.map((id) => prices[id] || 0));
  const fragEngraving =
    calcEngravingExpectedValue(prices) * (FRAGMENT_ENGRAVING_RANDOM_P / 100) + engravingMax * (FRAGMENT_ENGRAVING_SELECT_P / 100);
  const fragEV = fragGold + fragEngraving;
  const fragCount = BLESSING_DAYS * FRAGMENT_RATE;

  const pDes = prices[ID.destruction] || 0;
  const pGua = prices[ID.guardian] || 0;
  const boxEV =
    AZENA_BOX_MATS.reduce((s, r) => s + (r.destruction * pDes + r.guardian * pGua) * (r.p / 100), 0) +
    AZENA_BOX_GOLD.reduce((s, r) => s + r.gold * (r.p / 100), 0);
  const boxCount = AZENA_BOX_PER_WEEK * BLESSING_WEEKS;

  const essenceUnit = LEAP_ESSENCE_BC * goldPerWon * BLUE_CRYSTAL_WON;

  // 일일 선택 상자 — 고른 것이 없으면 시세가 가장 높은 구성품
  const dailyOptions = getAzenaDailyOptions(prices);
  const dailyBest = dailyOptions.find((o) => o.id === dailyChoice) ?? dailyOptions[0];

  // 황금 나침반 캐릭터 보상 강화 4회
  const compassWeek = getCompassValue('character', grade, prices, goldPerWon).gain;

  return finish([
    { key: 'quest', name: '균열 의뢰 추가', icon: '/content/chaos-dungeon.webp', count: `${BLESSING_DAYS}회`, unit: questEV, gold: BLESSING_DAYS * questEV },
    { key: 'fragment', name: '축복의 편린', icon: '/azena-fragment.png', count: `${fragCount.toFixed(1)}개`, unit: fragEV, gold: fragCount * fragEV },
    { key: 'dailyBox', name: `선택 상자 · ${dailyBest.name} ${dailyBest.amount}`, icon: AZENA_BOX_ICON, count: `${BLESSING_DAYS}개`, unit: dailyBest.gold, gold: BLESSING_DAYS * dailyBest.gold },
    { key: 'essence', name: '도약의 정수', icon: '/leap-essence.webp', count: `${BLESSING_DAYS}개`, unit: essenceUnit, gold: BLESSING_DAYS * essenceUnit },
    { key: 'box', name: '클리어 랜덤 상자', icon: '/azena-box-art.webp', count: `${boxCount}개`, unit: boxEV, gold: boxCount * boxEV },
    { key: 'compass', name: '황금 나침반 강화', icon: '/content/golden-compass.webp', count: `${COMPASS_WEEKS}회`, unit: compassWeek, gold: COMPASS_WEEKS * compassWeek },
    { key: 'buff', name: '전용 버프 · 허브 스테이크 정식', icon: '/herb-steak.png', count: `${AZENA_BUFF_STEAK_PER_WEEK * BLESSING_WEEKS}개`, unit: AZENA_BUFF_STEAK_GOLD, gold: AZENA_BUFF_STEAK_PER_WEEK * BLESSING_WEEKS * AZENA_BUFF_STEAK_GOLD },
    { key: 'ticket', name: '천상 도전권', icon: '/cjstkd.webp', count: `${BLESSING_WEEKS}장`, unit: CELESTIAL_TICKET_PRICE, gold: BLESSING_WEEKS * CELESTIAL_TICKET_PRICE },
  ], blessingPrice(AZENA_BLESSING_PRICE_WON, opts.autoRenew), goldPerWon);
}

/** 아르케 영지 제작 이득(하루, 제작법 하나) — base = 아르케 없이(30회 · 15%), blessed = 아르케(40회 · 19%), gain = 그 차이. 남지 않는 시세면 만들지 않는다(0) */
/** profit = 아르케일 때(감소 19%) 제작 1회 순익 — 0 이하면 만들수록 손해라 이득을 0 으로 둔다 */
export type ArkeCraftGain = { recipe: Recipe; base: number; blessed: number; gain: number; profit: number };
/** 제작법 3종마다의 이득 — 이득이 큰 순. rounds = 하루에 제작 칸을 몇 바퀴 돌리는지 */
export function getArkeCraftOptions(prices: Record<string, number>, rounds = 1): ArkeCraftGain[] {
  return RECIPES.map((recipe) => {
    const base = Math.max(0, craftProfit(recipe, prices, ARKE_CRAFT_FEE_REDUCTION.base)) * ARKE_CRAFTS_PER_DAY.base * rounds;
    const profit = craftProfit(recipe, prices, ARKE_CRAFT_FEE_REDUCTION.blessed);
    const blessed = Math.max(0, profit) * ARKE_CRAFTS_PER_DAY.blessed * rounds;
    return { recipe, base, blessed, gain: blessed - base, profit };
  }).sort((a, b) => b.gain - a.gain || b.profit - a.profit);
}
/** 고른 제작법(choice = 제작법 id)의 이득. 고른 것이 없으면 이득이 가장 큰 제작법 */
export function getArkeCraftGain(prices: Record<string, number>, rounds = 1, choice?: string | null): ArkeCraftGain {
  const options = getArkeCraftOptions(prices, rounds);
  return options.find((o) => o.recipe.id === choice) ?? options[0];
}

/** 아르케의 축복 28일 기대값 — 원정대 단위. 추가 의뢰는 원정대 하루 1회(캐릭터마다 늘지 않는다 — 공식 가이드) */
export function calcArkeBlessing(
  questEV: number, prices: Record<string, number>, goldPerWon: number, grade: number,
  dailyChoice?: string | null, // 일일 상자에서 고른 것(ARKE_DAILY_BOX id). 없으면 최고가
  // 영지 제작 하루 몇 바퀴(기본 1) · 고른 제작법(없으면 최고) · 자동 연장 10% 할인 · 의뢰 보상에서 뺀 보상 키(없으면 기본: 조율석 4종)
  opts: { craftRounds?: number; craftChoice?: string | null; autoRenew?: boolean; questOff?: Record<string, boolean> } = {},
): BlessingResult {
  const compassWeek = getCompassValue('roster', grade, prices, goldPerWon).gain;
  const dailyOptions = getArkeDailyOptions(prices, opts.questOff);
  const dailyBest = dailyOptions.find((o) => o.id === dailyChoice) ?? dailyOptions[0];
  // 무료 갱신 1회 = 블루 크리스탈 20개 값 (도약의 정수와 같은 환산: 블크 1 = 27.5원)
  const refreshUnit = ARKE_REFRESH_BC * goldPerWon * BLUE_CRYSTAL_WON;
  const refreshCount = BLESSING_DAYS * ARKE_REFRESH_PER_DAY;
  const craft = getArkeCraftGain(prices, opts.craftRounds ?? 1, opts.craftChoice);
  return finish([
    { key: 'craft', name: `영지 제작 · ${craft.recipe.name}`, icon: craft.recipe.icon, count: `${BLESSING_DAYS}일`, unit: craft.gain, gold: BLESSING_DAYS * craft.gain },
    { key: 'refresh', name: '의뢰 무료 갱신', icon: '/blue.webp', count: `${refreshCount}회`, unit: refreshUnit, gold: refreshCount * refreshUnit },
    { key: 'quest', name: '모험가 의뢰 추가', icon: '/content/chaos-dungeon.webp', count: `${BLESSING_DAYS}회`, unit: questEV, gold: BLESSING_DAYS * questEV },
    { key: 'dailyBox', name: `축복이 깃든 상자 · ${dailyBest.name} ${dailyBest.amount}`, icon: ARKE_BOX_ICON, count: `${BLESSING_DAYS}개`, unit: dailyBest.gold, gold: BLESSING_DAYS * dailyBest.gold },
    { key: 'compass', name: '황금 나침반 강화', icon: '/content/golden-compass.webp', count: `${COMPASS_WEEKS}회`, unit: compassWeek, gold: COMPASS_WEEKS * compassWeek },
  ], blessingPrice(ARKE_BLESSING_PRICE_WON, opts.autoRenew), goldPerWon);
}

// ─── 숙제 체크: 황금 나침반에서 받은 보상 ───
// 고른 보상은 '보상 키:n'(노말) · '보상 키:s'(스페셜) 로 저장한다 (types/user.ts compassPicks). 한 번에 고를 수 있는 건 강화해도 2개
export const COMPASS_PICK_MAX = 2;
export const compassPickKey = (rewardKey: string, special: boolean) => `${rewardKey}:${special ? 's' : 'n'}`;
export type CompassSupplyItem = { label: string; image: string; amount: number };
/** 고른 보상 → 주간 수급량 (귀속 골드 + 그림 · 개수). 단계를 모르면(전투력 없음) 빈 값 */
export function compassSupply(part: 'character' | 'roster', grade: number | null, picks: string[] | undefined): { gold: number; items: CompassSupplyItem[] } {
  const out = { gold: 0, items: [] as CompassSupplyItem[] };
  if (grade == null || !picks?.length) return out;
  const rewards = getCompassRewards(part, grade, {}, 0);
  for (const pick of picks) {
    const [key, tier] = pick.split(':');
    const r = rewards.find((x) => x.key === key);
    if (!r) continue;
    const amount = tier === 's' ? r.specialQty : r.normalQty;
    if (r.key === 'gold') out.gold += amount;
    else out.items.push({ label: r.name, image: r.icon, amount });
  }
  return out;
}
