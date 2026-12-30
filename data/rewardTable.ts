// ─── 보상 데이터 단일 원본 테이블 (Single Source of Truth) ───
//
// 레이드 + 레이드 외 주간/일일 콘텐츠(균열·전선, 가디언 토벌, 카오스 게이트, 필드보스,
// 할의 모래시계) 수치를 전부 여기서 관리한다. 여기 값 하나를 바꾸면 파생 소비처 전부에 반영된다:
//   data/raids.ts(골드) · data/raidClearRewards.ts(클리어 재료) · data/raidRewards.ts(더보기 재료)
//   · CORE_PER_GATE(주간 레이드) · 벨가르딘/세르카/성당 페이지 STAGES
//   · lib/daily-content.ts · lib/weekly-rewards.ts · app/mypage
//
// RN 앱(loalogol-app)도 이 파일에서 생성한다 — `node tools/sync-app-data.mjs` 실행.
// 앱과 값이 어긋나면 달력 기록(appActivityLog) 정산이 웹·앱에서 달라지므로 반드시 같이 갱신할 것.
//
// 수치 검증: 2026-07-27 인게임 보상 화면 캡쳐 전수 대조 완료 (더보기 재료·비용 전면 교정).
// gold 는 총 클리어 골드(유통+귀속), boundGold 는 그중 귀속. more 는 더보기 시 "추가"로 받는 분량.
// 코어·고통의 가시·은총의 파편·승급 재료는 클리어와 더보기가 같은 수량.
// 벨가르딘 승급 재료(사령의 잔영·죽음의 손)는 2026-07-29 공식 수치 — 모든 난이도 동일하게
// 1관문 12개 / 2관문 18개, 더보기까지 하면 주 60개 (lib/wangapData.ts 의 승급 비용과 짝).
// 벨가르딘 전 수치는 2026-08-05 출시 당일 인게임 확인 값 (코어는 더보기도 클리어와 동일 수량).

export const MATERIAL_IDS = {
  // 기존 재료 (운명)
  FATE_GUARDIAN_STONE: 66102106, // 운명의 수호석 (Bundle: 100)
  FATE_DESTRUCTION_STONE: 66102006, // 운명의 파괴석 (Bundle: 100)
  FATE_FRAGMENT: 66130143, // 운명의 파편 주머니(대) (Bundle: 1) - 3000 파편
  FATE_BREAKTHROUGH_STONE: 66110225, // 운명의 돌파석 (Bundle: 1)
  ABIDOS_FUSION: 6861012, // 아비도스 융화 재료 (Bundle: 1)
  // 계승 재료 (1730+ 레이드)
  FATE_GUARDIAN_STONE_CRYSTAL: 66102107, // 운명의 수호석 결정 (Bundle: 100)
  FATE_DESTRUCTION_STONE_CRYSTAL: 66102007, // 운명의 파괴석 결정 (Bundle: 100)
  GREAT_FATE_BREAKTHROUGH_STONE: 66110226, // 위대한 운명의 돌파석 (Bundle: 1)
  ADVANCED_ABIDOS_FUSION: 6861013, // 상급 아비도스 융화 재료 (Bundle: 1)
  // 가격 없는 특수 재료 - ID 0은 가격 계산 제외
  CERKA_CORE: 0, // 코어 (거래 불가)
  PULSATING_THORN: 0, // 고통의 가시 (거래 불가)
  GRACE_FRAGMENT: 0, // 은총의 파편 (거래 불가)
  // 벨가르딘 고유 보상 — 완갑 승급(해방) 재료 (거래 불가라 가치 계산 제외)
  WRAITH_ECHO: 0, // 사령의 잔영 (노말 고유 보상)
  HAND_OF_DEATH: 0, // 죽음의 손 (하드·나메 고유 보상)
  // ── 2부(2026-12-23) 재료 ──
  // 거래소에서 가격을 추적할 수 있는 것 — 거래소 API(markets/items, 분류 코드 50000)로 확인한 아이템 id. 묶음 1개 단위.
  // lib/items-to-track.ts 의 추적 목록에도 같은 id 로 들어 있어 latest_prices.json 에 시세가 실린다.
  LIFE_DESTRUCTION_STONE: 66420011, // 생명의 파괴석 (묶음 1)
  LIFE_GUARDIAN_STONE: 66420012, // 생명의 수호석 (묶음 1)
  // 가격을 추적할 수 없는 것 — id 0 = 가격 계산 제외
  // 조율석 4종: 거래소에 없다(판매 · 거래 불가)
  TUNE_WEAPON: 0, // 고대 무기 조율석
  TUNE_ARMOR: 0, // 고대 방어구 조율석
  TUNE_RELIC: 0, // 고대 보구 조율석
  TUNE_ACC: 0, // 고대 장신구 조율석
};

export const MATERIAL_NAMES = {
  FATE_GUARDIAN_STONE: '운명의 수호석',
  FATE_DESTRUCTION_STONE: '운명의 파괴석',
  FATE_FRAGMENT: '운명의 파편', // UI에서는 파편으로 표시
  FATE_BREAKTHROUGH_STONE: '운명의 돌파석',
  ABIDOS_FUSION: '아비도스 융화 재료',
  // 계승 재료
  FATE_GUARDIAN_STONE_CRYSTAL: '운명의 수호석 결정',
  FATE_DESTRUCTION_STONE_CRYSTAL: '운명의 파괴석 결정',
  GREAT_FATE_BREAKTHROUGH_STONE: '위대한 운명의 돌파석',
  ADVANCED_ABIDOS_FUSION: '상급 아비도스 융화 재료',
  // 특수 재료
  CERKA_CORE: '코어',
  PULSATING_THORN: '고통의 가시',
  GRACE_FRAGMENT: '은총의 파편',
  WRAITH_ECHO: '사령의 잔영',
  HAND_OF_DEATH: '죽음의 손',
  LIFE_DESTRUCTION_STONE: '생명의 파괴석',
  LIFE_GUARDIAN_STONE: '생명의 수호석',
  TUNE_WEAPON: '고대 무기 조율석',
  TUNE_ARMOR: '고대 방어구 조율석',
  TUNE_RELIC: '고대 보구 조율석',
  TUNE_ACC: '고대 장신구 조율석',
};

// 묶음 단위 - 개당 가격 계산을 위한 나눗수
export const MATERIAL_BUNDLE_SIZES: { [key: number]: number } = {
  [MATERIAL_IDS.FATE_GUARDIAN_STONE]: 100, // 수호석 100개 묶음
  [MATERIAL_IDS.FATE_DESTRUCTION_STONE]: 100, // 파괴석 100개 묶음
  [MATERIAL_IDS.FATE_FRAGMENT]: 3000, // 파편 3000개 묶음
  [MATERIAL_IDS.FATE_BREAKTHROUGH_STONE]: 1, // 돌파석 1개 단위
  [MATERIAL_IDS.ABIDOS_FUSION]: 1, // 아비도스 1개 단위
  // 계승 재료
  [MATERIAL_IDS.FATE_GUARDIAN_STONE_CRYSTAL]: 100, // 수호석 결정 100개 묶음
  [MATERIAL_IDS.FATE_DESTRUCTION_STONE_CRYSTAL]: 100, // 파괴석 결정 100개 묶음
  [MATERIAL_IDS.GREAT_FATE_BREAKTHROUGH_STONE]: 1, // 위대한 돌파석 1개 단위
  [MATERIAL_IDS.ADVANCED_ABIDOS_FUSION]: 1, // 상급 아비도스 1개 단위
};

export type MaterialReward = {
  itemId: number;
  itemName: string;
  amount: number;
};

export type RaidTableGate = {
  gate: number;
  gold: number;      // 총 클리어 골드 (유통+귀속)
  boundGold: number; // 그중 귀속
  moreGold: number;  // 더보기 비용
  clear: MaterialReward[];
  more: MaterialReward[];
};

export type RaidTableEntry = {
  name: string;      // 소비처 공통 명칭 ('세르카 하드' 등)
  group: string;     // 레이드 그룹 ('세르카' 등)
  excelName: string; // 엑셀·앱 표기 레이드명 ('지평의 성당' 등)
  difficulty: string;// 엑셀·앱 표기 난이도 ('나이트메어' 등). 같은 난이도에 두 모드가 있으면 동료 쪽은 '동료 마스터'
  mode: '파티' | '동료' | '파티·동료'; // 입장 모드 — 동료 모드는 전액 캐릭터 귀속 골드
  level: number;
  power?: number;    // 최소 전투력
  image: string;
  moreDataIncomplete?: boolean; // 더보기 재련 재료 미공개 → raidRewards 파생 제외
  gear: RaidGear[];      // 이 레이드에서 나오는 장비 종류 (레이드마다 다르다 — 성당 장비 + 악세 / 세르카 악세 / 벨가르딘 장비)
  gearGrade: GearGrade[]; // 나오는 장비의 등급 범위 [낮은 쪽, 높은 쪽]. 한 등급만 나오면 하나
  gates: RaidTableGate[];
};
export type RaidGear = '장비' | '악세';
export type GearGrade = '희귀' | '영웅' | '전설' | '유물' | '고대';

type MatKey = keyof typeof MATERIAL_IDS;
const m = (key: MatKey, amount: number): MaterialReward => ({
  itemId: MATERIAL_IDS[key],
  itemName: MATERIAL_NAMES[key],
  amount,
});

// ── 2부(2026-12-23) 엔드 콘텐츠 3종 ──
// 출처: 2026-12-23 인게임 "관문 정보" 창(레이드 · 모드 · 난이도별 캡쳐 17장) — 관문별 골드 · 더보기 비용 · 재료.
//       입장 레벨 · 최소 전투력 · 파티 모드의 귀속 골드 비율은 같은 날 정리된 보상표 기준(인게임 창에는 귀속 비율이 안 나온다).
// · 한 레이드가 동료 모드(노말 · 하드 · 마스터)와 파티 모드(하드 · 마스터 · 나이트메어)로 나뉜다. 성당은 나이트메어가 없다.
// · 하드 · 마스터는 두 모드의 골드 · 재료가 같고 귀속 여부만 다르다. 동료 모드와 지평의 성당은 전액 캐릭터 귀속 골드.
// · 군단장 · 카제로스 레이드(종막 ~ 서막)는 2부에서 골드 · 더보기 · 재련 재료가 빠져 표에서 내렸다. 베히모스는 보상 미확인이라 같이 내렸다.
// · 조율석은 클리어와 더보기가 같은 수량.
// · 코어 · 고통의 가시 · 은총의 파편 · 사령의 잔영 · 죽음의 손은 2부 관문 보상 창에 더 이상 없다.
// · 나오는 장비 종류(gear)와 등급 범위(gearGrade)는 2026-12-27 사용자가 준 정리표 기준 — 난이도로 정해지고 입장 모드와는 무관하게 넣었다.
//   2026-12-30 업데이트로 성당 노말(희귀 → 희귀 · 영웅) · 성당 하드(희귀 · 영웅 → 영웅 · 전설)의 등급 범위가 올랐다.
type GateSpec = Omit<RaidTableGate, 'boundGold'>;
// 한 관문 — clear = [생명의 파괴석, 생명의 수호석] / more = [생명의 파괴석, 생명의 수호석] / extra = 클리어 · 더보기 공통(조율석)
const g = (gate: number, gold: number, moreGold: number, clear: [number, number], more: [number, number], extra: MaterialReward[] = []): GateSpec => ({
  gate, gold, moreGold,
  clear: [m('LIFE_DESTRUCTION_STONE', clear[0]), m('LIFE_GUARDIAN_STONE', clear[1]), ...extra],
  more: [m('LIFE_DESTRUCTION_STONE', more[0]), m('LIFE_GUARDIAN_STONE', more[1]), ...extra],
});
// bound = 총 골드 중 귀속 비율 (동료 모드 · 성당 = 1)
const raid = (e: Omit<RaidTableEntry, 'gates'> & { bound: number; gates: GateSpec[] }): RaidTableEntry => {
  const { bound, gates, ...rest } = e;
  return { ...rest, gates: gates.map((gt) => ({ ...gt, boundGold: Math.round(gt.gold * bound) })) };
};

const BEL = { group: '벨가르딘', excelName: '벨가르딘', image: '/raids/belgardin.webp', gear: ['장비'] as RaidGear[] };
const BEL_NIGHTMARE = [g(1, 30000, 9600, [45, 135], [70, 210]), g(2, 45000, 14400, [70, 210], [110, 330], [m('TUNE_WEAPON', 2), m('TUNE_ARMOR', 6)])];
// 마스터 2관문의 무기 조율석은 창에 개수가 안 찍혀 있어 1개로 읽었다
const BEL_MASTER = [g(1, 24800, 7940, [40, 120], [65, 195]), g(2, 37200, 11900, [60, 180], [90, 270], [m('TUNE_WEAPON', 1), m('TUNE_ARMOR', 3)])];
const BEL_HARD = [g(1, 20000, 6400, [35, 105], [60, 180]), g(2, 30000, 9600, [50, 150], [80, 240])];
const BEL_NORMAL = [g(1, 16000, 5120, [20, 60], [30, 90]), g(2, 24000, 7680, [30, 90], [50, 150])];

const CERKA = { group: '세르카', excelName: '세르카', image: '/raids/cerka.webp', gear: ['악세'] as RaidGear[] };
// 나이트메어 2관문 클리어 보상에는 장비 1종이 더 있다(이름 미확인 — 표에는 넣지 않았다)
const CERKA_NIGHTMARE = [g(1, 25600, 8190, [40, 120], [70, 210]), g(2, 38400, 12290, [60, 180], [90, 270], [m('TUNE_RELIC', 2), m('TUNE_ACC', 6)])];
const CERKA_MASTER = [g(1, 20000, 6400, [35, 105], [60, 180]), g(2, 30000, 9600, [50, 150], [80, 240])];
const CERKA_HARD = [g(1, 16500, 5280, [20, 60], [35, 105]), g(2, 25500, 8160, [30, 90], [50, 150])];
const CERKA_NORMAL = [g(1, 13500, 4320, [15, 45], [30, 90]), g(2, 16500, 5280, [25, 75], [40, 120])];

const CATH = { group: '성당', excelName: '지평의 성당', image: '/raids/cathedral-2.webp', gear: ['장비', '악세'] as RaidGear[] };
const CATH_MASTER = [g(1, 20000, 6400, [35, 105], [60, 180]), g(2, 30000, 9600, [50, 150], [80, 240])];
const CATH_HARD = [g(1, 16000, 5120, [20, 60], [35, 105]), g(2, 24000, 7680, [30, 90], [50, 150])];
const CATH_NORMAL = [g(1, 13500, 4320, [15, 45], [30, 90]), g(2, 16500, 5280, [25, 75], [40, 120])];

// 같은 그룹 · 같은 레벨에서는 파티 모드가 먼저 온다 — 자동 선택(lib/raid-gold.ts)이 유통 골드가 있는 쪽을 먼저 집는다
export const RAID_TABLE: RaidTableEntry[] = [
  raid({ ...BEL, name: '벨가르딘 나메', difficulty: '나이트메어', mode: '파티', level: 1790, power: 8800, bound: 0, gearGrade: ['유물', '고대'], gates: BEL_NIGHTMARE }),
  raid({ ...BEL, name: '벨가르딘 마스터', difficulty: '마스터', mode: '파티', level: 1765, power: 5700, bound: 0.25, gearGrade: ['전설', '고대'], gates: BEL_MASTER }),
  raid({ ...BEL, name: '벨가르딘 동료 마스터', difficulty: '동료 마스터', mode: '동료', level: 1765, power: 5700, bound: 1, gearGrade: ['전설', '고대'], gates: BEL_MASTER }),
  raid({ ...BEL, name: '벨가르딘 하드', difficulty: '하드', mode: '파티', level: 1740, power: 3400, bound: 0.5, gearGrade: ['영웅', '전설'], gates: BEL_HARD }),
  raid({ ...BEL, name: '벨가르딘 동료 하드', difficulty: '동료 하드', mode: '동료', level: 1740, power: 3400, bound: 1, gearGrade: ['영웅', '전설'], gates: BEL_HARD }),
  raid({ ...BEL, name: '벨가르딘 노말', difficulty: '노말', mode: '동료', level: 1715, power: 2000, bound: 1, gearGrade: ['희귀', '영웅'], gates: BEL_NORMAL }),

  raid({ ...CERKA, name: '세르카 나메', difficulty: '나이트메어', mode: '파티', level: 1765, power: 6900, bound: 0.25, gearGrade: ['유물', '고대'], gates: CERKA_NIGHTMARE }),
  raid({ ...CERKA, name: '세르카 마스터', difficulty: '마스터', mode: '파티', level: 1740, power: 4400, bound: 0.5, gearGrade: ['전설', '유물'], gates: CERKA_MASTER }),
  raid({ ...CERKA, name: '세르카 동료 마스터', difficulty: '동료 마스터', mode: '동료', level: 1740, power: 4400, bound: 1, gearGrade: ['전설', '유물'], gates: CERKA_MASTER }),
  raid({ ...CERKA, name: '세르카 하드', difficulty: '하드', mode: '파티', level: 1715, power: 2650, bound: 0.75, gearGrade: ['영웅', '전설'], gates: CERKA_HARD }),
  raid({ ...CERKA, name: '세르카 동료 하드', difficulty: '동료 하드', mode: '동료', level: 1715, power: 2650, bound: 1, gearGrade: ['영웅', '전설'], gates: CERKA_HARD }),
  raid({ ...CERKA, name: '세르카 노말', difficulty: '노말', mode: '동료', level: 1700, power: 1250, bound: 1, gearGrade: ['희귀', '영웅'], gates: CERKA_NORMAL }),

  // 지평의 성당 — 파티 · 동료 어느 쪽으로 가도 전액 귀속이고 보상이 같아 난이도당 한 줄
  raid({ ...CATH, name: '성당 마스터', difficulty: '마스터', mode: '파티·동료', level: 1740, power: 3900, bound: 1, gearGrade: ['영웅', '전설'], gates: CATH_MASTER }),
  raid({ ...CATH, name: '성당 하드', difficulty: '하드', mode: '파티·동료', level: 1715, power: 2350, bound: 1, gearGrade: ['영웅', '전설'], gates: CATH_HARD }),
  raid({ ...CATH, name: '성당 노말', difficulty: '노말', mode: '동료', level: 1700, power: 1000, bound: 1, gearGrade: ['희귀', '영웅'], gates: CATH_NORMAL }),
];

// ─── 파생 헬퍼 ───

const coreOf = (e: RaidTableEntry) =>
  e.gates[0].clear.find(mat => mat.itemName === MATERIAL_NAMES.CERKA_CORE)?.amount ?? 0;

// 레이드별 관문당 코어 획득량 (더보기 안 할 때 기준) — 코어 주는 레이드만 포함
export const CORE_PER_GATE: Record<string, number> = Object.fromEntries(
  RAID_TABLE.filter(e => coreOf(e) > 0).map(e => [e.name, coreOf(e)])
);

// 코어를 주는 레이드 그룹 (테이블 순서 유지)
export const CORE_RAID_GROUPS: string[] = [...new Set(
  RAID_TABLE.filter(e => coreOf(e) > 0).map(e => e.group)
)];

// ─────────────────────────────────────────────────────────────────────────────
// 레이드 외 콘텐츠 (일일 숙제 · 주간 콘텐츠)
// ─────────────────────────────────────────────────────────────────────────────
//
// label 은 정식 명칭, short 는 좁은 칸에서 쓰는 축약 표기다.
// (마이페이지·달력은 short, 계산 로직·시뮬은 label 을 쓴다)

export type ContentMaterial = {
  image: string;
  label: string;
  short: string;
  amount: number;
};

export type ContentTier = {
  minLevel: number;
  label: string; // 예: '1750 균열'
  materials: ContentMaterial[];
};

const IMG = {
  destructionCrystal: '/top-destiny-destruction-stone5.webp',
  guardianCrystal: '/top-destiny-guardian-stone5.webp',
  greatBreakthrough: '/top-destiny-breakthrough-stone5.webp',
  destruction: '/destiny-destruction-stone5-v2.webp',
  guardian: '/destiny-guardian-stone5-v2.webp',
  breakthrough: '/destiny-breakthrough-stone5.webp',
  fragment: '/destiny-shard-bag-large5.webp',
  gem: '/1fpqrjqghk.webp',
  lava: '/breath-lava5.webp',
  glacier: '/breath-glacier5.webp',
  gold: '/gold.webp',
  blessing: '/cjstkd.webp',
  shilling: '/shilling.webp',
};

const mat = (image: string, label: string, short: string, amount: number): ContentMaterial =>
  ({ image, label, short, amount });

// ── 균열 / 전선 (카오스 던전) — 1회(휴게 미적용) 기준, 레벨 내림차순 ──
export const RIFT_TIERS: ContentTier[] = [
  // 1770: 2026-08-09 재정리한 표본 평균으로 교체. 직전 08-05 값(파괴석 결정 558)은 시트 평균이
  // 휴게 판 기록 오류로 낮게 잡혀 2판만으로 보정했던 추정치였다. 실링은 시세 없음(0골드 환산).
  { minLevel: 1770, label: '1770 균열', materials: [
    mat(IMG.destructionCrystal, '파괴석 결정', '파괴석 결정', 463.7),
    mat(IMG.guardianCrystal, '수호석 결정', '수호석 결정', 1477.9),
    mat(IMG.greatBreakthrough, '위대한 돌파석', '위대한 돌파석', 27.3),
    mat(IMG.fragment, '운명의 파편', '파편', 59777.7),
    mat(IMG.shilling, '실링', '실링', 221768.8),
  ] },
  // 1750: 2026-08-09 재정리한 표본 평균(파괴석 결정은 49판 실측, 표본표준편차 약 124 → 평균의 95% 구간 ±35)
  { minLevel: 1750, label: '1750 균열', materials: [
    mat(IMG.destructionCrystal, '파괴석 결정', '파괴석 결정', 417.9),
    mat(IMG.guardianCrystal, '수호석 결정', '수호석 결정', 1178.7),
    mat(IMG.greatBreakthrough, '위대한 돌파석', '위대한 돌파석', 19.7),
    mat(IMG.fragment, '운명의 파편', '파편', 55730.5),
  ] },
  { minLevel: 1730, label: '1730 균열', materials: [
    mat(IMG.destructionCrystal, '파괴석 결정', '파괴석 결정', 361.5),
    mat(IMG.guardianCrystal, '수호석 결정', '수호석 결정', 1092.2),
    mat(IMG.greatBreakthrough, '위대한 돌파석', '위대한 돌파석', 17.7),
    mat(IMG.fragment, '운명의 파편', '파편', 43801.2),
  ] },
  { minLevel: 1720, label: '1720 전선', materials: [
    mat(IMG.destruction, '파괴석', '파괴석', 745.8),
    mat(IMG.guardian, '수호석', '수호석', 2058.2),
    mat(IMG.breakthrough, '돌파석', '돌파석', 47),
    mat(IMG.fragment, '운명의 파편', '파편', 40311.9),
  ] },
  { minLevel: 1700, label: '1700 전선', materials: [
    mat(IMG.destruction, '파괴석', '파괴석', 593.9),
    mat(IMG.guardian, '수호석', '수호석', 1733.4),
    mat(IMG.breakthrough, '돌파석', '돌파석', 41.3),
    mat(IMG.fragment, '운명의 파편', '파편', 33557),
  ] },
  { minLevel: 1680, label: '1680 전선', materials: [
    mat(IMG.destruction, '파괴석', '파괴석', 416.7),
    mat(IMG.guardian, '수호석', '수호석', 1190.3),
    mat(IMG.breakthrough, '돌파석', '돌파석', 36.2),
    mat(IMG.fragment, '운명의 파편', '파편', 32445.4),
  ] },
];

// ── 가디언 토벌 — 1회 기준 ──
export const GUARDIAN_TIERS: ContentTier[] = [
  // 1770: 2026-08-09 재정리한 표본 평균. 지급은 2레벨 보석이라 1회 5.4개 → 1레벨 ×3 환산 16.2.
  { minLevel: 1770, label: '1770 가토', materials: [
    mat(IMG.gem, '1레벨 보석', '1레벨 보석', 16.2),
    mat(IMG.shilling, '실링', '실링', 58376.9),
  ] },
  { minLevel: 1750, label: '1750 가토', materials: [mat(IMG.gem, '1레벨 보석', '1레벨 보석', 11.8)] },
  { minLevel: 1730, label: '1730 가토', materials: [mat(IMG.gem, '1레벨 보석', '1레벨 보석', 10.5)] },
  { minLevel: 1720, label: '1720 가토', materials: [mat(IMG.gem, '1레벨 보석', '1레벨 보석', 6.4)] },
  { minLevel: 1700, label: '1700 가토', materials: [mat(IMG.gem, '1레벨 보석', '1레벨 보석', 5.3)] },
  { minLevel: 1680, label: '1680 가토', materials: [mat(IMG.gem, '1레벨 보석', '1레벨 보석', 5.2)] },
];

// ── 카오스 게이트 / 필드보스 — 원정대 공통(1캐릭만), 1회 기준 + 주간 발생 요일 ──
export type EventTierKey = '1730' | '1750' | '1770';

// 티어 전체를 훑어야 하는 소비처(주간 보상표·앱 생성 스크립트)가 쓰는 목록 — 티어를 늘리면 여기도 늘린다
export const EVENT_TIER_KEYS: readonly EventTierKey[] = ['1730', '1750', '1770'];

export type EventContent = {
  key: string;
  name: string;
  shortName: string;
  image: string;
  color: string;
  perWeek: number;  // 주간 발생 횟수
  days: number[];   // 발생 요일 (0=일 ~ 6=토)
  gold: Record<EventTierKey, number>;      // 회당 귀속 골드
  byTier: Record<EventTierKey, ContentMaterial[]>;
};

// 순서는 마이페이지·앱 카드 노출 순서다 (필드보스 → 카오스 게이트)
export const EVENT_CONTENTS: EventContent[] = [
  {
    key: 'boss', name: '필드보스', shortName: '필보', image: '/content/field-boss.webp',
    color: '#b91c1c', perWeek: 3, days: [2, 5, 0],
    gold: { '1730': 0, '1750': 0, '1770': 0 },
    byTier: {
      '1730': [
        mat(IMG.destructionCrystal, '파괴석 결정', '파결', 486.3),
        mat(IMG.guardianCrystal, '수호석 결정', '수결', 1484.4),
        mat(IMG.greatBreakthrough, '위대한 돌파석', '위돌', 41.1),
        mat(IMG.lava, '용숨', '용숨', 3),
        mat(IMG.glacier, '빙숨', '빙숨', 3),
        mat(IMG.gem, '1레벨 보석', '보석', 21),
        mat(IMG.blessing, '천상 입장권', '천상',0.5),
      ],
      '1750': [
        mat(IMG.destructionCrystal, '파괴석 결정', '파결', 699.3),
        mat(IMG.guardianCrystal, '수호석 결정', '수결', 2077.3),
        mat(IMG.greatBreakthrough, '위대한 돌파석', '위돌', 51),
        mat(IMG.lava, '용숨', '용숨', 3),
        mat(IMG.glacier, '빙숨', '빙숨', 3),
        mat(IMG.gem, '1레벨 보석', '보석', 21),
        mat(IMG.blessing, '천상 입장권', '천상',0.5),
      ],
      // 1770: 2026-08-09 실측. 용숨·빙숨·보석·천상은 1750과 동일하고 재련 재료만 늘었다.
      '1770': [
        mat(IMG.destructionCrystal, '파괴석 결정', '파결', 997.5),
        mat(IMG.guardianCrystal, '수호석 결정', '수결', 2922.5),
        mat(IMG.greatBreakthrough, '위대한 돌파석', '위돌', 59.5),
        mat(IMG.lava, '용숨', '용숨', 3),
        mat(IMG.glacier, '빙숨', '빙숨', 3),
        mat(IMG.gem, '1레벨 보석', '보석', 21),
        mat(IMG.blessing, '천상 입장권', '천상',0.5),
      ],
    },
  },
  {
    key: 'gate', name: '카오스 게이트', shortName: '카게', image: '/content/chaos-gate.webp',
    color: '#6b21a8', perWeek: 4, days: [1, 4, 6, 0],
    gold: { '1730': 3500, '1750': 5000, '1770': 7000 },
    byTier: {
      '1730': [
        mat(IMG.lava, '용숨', '용숨', 6),
        mat(IMG.glacier, '빙숨', '빙숨', 6),
        mat(IMG.gold, '귀속골드', '귀속골드', 3500),
        mat(IMG.fragment, '운명의 파편', '운파', 12000),
        mat(IMG.gem, '1레벨 보석', '보석', 6),
      ],
      '1750': [
        mat(IMG.lava, '용숨', '용숨', 7),
        mat(IMG.glacier, '빙숨', '빙숨', 7),
        mat(IMG.gold, '귀속골드', '귀속골드', 5000),
        mat(IMG.fragment, '운명의 파편', '운파', 13500),
        mat(IMG.gem, '1레벨 보석', '보석', 7),
      ],
      // 1770: 2026-08-09 실측. gold 필드(귀속골드 7000)와 아래 귀속골드 mat 은 같은 값을 유지해야 한다.
      '1770': [
        mat(IMG.lava, '용숨', '용숨', 8),
        mat(IMG.glacier, '빙숨', '빙숨', 8),
        mat(IMG.gold, '귀속골드', '귀속골드', 7000),
        mat(IMG.fragment, '운명의 파편', '운파', 15000),
        mat(IMG.gem, '1레벨 보석', '보석', 8),
      ],
    },
  },
];

// ── 할의 모래시계 — 주 1회, 보상강화 0(기본)~5 ──
// 인게임 확인: 모든 티어에서 값 = 0단계값 × (단계+1). 1730·1750은 2026-07-27 전 단계 대조,
// 1770은 2026-08-05 5단계 관측값(3레벨 보석 42·위돌 90·용숨 84·빙숨 84)을 ÷6 역산해 채웠다.
// 보석은 지급 등급이 달라(1730=2레벨, 1750·1770=3레벨) 1레벨 환산 배수를 따로 둔다.
export type SandRow = { gems: number; stones: number; lavaBreath: number; glacierBreath: number };
// 필보·카게와 티어 구간이 같아졌다 (별칭 유지 — 소비처가 이 이름으로 import 한다)
export type SandTierKey = EventTierKey;

export const SAND_TABLE: Record<SandTierKey, SandRow[]> = {
  '1770': [
    { gems: 7, stones: 15, lavaBreath: 14, glacierBreath: 14 },
    { gems: 14, stones: 30, lavaBreath: 28, glacierBreath: 28 },
    { gems: 21, stones: 45, lavaBreath: 42, glacierBreath: 42 },
    { gems: 28, stones: 60, lavaBreath: 56, glacierBreath: 56 },
    { gems: 35, stones: 75, lavaBreath: 70, glacierBreath: 70 },
    { gems: 42, stones: 90, lavaBreath: 84, glacierBreath: 84 },
  ],
  '1750': [
    { gems: 6, stones: 12, lavaBreath: 12, glacierBreath: 12 },
    { gems: 12, stones: 24, lavaBreath: 24, glacierBreath: 24 },
    { gems: 18, stones: 36, lavaBreath: 36, glacierBreath: 36 },
    { gems: 24, stones: 48, lavaBreath: 48, glacierBreath: 48 },
    { gems: 30, stones: 60, lavaBreath: 60, glacierBreath: 60 },
    { gems: 36, stones: 72, lavaBreath: 72, glacierBreath: 72 },
  ],
  '1730': [
    { gems: 15, stones: 10, lavaBreath: 10, glacierBreath: 10 },
    { gems: 30, stones: 20, lavaBreath: 20, glacierBreath: 20 },
    { gems: 45, stones: 30, lavaBreath: 30, glacierBreath: 30 },
    { gems: 60, stones: 40, lavaBreath: 40, glacierBreath: 40 },
    { gems: 75, stones: 50, lavaBreath: 50, glacierBreath: 50 },
    { gems: 90, stones: 60, lavaBreath: 60, glacierBreath: 60 },
  ],
};

// 모래시계 보석 1레벨 환산 배수 (1730=2레벨 ×3, 1750·1770=3레벨 ×9)
export const SAND_GEM_TO_LV1: Record<SandTierKey, number> = { '1730': 3, '1750': 9, '1770': 9 };

// 거래소에 상장되지 않아 시세 추적이 안 되는 재화의 고정 단가.
// 시세가 붙는 재화는 PriceContext 에서 실시간으로 가져오고, 여기 있는 것만 고정값을 쓴다.
export const FIXED_PRICES: Record<string, number> = {
  '천상 입장권': 3000,
};

// ── 가디언 토벌 주간 로테이션 ──
// 인게임 실측 순환 15종 (2026-08-15 캡쳐 대조). 레벨 고정 가디언 4종도 순환에 포함된다.
export const GUARDIAN_ROTATION = [
  { name: '루멘칼리고', element: '암구', image: '/guardians/lumencaligo.webp' },
  { name: '가르가디스', element: '토구', image: '/guardians/gargadeth.webp' },
  { name: '스콜라키아', element: '토구', image: '/guardians/skolakia.webp' },
  { name: '크라티오스', element: '뇌구', image: '/guardians/kratios.webp' },
  { name: '아게오로스', element: '세구', image: '/guardians/ageoros.webp' },
  { name: '드렉탈라스', element: '화구', image: '/guardians/drextalas.webp' },
  { name: '소나벨', element: '암구', image: '/guardians/sonavel.webp' },
  { name: '베스칼', element: '화구', image: '/guardians/vescal.webp' },
  { name: '쿤겔라니움', element: '뇌구', image: '/guardians/kungelanium.webp' },
  { name: '하누마탄', element: '무속성', image: '/guardians/hanumatan.webp' },
  { name: '데스칼루다', element: '수구', image: '/guardians/deskaluda.webp' },
  { name: '이그렉시온', element: '화구', image: '/guardians/igrexion.webp' },
  { name: '벨가누스', element: '세구', image: '/guardians/velganos.webp' },
  { name: '아카테스', element: '암구', image: '/guardians/akates.webp' },
  { name: '엘버하스틱', element: '수구', image: '/guardians/elberhastic.webp' },
];

export const GUARDIAN_FIXED = [
  { minLevel: 1720, name: '크라티오스', element: '뇌구', image: '/guardians/kratios.webp' },
  { minLevel: 1700, name: '드렉탈라스', element: '화구', image: '/guardians/drextalas.webp' },
  { minLevel: 1680, name: '스콜라키아', element: '토구', image: '/guardians/skolakia.webp' },
  { minLevel: 1640, name: '아게오로스', element: '세구', image: '/guardians/ageoros.webp' },
];

// 기준주(수) = 루멘칼리고(인덱스 0) — 2026-08-12 주 실측
export const GUARDIAN_REF_WEEK = '2026-08-12';

// ── 레이드 그룹 카드 이미지 ──
export const RAID_CARD_IMAGES: Record<string, string> = {
  '벨가르딘': '/raids/belgardin.webp',
  '지평의 성당': '/raids/cathedral-2.webp',
  '성당': '/raids/cathedral-2.webp',
  '세르카': '/raids/cerka2.webp',
  '종막': '/raids/abrelshud.webp',
  '4막': '/raids/illiakan.webp',
  '3막': '/raids/ivory-tower.webp',
  '2막': '/raids/kazeros.webp',
  '1막': '/raids/aegir.webp',
  '서막': '/raids/echidna.webp',
  '베히모스': '/raids/behemoth.webp',
};

// ── 공통 헬퍼 ──

// 선택 레벨에 맞는 티어 (가장 높은 minLevel ≤ level). 하한 미만이면 null.
export function findTier(tiers: ContentTier[], level: number): ContentTier | null {
  return tiers.find(t => level >= t.minLevel) ?? null;
}

export const eventTierOf = (level: number): EventTierKey =>
  level >= 1770 ? '1770' : level >= 1750 ? '1750' : '1730';

// 모래시계도 티어 구간이 같다 (별칭 유지 — 소비처가 이 이름으로 import 한다)
export const sandTierOf = (level: number): SandTierKey => eventTierOf(level);

// 모래시계 1회 보상 (보석은 1레벨 환산). 단계는 0~5.
export function getSandMaterials(tier: SandTierKey, enhance: number): ContentMaterial[] {
  const row = SAND_TABLE[tier][Math.max(0, Math.min(5, enhance))];
  return [
    mat(IMG.gem, '1레벨 보석', '보석', row.gems * SAND_GEM_TO_LV1[tier]),
    mat(IMG.greatBreakthrough, '위대한 돌파석', '위돌', row.stones),
    mat(IMG.lava, '용숨', '용숨', row.lavaBreath),
    mat(IMG.glacier, '빙숨', '빙숨', row.glacierBreath),
  ];
}
