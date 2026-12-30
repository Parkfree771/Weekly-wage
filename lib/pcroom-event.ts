// ─── PC방 접속 이벤트 효율 (2026-12-23 시작, 10주) ───
// 패키지 효율 안의 한 페이지(/package/pcroom-event)가 쓴다. 아제나 · 아르케처럼 코드에 박아 둔 고정 계산이라 DB 를 쓰지 않는다.
// 보상 표: 공식 이벤트 페이지 https://lostark.game.onstove.com/Promotion/PcRoom/261223 (2026-12-29 확인)
// · 주간 보상 — 그 주 PC방 접속 2 · 4 · 6 · 8 · 10시간마다. 1 ~ 10주차 구성이 전부 같다.
// · 누적 보상 — 이벤트 기간 누적 20 · 40 · 60 · 80 · 100시간. 주간 10시간을 넘긴 시간도 누적에는 쌓인다.
//
// 값을 매기는 규칙 (다른 패키지 효율과 같은 기준)
// · 거래소 시세가 있는 것은 시세 그대로. 블루 크리스탈 상품은 블크 1 = 27.5원 환산.
// · 열쇠 교환권 = 지옥 · 나락 티켓 기댓값, 고정형 영웅 젬 선택 상자 = 패키지 효율의 고정형 젬 식(최고가 × 6 × 2 − 초기화권).
// · 페온 가치는 넣지 않는다(열쇠 교환권 · 젬 전부).
// · 카드 팩은 0골드(확정).
// · 값을 모르는 것(unit 이 null)은 화면에 '가치 모름', 계산에서는 0골드 — 보는 사람이 직접 값을 넣을 수 있다.

import { getItemUnitPrice, withControllerRate, TEMPLATES_MAP, CONTROLLER_CRYSTAL } from '@/lib/package-shared';
import { calcTicketUnitByItemId, ENGRAVING_IDS, calcFixedHeroGemBoxUnit, getHeroGemMaxPrice, TICKET_GRADE, TICKET_TIER_LABELS, DEFAULT_TICKET_TIERS } from '@/lib/hell-reward-calc';

export const PCROOM_POST_ID = 'pcroom-event';
export const PCROOM_TITLE = 'PC방 접속 이벤트';
export const PCROOM_EVENT_URL = 'https://lostark.game.onstove.com/Promotion/PcRoom/261223';
export const PCROOM_WEEKS = 10;
export const PCROOM_WEEKLY_MAX_HOURS = 10;
export const PCROOM_TOTAL_HOURS = 100;
/** 접속 시간은 하루 최대 10시간까지만 기록된다 → 한 주에 쌓을 수 있는 시간은 70시간 */
export const PCROOM_DAILY_MAX_HOURS = 10;
export const PCROOM_WEEK_RECORD_MAX = PCROOM_DAILY_MAX_HOURS * 7;
/** 1주차가 시작된 시각 — 정기 점검이 끝나는 수요일 (주차는 수요일마다 넘어간다) */
export const PCROOM_START = '2026-12-23T06:00:00+09:00';
/** 언더보스 아바타 선택 상자의 가정 가치(원) */
export const PCROOM_AVATAR_WON = 20000;
/** 시간당 요금 기본값(원) — 화면에서 바꾼다 */
export const PCROOM_DEFAULT_FEE = 1500;

/** 오늘 기준으로 남은 주 수 (이번 주 포함, 1 ~ 10) */
export function pcroomWeeksLeft(now: Date = new Date()): number {
  const passed = Math.floor((now.getTime() - new Date(PCROOM_START).getTime()) / (7 * 24 * 60 * 60 * 1000));
  return Math.max(1, Math.min(PCROOM_WEEKS, PCROOM_WEEKS - Math.max(0, passed)));
}

type Ctx = { prices: Record<string, number>; goldPerWon: number; peonGold: number };
// 값 매기는 법 한 벌 — unit = 1개 가치(골드, 모르면 null), basis = 그 값의 근거(화면에서 아이콘을 누르면 보여 준다)
type Pricer = { unit: (c: Ctx) => number | null; basis: (c: Ctx) => string };
// per = 상자 1개에 든 개수 — 화면 수량은 qty × per 로 적는다 (화폐 상자 60개 = 600만 실링)
type ItemDef = { key: string; name: string; icon?: string; qty: number; per?: number } & Pricer;

const num = (n: number) => Math.round(n).toLocaleString('ko-KR');
const market = (id: string): Pricer => ({ unit: (c) => getItemUnitPrice(id, c.prices, c.peonGold), basis: () => '거래소 시세' });
const controller = (id: string): Pricer => ({
  unit: (c) => getItemUnitPrice(id, c.prices, c.peonGold),
  basis: (c) => `상점 판매가 블루 크리스탈 ${CONTROLLER_CRYSTAL[id]}개 × ${num(c.goldPerWon * 27.5)}골드`,
});
const crystal = (bc: number, what = ''): Pricer => ({
  unit: (c) => bc * c.goldPerWon * 27.5,
  basis: (c) => `${what ? what + ' · ' : ''}블루 크리스탈 ${bc}개 × ${num(c.goldPerWon * 27.5)}골드`,
});
const ticket = (id: string, floors: string): Pricer => ({
  unit: (c) => (Object.keys(c.prices).length > 0 && c.goldPerWon > 0 ? calcTicketUnitByItemId(id, c.prices, c.goldPerWon * 2750, undefined, true) : null) ?? 0,
  basis: () => `${floors}층 상자 3개 중 최고 기댓값 · 보상 ${TICKET_GRADE}단계 · 페온 제외`,
});
const zero = (why: string): Pricer => ({ unit: () => 0, basis: () => why });
const unknown: Pricer = { unit: () => null, basis: () => '값을 매길 기준이 없음 — 직접 입력' };
// 희귀 ~ 영웅 젬 상자 — 패키지 효율의 '영웅 · 희귀 젬 랜덤 상자'와 같은 확률표(영웅 10%)
const gemBox: Pricer = {
  unit: (c) => (TEMPLATES_MAP['gem-choice']?.expectedItems || []).reduce((sum, e) => sum + getItemUnitPrice(e.itemId, c.prices, c.peonGold) * e.probability, 0),
  basis: () => '영웅 젬이 나올 확률 10% × 영웅 젬 시세 (희귀는 0골드)',
};
// 고정형 영웅 젬 선택 상자 — 패키지 효율 · 지옥 보상과 같은 식(최고가 × 6 × 2 − 초기화권), 페온 제외
const fixedGem: Pricer = {
  unit: (c) => calcFixedHeroGemBoxUnit(c.prices, c.goldPerWon * 2750),
  basis: (c) => `영웅 젬 최고가 ${num(getHeroGemMaxPrice(c.prices))} × 6 × 2 − 초기화권 ${num(c.goldPerWon * 2750)}`,
};
const engravingSelect: Pricer = { unit: (c) => Math.max(0, ...ENGRAVING_IDS.map((id) => c.prices[id] || 0)), basis: () => '유물 각인서 최고가 시세' };
const CARD = zero('카드 팩은 0골드로 친다');

const DES = { name: '생명의 파괴석', icon: '/growth/life_destruction.png', ...market('66420011') };
const GUA = { name: '생명의 수호석', icon: '/growth/life_guardian.png', ...market('66420012') };
const FUSION = { name: '루멘테르 융화 재료', icon: '/growth/fusion.png', ...market('66420015') };
const CORE_RELIC = { name: '보구 마력핵', icon: '/growth/core_relic.png', ...market('66420003') };
const CORE_ACC = { name: '장신구 마력핵', icon: '/growth/core_acc.png', ...market('66420001') };
const EMBER = { name: '위대한 불씨', icon: '/growth/great_ember.png', ...market('66420013') };
const NEEDLE = { name: '위대한 바늘', icon: '/growth/great_needle.png', ...market('66420014') };
// 화폐 상자 1개 = 10만 실링 — 실링은 0골드
const COIN_BOX = { name: '실링', icon: '/shilling.webp', per: 100000, ...zero('루페온의 빛이 깃든 화폐 상자 1개 = 10만 실링 · 실링은 0골드로 친다') };
// 생활 지원 선택 상자 — 도약의 정수 5개 / 중급 생명의 기운 5개 중 택 1. 블크 값이 큰 쪽으로 친다
const LIFE_BOX_BC = 5 * Math.max(TEMPLATES_MAP['leap-essence']?.crystalPerUnit || 10, TEMPLATES_MAP['life-energy']?.crystalPerUnit || 23);

type TierDef = { hours: number; items: ItemDef[] };

/** 주간 접속 시간 보상 — 매주 다시 받는다 */
export const PCROOM_WEEKLY: TierDef[] = [
  { hours: 2, items: [
    { key: 'w2-coin', ...COIN_BOX, qty: 10 },
    { key: 'w2-battle', name: '배틀 아이템 종합 선택 상자', icon: '/battle-item-box.webp', qty: 5, unit: () => TEMPLATES_MAP['battle-item-box']?.fixedGold || 0, basis: () => '정령의 회복약 기준 고정가' },
  ] },
  { hours: 4, items: [{ key: 'w4-des', ...DES, qty: 500 }, { key: 'w4-gua', ...GUA, qty: 1500 }] },
  { hours: 6, items: [
    { key: 'w6-life', name: '생활 지원 선택 상자 (중급 생명의 기운 5)', icon: '/life-energy.webp', qty: 1, ...crystal(LIFE_BOX_BC, '도약의 정수 5 / 중급 생명의 기운 5 중 비싼 쪽') },
    { key: 'w6-fusion', ...FUSION, qty: 100 },
  ] },
  { hours: 8, items: [{ key: 'w8-relic', ...CORE_RELIC, qty: 20 }, { key: 'w8-acc', ...CORE_ACC, qty: 60 }] },
  { hours: 10, items: [{ key: 'w10-ember', ...EMBER, qty: 20 }, { key: 'w10-needle', ...NEEDLE, qty: 60 }] },
];

/** 누적 접속 시간 보상 — 이벤트 기간에 한 번 */
export const PCROOM_TOTAL: TierDef[] = [
  { hours: 20, items: [
    { key: 't20-coin', ...COIN_BOX, qty: 60 },
    { key: 't20-des', ...DES, qty: 1000 },
    { key: 't20-gua', ...GUA, qty: 3000 },
    { key: 't20-menelik', name: '메넬리크의 서', icon: '/pcroom-menelik.webp', qty: 10, ...unknown },
    { key: 't20-card', name: '환희의 전설 ~ 희귀 카드 팩', icon: '/cardpack-rare.webp', qty: 15, ...CARD },
  ] },
  { hours: 40, items: [
    { key: 't40-pet-support', name: '펫 지원 효과 이용권 (15일)', icon: '/pet-support2.webp', qty: 1, ...crystal(60) },
    { key: 't40-pet-function', name: '펫 기능 이용권 (15일)', icon: '/pet-function2.webp', qty: 1, ...crystal(60) },
    { key: 't40-relic', ...CORE_RELIC, qty: 100 },
    { key: 't40-acc', ...CORE_ACC, qty: 300 },
    { key: 't40-gem', name: '희귀 ~ 영웅 젬 상자', icon: '/duddndgmlrnl.webp', qty: 10, ...gemBox },
  ] },
  { hours: 60, items: [
    { key: 't60-azena', name: '아제나의 축복 (28일)', icon: '/content/blessing-azena.webp', qty: 1, ...crystal(280) },
    { key: 't60-recipe', name: '각인 비법서', icon: '/growth/engraving_recipe.png', qty: 50, ...unknown },
    { key: 't60-fusion', ...FUSION, qty: 200 },
    { key: 't60-ember', ...EMBER, qty: 50 },
    { key: 't60-needle', ...NEEDLE, qty: 150 },
  ] },
  { hours: 80, items: [
    { key: 't80-reset', name: '젬 가공 초기화권', icon: '/gem-reset-ticket2.webp', qty: 3, ...crystal(100) },
    { key: 't80-hell-hero', name: '영웅 지옥 열쇠 교환권', icon: '/hell-heroic-ticket.webp', qty: 1, ...ticket('fixed_hell-heroic-ticket', `지옥 ${TICKET_TIER_LABELS[DEFAULT_TICKET_TIERS.hellHeroic]}`) },
    { key: 't80-card', name: '환희의 전설 ~ 영웅 카드 팩', icon: '/cardpack-legendary.webp', qty: 10, ...CARD },
    { key: 't80-ctrl-relic', name: '보구 마력 제어기', icon: '/growth/controller_relic.png', qty: 1, ...controller('calc-controller-relic') },
    { key: 't80-ctrl-acc', name: '장신구 마력 제어기', icon: '/growth/controller_acc.png', qty: 3, ...controller('calc-controller-acc') },
  ] },
  { hours: 100, items: [
    { key: 't100-core', name: '고대 코어 랜덤 선택 상자', icon: '/ancient-core-box.webp', qty: 1, ...unknown },
    { key: 't100-essence', name: '코어 정수 상자', icon: '/pcroom-core-essence-box.webp', qty: 2, ...unknown },
    { key: 't100-gem', name: '고정형 영웅 젬 선택 상자', icon: '/fixed-hero-gem-select2.webp', qty: 2, ...fixedGem },
    { key: 't100-narak', name: '전설 나락 열쇠 교환권', icon: '/naraka-legendary-ticket2.webp', qty: 1, ...ticket('fixed_naraka-legendary-ticket', `나락 ${TICKET_TIER_LABELS[DEFAULT_TICKET_TIERS.narakLegendary]}`) },
    { key: 't100-hell', name: '전설 지옥 열쇠 교환권', icon: '/hell-legendary-ticket2.webp', qty: 1, ...ticket('fixed_hell-legendary-ticket', `지옥 ${TICKET_TIER_LABELS[DEFAULT_TICKET_TIERS.hellLegendary]}`) },
    { key: 't100-engraving', name: '유물 전투 각인서 선택 주머니', icon: '/engraving-box.webp', qty: 2, ...engravingSelect },
    { key: 't100-card', name: '도약의 전설 카드 선택 팩 III', icon: '/legendary-cardpack2.webp', qty: 1, ...CARD },
    // 아바타 — 현금 20,000원어치로 가정한다 (2026-12-29)
    { key: 't100-avatar', name: '언더보스 아바타 선택 상자', icon: '/pcroom-avatar-box.png?v=2', qty: 1, unit: (c) => PCROOM_AVATAR_WON * c.goldPerWon, basis: () => `현금 ${PCROOM_AVATAR_WON.toLocaleString('ko-KR')}원으로 가정` },
  ] },
];

// ─── PC방 행운 상자 ───
// PC방에서 접속해 있으면 받는 랜덤 상자. 확률 표: 2026-12-30 사용자가 준 인게임 확률 창 캡쳐(23종, 합 100%).
// 개수: PC방에서 1시간을 채우면 그날 3개를 받는다고 본다(2026-12-30 사용자 확인 — '아마'라고 한 값이라 바뀔 수 있다).
// 값을 매기는 규칙은 위 보상 표와 같다. 페온은 상점 블루 크리스탈 값(100개 850)으로 친다 — 여기서는 등록 수수료가 아니라 받는 물건이다.
export const PCROOM_LUCKY_PER_DAY = 3;
// 하루 3개가 상한이라 '며칠 가느냐'가 개수를 정한다. 매일 간다고 두면 10주 210개로 부풀어서(주 10시간을 채우는 사람이 매일 가지는 않는다),
// 가는 날 수를 따로 묻지 않고 주당 시간 ÷ 한 번 갈 때 있는 시간으로 구한다 — 주 10시간 · 한 번에 5시간이면 주 2일(6개).
// 한 번에 있는 시간은 화면에서 바꾼다(1 ~ 10시간, 하루 기록 상한이 10시간). 기본 5시간 (2026-12-30)
export const PCROOM_DEFAULT_SESSION_HOURS = 5;
/** 한 주에 PC방에 가는 날 수 — 주당 시간을 한 번에 있는 시간으로 나눠 올림(최대 7일). 1시간을 못 채우면 0일 */
export function pcroomDaysPerWeek(hoursPerWeek: number, sessionHours: number = PCROOM_DEFAULT_SESSION_HOURS): number {
  if (!(hoursPerWeek >= 1)) return 0;
  const session = Math.max(1, Math.min(PCROOM_DAILY_MAX_HOURS, sessionHours));
  return Math.min(7, Math.ceil(hoursPerWeek / session));
}
type LuckyDef = ItemDef & { p: number };
const heroGemSelect: Pricer = { unit: (c) => getHeroGemMaxPrice(c.prices), basis: () => '영웅 젬 최고가 시세 (페온 제외)' };
export const PCROOM_LUCKY_BOX: LuckyDef[] = [
  { key: 'l-core', name: '고대 코어 선택 상자 (이벤트)', icon: '/ancient-core-box.webp', qty: 1, p: 0.1, ...unknown },
  { key: 'l-fixed-gem', name: '고정형 영웅 젬 선택 상자', icon: '/fixed-hero-gem-select2.webp', qty: 1, p: 0.3, ...fixedGem },
  { key: 'l-engraving', name: '유물 전투 각인서 선택 주머니', icon: '/engraving-box.webp', qty: 1, p: 0.3, ...engravingSelect },
  { key: 'l-card-select', name: '도약의 전설 카드 선택 팩 III', icon: '/legendary-cardpack2.webp', qty: 1, p: 0.5, ...CARD },
  { key: 'l-ctrl-relic', name: '보구 마력 제어기', icon: '/growth/controller_relic.png', qty: 1, p: 1, ...controller('calc-controller-relic') },
  { key: 'l-ctrl-acc', name: '장신구 마력 제어기', icon: '/growth/controller_acc.png', qty: 3, p: 1, ...controller('calc-controller-acc') },
  { key: 'l-reset', name: '젬 가공 초기화권', icon: '/gem-reset-ticket2.webp', qty: 1, p: 1.3, ...crystal(100) },
  { key: 'l-card-legend', name: '환희의 전설 카드 팩', icon: '/legendary-cardpack2.webp', qty: 1, p: 3, ...CARD },
  { key: 'l-essence-box', name: '코어 정수 상자', icon: '/pcroom-core-essence-box.webp', qty: 1, p: 3, ...unknown },
  { key: 'l-gem-hero', name: '영웅 젬 선택 상자', icon: '/gem-hero.webp', qty: 1, p: 5, ...heroGemSelect },
  { key: 'l-ember', ...EMBER, qty: 3, p: 5 },
  { key: 'l-needle', ...NEEDLE, qty: 9, p: 5 },
  { key: 'l-leap', name: '도약의 정수', icon: '/leap-essence.webp', qty: 2, p: 6.5, ...crystal(TEMPLATES_MAP['leap-essence']?.crystalPerUnit || 10) },
  { key: 'l-relic', ...CORE_RELIC, qty: 10, p: 6.5 },
  { key: 'l-acc', ...CORE_ACC, qty: 30, p: 6.5 },
  { key: 'l-pheon', name: '페온', icon: '/pheon.webp', qty: 3, p: 6.5, ...crystal(TEMPLATES_MAP['pheon']?.crystalPerUnit || 8.5, '100개 850') },
  { key: 'l-gem-rare', name: '희귀 ~ 영웅 젬 상자 (이벤트)', icon: '/duddndgmlrnl.webp', qty: 1, p: 6.5, ...gemBox },
  { key: 'l-gem-common', name: '고급 ~ 영웅 젬 상자', icon: '/duddndgmlrnl.webp', qty: 2, p: 7, ...unknown },
  { key: 'l-menelik', name: '메넬리크의 서', icon: '/pcroom-menelik.webp', qty: 2, p: 7, ...unknown },
  { key: 'l-coin', ...COIN_BOX, qty: 10, p: 7 },
  { key: 'l-card-hero', name: '환희의 전설 ~ 영웅 카드 팩', icon: '/cardpack-legendary.webp', qty: 1, p: 7, ...CARD },
  { key: 'l-fusion', ...FUSION, qty: 10, p: 7 },
  { key: 'l-life', name: '중급 생명의 기운 회복물약', icon: '/life-energy.webp', qty: 1, p: 7, ...crystal(TEMPLATES_MAP['life-energy']?.crystalPerUnit || 23) },
];

/** unit = 1개 가치(골드) · basis = 그 값의 근거 한 줄 */
export type PcroomItemValue = { key: string; name: string; icon?: string; qty: number; per: number; value: number; unit: number; basis: string; known: boolean; edited: boolean };
export type PcroomTierValue = { hours: number; items: PcroomItemValue[]; value: number };
export type PcroomValues = { weekly: PcroomTierValue[]; total: PcroomTierValue[] };

// 보상 한 줄의 가치 — edits 에 직접 넣은 값이 있으면 그 값(그 줄 전체 가치)
function itemValue(it: ItemDef, ctx: Ctx, edits: Record<string, string>): PcroomItemValue {
  const text = edits[it.key];
  if (text != null && text !== '') {
    const value = Number(text) || 0;
    return { key: it.key, name: it.name, icon: it.icon, qty: it.qty, per: it.per ?? 1, value, unit: value / it.qty, basis: '직접 입력한 값', known: true, edited: true };
  }
  const unit = it.unit(ctx);
  return { key: it.key, name: it.name, icon: it.icon, qty: it.qty, per: it.per ?? 1, value: (unit ?? 0) * it.qty, unit: unit ?? 0, basis: it.basis(ctx), known: unit != null, edited: false };
}
// 페온(등록 수수료)은 값에 넣지 않는다(2026-12-29 결정) — 열쇠 교환권 · 젬 모두 지옥 보상 페이지처럼 페온 제거 기준
const makeCtx = (prices: Record<string, number>, goldPerWon: number): Ctx => ({ prices: withControllerRate(prices, goldPerWon), goldPerWon, peonGold: 0 });

/** 구간별 보상 가치. edits = 보는 사람이 직접 넣은 값 (줄 key → 그 줄 전체 가치, 골드) */
export function getPcroomValues(prices: Record<string, number>, goldPerWon: number, edits: Record<string, string> = {}): PcroomValues {
  const ctx = makeCtx(prices, goldPerWon);
  const tier = (t: TierDef): PcroomTierValue => {
    const items = t.items.map((it) => itemValue(it, ctx, edits));
    return { hours: t.hours, items, value: items.reduce((s, i) => s + i.value, 0) };
  };
  return { weekly: PCROOM_WEEKLY.map(tier), total: PCROOM_TOTAL.map(tier) };
}

/** 행운 상자 — 나오는 것마다의 가치(p = 확률 %, ev = 가치 × 확률)와 상자 1개 기댓값 */
export type PcroomLuckyItem = PcroomItemValue & { p: number; ev: number };
export type PcroomLucky = { items: PcroomLuckyItem[]; ev: number };
export function getPcroomLucky(prices: Record<string, number>, goldPerWon: number, edits: Record<string, string> = {}): PcroomLucky {
  const ctx = makeCtx(prices, goldPerWon);
  const items = PCROOM_LUCKY_BOX.map((it): PcroomLuckyItem => {
    const v = itemValue(it, ctx, edits);
    return { ...v, p: it.p, ev: v.value * (it.p / 100) };
  });
  return { items, ev: items.reduce((s, i) => s + i.ev, 0) };
}

export type PcroomPlan = {
  hours: number;        // 앞으로 채울 시간 (주당 시간 × 남은 주)
  endTotal: number;     // 이벤트가 끝날 때 누적 시간
  weeklyTiers: number;  // 매주 받는 주간 구간 수 (0 ~ 5)
  weeklyGold: number;   // 주간 보상 합 (남은 주 전부)
  totalGold: number;    // 새로 받는 누적 보상 합
  luckyBoxes: number;   // 행운 상자 개수 (하루 3개 × 주 며칠 × 남은 주)
  luckyGold: number;    // 행운 상자 기댓값 합
  gold: number;
  costWon: number;
  costGold: number;
  benefit: number | null;     // 효율 % — (보상 − 비용) ÷ 비용
  wonPerHour: number | null;  // 1시간에 받는 보상(원) — 요금이 이보다 싸면 이득
};

/** 주당 hoursPerWeek 시간씩 weeks 주를 채울 때. done = 이미 채운 누적 시간(그 구간 보상은 이미 받은 것으로 보고 뺀다).
 *  lucky = 행운 상자: 1개 기댓값(ev)과 한 주에 PC방에 가는 날 수(days) — 가는 날마다 3개. 안 넘기면 행운 상자를 넣지 않는다 */
export function simulatePcroom(
  v: PcroomValues, hoursPerWeek: number, weeks: number, done: number, feeWon: number, goldPerWon: number,
  lucky?: { ev: number; days: number },
): PcroomPlan {
  const h = Math.max(0, Math.min(PCROOM_WEEK_RECORD_MAX, hoursPerWeek));
  const w = Math.max(0, Math.min(PCROOM_WEEKS, Math.floor(weeks)));
  const hours = h * w;
  const endTotal = done + hours;
  const weeklyReached = v.weekly.filter((t) => h >= t.hours);
  const weeklyGold = weeklyReached.reduce((s, t) => s + t.value, 0) * w;
  const totalGold = v.total.filter((t) => done < t.hours && endTotal >= t.hours).reduce((s, t) => s + t.value, 0);
  // 행운 상자는 하루에 1시간을 채워야 받는다 — 가는 날 수는 그 주에 채우는 시간을 넘을 수 없다
  const luckyDays = lucky ? Math.max(0, Math.min(7, Math.floor(lucky.days), Math.floor(h))) : 0;
  const luckyBoxes = luckyDays * PCROOM_LUCKY_PER_DAY * w;
  const luckyGold = luckyBoxes * (lucky?.ev ?? 0);
  const gold = weeklyGold + totalGold + luckyGold;
  const costWon = hours * feeWon;
  const costGold = costWon * goldPerWon;
  return {
    hours, endTotal, weeklyTiers: weeklyReached.length, weeklyGold, totalGold, luckyBoxes, luckyGold, gold, costWon, costGold,
    benefit: costGold > 0 ? ((gold - costGold) / costGold) * 100 : null,
    wonPerHour: hours > 0 && goldPerWon > 0 ? gold / goldPerWon / hours : null,
  };
}
