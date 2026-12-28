// ─── 아제나의 축복 가치 계산 (2부, 2026-12-23 구성) ───
// 아르케의 축복은 넣지 않는다(2026-12-28 결정) — 핵심인 황금 나침반 보상 강화를 값으로 낼 자료가 없다.
// 패키지 효율 안의 한 페이지(/package/azena-blessing)가 쓴다. 유저 등록 글이 아니라 코드에 박아 둔 고정 계산이라 DB 를 쓰지 않는다.
// 수량 · 확률: 공식 확률 정보 공개(모험가 의뢰 · 기간제 서비스) + 상점 안내문 — docs/probability-2026-12-23/README.md
//
// 값을 매기는 규칙
// · 거래소 시세가 있는 것(생명의 파괴석 · 수호석, 보구 · 장신구 마력핵, 유물 각인서)은 시세 그대로. 귀속이어도 시세로 친다.
// · 조율석 = 인게임 보상 표 수량(1 ~ 9단계) × 교환 환산가(파괴석 · 수호석 1,000개 값 — lib/tune-stone-value.ts).
//   교환은 주간 횟수가 막힌 한 방향이라 실제 가치보다 높게 잡힐 수 있다.
// · 젬 = 인게임 보상 표 수량 × 영웅 젬 시세 (영웅 = 6종 평균, 영웅 선택 = 최고가). 1 ~ 2단계는 등급 랜덤이라 가치 모름.
// · 카드 팩은 전부 0골드(확정).
// · 값을 모르는 것은 화면에 '가치 모름', 계산에서는 0골드 — 장비 · 각인 비법서, 1 ~ 2단계의 젬(등급 랜덤).
// · 황금 나침반 보상 강화 = 강화로 늘어나는 몫만 (아래 compassGain). 스페셜 등급 확률 증가는 수치가 없어 뺀다.
// · 전용 버프는 계산하지 않는다.

import { HELL_GRADES, ENGRAVING_IDS, HERO_GEM_IDS, CELESTIAL_TICKET_PRICE, calcEngravingExpectedValue } from '@/lib/hell-reward-calc';
import { tuneStoneValue } from '@/lib/tune-stone-value';
import { QUEST_REWARDS } from '@/lib/weekly-rewards';

export const BLESSING_DAYS = 28;
export const BLESSING_WEEKS = 4;
export const AZENA_BLESSING_PRICE_WON = 7700;
/** 계산에 넣지 않은 혜택 — 상세 페이지 아래에 그대로 적는다 */
export const AZENA_EXCLUDED = ['황금 나침반 스페셜 등급 확률 증가'];
// 전용 버프(힘 · 민첩 · 지능 6,000 등) — 요리 효과 자리를 차지하므로 [일품] 명인의 허브 스테이크 정식을 아끼는 값으로 친다.
// 시세를 수집하지 않는 아이템이라 고정가 — 2026-12-28 거래소 최저가 800골드(10개 묶음) → 1개 80골드. 개수는 주 4개(레이드 주 2회 × 1회에 2개).
export const AZENA_BUFF_STEAK_GOLD = 80;
export const AZENA_BUFF_STEAK_PER_WEEK = 4;
/** 효율 옆에 붙이는 상태 글 — 아제나는 효율을 보여 주되 '검토 중', 아르케는 효율 없이 '가치 산정 중' (2026-12-28) */
export const AZENA_REVIEW_TEXT = '검토 중';
export const ARKE_PENDING_TEXT = '가치 산정 중';
/** 아르케의 축복 계산 페이지 주소 — /package/arke-blessing (아제나처럼 코드에 박아 둔 페이지) */
export const ARKE_POST_ID = 'arke-blessing';
export const ARKE_BLESSING_PRICE_WON = 19800;
export const ARKE_DEFAULT_CHARS = 6;
export const ARKE_MAX_CHARS = 30;
export const ARKE_EXCLUDED = ['매일 우편 보상', '의뢰 무료 갱신', '동료 원정대 · 영지 · 비프로스트 슬롯', '원정대 경험치', '황금 나침반 스페셜 등급 확률 증가'];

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
 *  기본 효율에서는 빼고, 보는 사람이 체크를 켜면 교환 환산가로 넣는다 (2026-12-28 결정) */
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
export type AzenaDailyOption = { id: string; name: string; amount: number; icon: string; gold: number };
/** 일일 선택 상자 선택지 — 가치 높은 순 */
export const getAzenaDailyOptions = (prices: Record<string, number>): AzenaDailyOption[] =>
  AZENA_DAILY_BOX.map((o) => ({ ...o, gold: (prices[o.id] || 0) * o.amount })).sort((a, b) => b.gold - a.gold);

// ─── 황금 나침반 보상 강화 (축복 구매 시 4회, 보상 확인 때마다 1회 차감) ───
// 2026-12-23 패치 노트: 매주 쌓인 보상 슬롯(캐릭터 최대 6 · 원정대 최대 4)을 열면 슬롯마다 종류가 확률로 정해지고 그중 1종을 골라 받는다.
// 강화: 슬롯 2개 추가 + 고를 수 있는 개수 1개 추가(+ 스페셜 등급 확률 증가 — 수치 미공개라 계산하지 않고 전부 노말로 본다).
// 같은 등급 슬롯에서는 종류가 겹치지 않는다. 값이 있는 종류가 몇 개 나왔는지로 "가장 비싼 k개"의 기댓값을 낸다
// (슬롯을 서로 독립으로 뽑는다고 본 근사 — 값 없는 종류가 대부분이라 차이는 작다).
const COMPASS_WEEKS = 4;
type CompassKind = { p: number; value: number };
function compassBestEV(kinds: CompassKind[], slots: number, picks: number): number {
  const valued = kinds.filter((k) => k.value > 0);
  const m = valued.length;
  let ev = 0;
  // 값 있는 종류의 부분집합 S 가 "정확히" 나올 확률 (포함-배제)
  for (let mask = 1; mask < 1 << m; mask++) {
    const inS = valued.filter((_, i) => mask & (1 << i));
    const outP = 1 - valued.reduce((a, k) => a + k.p, 0); // 값 없는 종류가 나올 확률
    let prob = 0;
    for (let sub = mask; ; sub = (sub - 1) & mask) {
      const t = valued.filter((_, i) => sub & (1 << i));
      const sign = (inS.length - t.length) % 2 === 0 ? 1 : -1;
      prob += sign * Math.pow(outP + t.reduce((a, k) => a + k.p, 0), slots);
      if (sub === 0) break;
    }
    const best = inS.map((k) => k.value).sort((a, b) => b - a).slice(0, picks).reduce((a, b) => a + b, 0);
    ev += prob * best;
  }
  return ev;
}
/** 강화 1회로 늘어나는 기댓값 = (슬롯 +2, 선택 +1) − (기본) */
const compassGain = (kinds: CompassKind[], baseSlots: number): number =>
  compassBestEV(kinds, baseSlots + 2, 2) - compassBestEV(kinds, baseSlots, 1);

// 캐릭터 보상(노말) — 귀속 골드 · 젬 · 보구 마력핵 · 장신구 마력핵 각 5%. 장비 · 장신구 80% 는 0골드
const COMPASS_CHAR = {
  gold: [15000, 16500, 19500, 24000, 31500, 36000, 40500, 45000, 52500],
  relicCore: [6, 7, 8, 10, 13, 14, 16, 18, 21],
  accCore: [18, 21, 24, 30, 39, 42, 48, 54, 63],
  gem: [['random', 2], ['random', 2], ['random', 3], ['random', 3], ['random', 4], ['random', 4], ['select', 1], ['select', 2], ['select', 3]] as ['random' | 'select', number][],
};
// 원정대 보상(노말) — 6종 각 1/6. 유물 각인서 랜덤 주머니 1개 · 루멘테르 융화 재료만 값을 매긴다(보석 · 카드 팩 · 비법서 · 실링 0골드)
const COMPASS_EXP_FUSION = [40, 44, 52, 64, 84, 96, 108, 120, 140];
const FUSION_ID = '66420015';

function heroGemUnit(prices: Record<string, number>, pick: 'random' | 'select'): number {
  const list = HERO_GEM_IDS.map((id) => prices[id] || 0).filter((v) => v > 0);
  if (list.length === 0) return 0;
  return pick === 'select' ? Math.max(...list) : list.reduce((a, b) => a + b, 0) / list.length;
}

// 도약의 정수 — 블루 크리스탈 10개 값 (패키지 효율과 같은 환산: 블크 1 = 27.5원)
const LEAP_ESSENCE_BC = 10;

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

  const essenceUnit = LEAP_ESSENCE_BC * goldPerWon * 27.5;

  // 일일 선택 상자 — 고른 것이 없으면 시세가 가장 높은 구성품
  const dailyOptions = getAzenaDailyOptions(prices);
  const dailyBest = dailyOptions.find((o) => o.id === dailyChoice) ?? dailyOptions[0];

  // 황금 나침반 캐릭터 보상 강화 4회
  const gi = Math.max(0, Math.min(8, grade - 1));
  const [gemPick, gemCount] = COMPASS_CHAR.gem[gi];
  const compassWeek = compassGain([
    { p: 0.05, value: COMPASS_CHAR.gold[gi] },
    { p: 0.05, value: COMPASS_CHAR.relicCore[gi] * (prices[ID.relicCore] || 0) },
    { p: 0.05, value: COMPASS_CHAR.accCore[gi] * (prices[ID.accCore] || 0) },
    { p: 0.05, value: gemCount * heroGemUnit(prices, gemPick) },
  ], 6);

  return finish([
    { key: 'quest', name: '균열 의뢰 추가', icon: '/content/chaos-dungeon.webp', count: `${BLESSING_DAYS}회`, unit: questEV, gold: BLESSING_DAYS * questEV },
    { key: 'fragment', name: '축복의 편린', icon: '/azena-fragment.png', count: `${fragCount.toFixed(1)}개`, unit: fragEV, gold: fragCount * fragEV },
    { key: 'dailyBox', name: `선택 상자 · ${dailyBest.name} ${dailyBest.amount}`, icon: dailyBest.icon, count: `${BLESSING_DAYS}개`, unit: dailyBest.gold, gold: BLESSING_DAYS * dailyBest.gold },
    { key: 'essence', name: '도약의 정수', icon: '/leap-essence.webp', count: `${BLESSING_DAYS}개`, unit: essenceUnit, gold: BLESSING_DAYS * essenceUnit },
    { key: 'box', name: '클리어 랜덤 상자', icon: '/azena-box-art.webp', count: `${boxCount}개`, unit: boxEV, gold: boxCount * boxEV },
    { key: 'compass', name: '황금 나침반 강화', icon: '/gold.webp', count: `${COMPASS_WEEKS}회`, unit: compassWeek, gold: COMPASS_WEEKS * compassWeek },
    { key: 'buff', name: '전용 버프 · 허브 스테이크 정식', icon: '/herb-steak.png', count: `${AZENA_BUFF_STEAK_PER_WEEK * BLESSING_WEEKS}개`, unit: AZENA_BUFF_STEAK_GOLD, gold: AZENA_BUFF_STEAK_PER_WEEK * BLESSING_WEEKS * AZENA_BUFF_STEAK_GOLD },
    { key: 'ticket', name: '낙원 입장권', icon: '/cjstkd.webp', count: `${BLESSING_WEEKS}장`, unit: CELESTIAL_TICKET_PRICE, gold: BLESSING_WEEKS * CELESTIAL_TICKET_PRICE },
  ], AZENA_BLESSING_PRICE_WON, goldPerWon);
}

/** 아르케의 축복 28일 기대값 — 원정대 단위. 켜면 캐릭터마다 의뢰가 하루 1회 늘어난다. chars = 매일 의뢰를 도는 캐릭터 수 */
export function calcArkeBlessing(questEV: number, chars: number, prices: Record<string, number>, goldPerWon: number, grade: number): BlessingResult {
  const n = Math.max(1, Math.min(ARKE_MAX_CHARS, Math.floor(chars) || 1));
  const gi = Math.max(0, Math.min(8, grade - 1));
  const compassWeek = compassGain([
    { p: 1 / 6, value: calcEngravingExpectedValue(prices) },
    { p: 1 / 6, value: COMPASS_EXP_FUSION[gi] * (prices[FUSION_ID] || 0) },
  ], 4);
  return finish([
    { key: 'quest', name: '모험가 의뢰 추가', icon: '/content/blessing-arke.webp', count: `${BLESSING_DAYS}회 × ${n}캐릭터`, unit: questEV, gold: BLESSING_DAYS * n * questEV },
    { key: 'compass', name: '황금 나침반 강화', icon: '/engraving-box.webp', count: `${COMPASS_WEEKS}회`, unit: compassWeek, gold: COMPASS_WEEKS * compassWeek },
  ], ARKE_BLESSING_PRICE_WON, goldPerWon);
}
