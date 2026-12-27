// 성장 시뮬 (연마 · 재련 · 마력 주입) — 데이터
// 출처: 2026-11-20 On-Air 방송 화면(docs/season3-onair-2026-11-20/img/06~08)과 방송 자막(같은 폴더 transcript.txt)
// [확정] = 방송에서 나온 값 / [예시] = 공식 수치 미공개라 임시로 넣은 값 (공개되면 이 파일만 교체)
// 11-25 공식 공지(docs/season3-notice-2026-11-25)에도 확률 · 비용 · 옵션 수치는 없다 — 업데이트 노트에서 나올 예정

import { SUCCESSION_BASE_PROBABILITY, JANGIN_ACCUMULATE_DIVIDER } from '@/lib/refiningData';

// 재련 재료 3종은 사이트에 있던 깨끗한 원본(webp), 나머지는 방송 캡쳐에서 잘라낸 것(png)
// 사이트가 png·webp 를 1년 고정 캐시(immutable)로 내보내서, 같은 이름으로 그림을 바꾸면 브라우저가 옛 그림을 계속 쓴다.
// 그림을 교체할 때마다 이 숫자를 올린다.
const ICON_VER = 5;
export const ICON = (name: string) => `/growth/${name}${name.startsWith("stone_") ? ".webp" : ".png"}?v=${ICON_VER}`;

// ---------- 공통 슬롯 ----------
export interface SlotDef {
  key: string;
  label: string;      // 슬롯 이름 (투구)
  itemName: string;   // 장비 이름 (운명의 투구)
  icon: string;
  group: string;      // 왼쪽 목록 묶음 제목
}

export const EQUIP_SLOTS: SlotDef[] = [
  { key: 'weapon', label: '무기', itemName: '운명의 한손검', icon: 'weapon', group: '무기' },
  { key: 'wangap', label: '완갑', itemName: '운명의 완갑', icon: 'wangap', group: '무기' },
  { key: 'helmet', label: '투구', itemName: '운명의 투구', icon: 'helmet', group: '방어구' },
  { key: 'shoulder', label: '견갑', itemName: '운명의 견갑', icon: 'shoulder', group: '방어구' },
  { key: 'chest', label: '상의', itemName: '운명의 상의', icon: 'chest', group: '방어구' },
  { key: 'belt', label: '허리띠', itemName: '운명의 허리띠', icon: 'belt', group: '방어구' },
  { key: 'pants', label: '하의', itemName: '운명의 하의', icon: 'pants', group: '방어구' },
  { key: 'gloves', label: '장갑', itemName: '운명의 장갑', icon: 'gloves', group: '방어구' },
];

export const ACC_SLOTS: SlotDef[] = [
  { key: 'necklace', label: '목걸이', itemName: '운명의 목걸이', icon: 'necklace', group: '장신구' },
  { key: 'earring1', label: '귀걸이', itemName: '운명의 귀걸이', icon: 'earring', group: '장신구' },
  { key: 'earring2', label: '귀걸이', itemName: '운명의 귀걸이', icon: 'earring', group: '장신구' },
  { key: 'ring1', label: '반지', itemName: '운명의 반지', icon: 'ring', group: '장신구' },
  { key: 'ring2', label: '반지', itemName: '운명의 반지', icon: 'ring', group: '장신구' },
];

export const INFUSE_SLOTS: SlotDef[] = [
  { key: 'relic', label: '성물 슬롯', itemName: '성물 슬롯', icon: 'relic', group: '보구' },
  { key: 'seal', label: '인장 슬롯', itemName: '인장 슬롯', icon: 'seal', group: '보구' },
  { key: 'necklace', label: '목걸이 슬롯', itemName: '목걸이 슬롯', icon: 'necklace', group: '장신구' },
  { key: 'earring1', label: '귀걸이 슬롯', itemName: '귀걸이 슬롯', icon: 'earring', group: '장신구' },
  { key: 'earring2', label: '귀걸이 슬롯', itemName: '귀걸이 슬롯', icon: 'earring', group: '장신구' },
  { key: 'ring1', label: '반지 슬롯', itemName: '반지 슬롯', icon: 'ring', group: '장신구' },
  { key: 'ring2', label: '반지 슬롯', itemName: '반지 슬롯', icon: 'ring', group: '장신구' },
  { key: 'bracelet', label: '팔찌 슬롯', itemName: '팔찌 슬롯', icon: 'bracelet', group: '장신구' },
];

// ---------- 연마 ----------
// [확정] 등급 고급~고대, 연마 0~5회, 회당 +5. 이관표(img/10)와 화면 예시(고대 4→5단계 1820→1825)가 이 식으로 맞는다.
export const GRADES = ['고급', '희귀', '영웅', '전설', '유물', '고대'] as const;
export const GRADE_COLORS = ['#7fb0ff', '#58a6ff', '#c07cff', '#ffb43a', '#ff7a3d', '#e6d3a3'];
export const MAX_POLISH = 5;
export const itemLevelOf = (grade: number, polish: number) => 1675 + grade * 25 + polish * 5;

// [예시] 화면의 4→5단계 값(연마 10,000골드, 재료 장비 1개)을 전 단계에 그대로 씀
export const POLISH_GOLD = 10000;
export const POLISH_MAT_COUNT = 1;
// [예시] 효과 변환: 재료 1개 + 500골드 (화면 값)
export const CONVERT_GOLD = 500;
export const CONVERT_MAT_COUNT = 1;

// 2026-12-23 인게임 · 공지 화면의 대상별 비용 (docs/season3-patchnote-2026-12-23 img/03~05, 21, 32, 33)
// kind: weapon = 무기 · 완갑 / armor = 방어구 6칸 / acc = 장신구 / relic = 보구(성물 · 인장)
export type PolishKind = 'weapon' | 'armor' | 'acc' | 'relic';
// [화면] 고대 무기 0→1 · 고대 완갑 3→4 = 15,000 / 고대 허리띠 3→4 = 4,500 / 고대 장신구 3→4 = 4,500 / 유물 장신구 3→4 = 1,500
//        에스더 무기 3→4 = 10,000 (재료는 에스더의 기운 12 + 로맨틱 재료 키트 3,700)
// [예시] 그 밖의 등급 · 보구는 화면이 없어 가까운 값을 쓴다. 단계별로 값이 다른지도 아직 모른다(무기 쪽은 0→1 과 3→4 가 같았다)
export const POLISH_GOLD_ESTHER = 10000;
export const polishGoldOf = (kind: PolishKind, ancient: boolean) =>
  kind === 'weapon' ? (ancient ? 15000 : 5000) : ancient ? 4500 : 1500;
// [화면] 효과 변환 = 조율석 1개 + 골드. 무기 · 완갑(고대 무기 조율석) 1,000 / 방어구(고대 방어구 조율석) 300 / 장신구(고대 장신구 조율석) 300
// [예시] 보구는 화면이 없어 장신구 값을 쓴다
export const convertGoldOf = (kind: PolishKind) => (kind === 'weapon' ? 1000 : 300);
export const TUNE_STONE: Record<PolishKind, { icon: string; name: string }> = {
  weapon: { icon: 'tune_weapon', name: '고대 무기 조율석' },
  armor: { icon: 'tune_blue', name: '고대 방어구 조율석' },
  acc: { icon: 'tune_acc', name: '고대 장신구 조율석' },
  relic: { icon: 'tune_purple', name: '고대 보구 조율석' }, // 그림은 사용자 확인(2026-12-23). 정식 이름은 다른 조율석의 형식을 따른 것
};
// [확정] 번뜩임이 뜬 줄은 그때부터 옵션 수치가 항상 최고값만 나온다 (방송 0:56)
// [확정] 번뜩임이 뜰 확률 5.0000% — 효과가 정해질 때마다(연마로 줄이 열릴 때 · 효과 변환) 판정한다 (공식 확률 공개 "장비, 장신구 연마")
export const FLASH_CHANCE = 0.05;

export interface PolishOptionDef { name: string; min: number; max: number; pct?: boolean; }
// [예시] 옵션 풀 — 화면에 나온 4종. 치명 · 특화 · 신속은 2부에서 아크 패시브 포인트로 나누므로(11-25 공지) 넣지 않는다
export const POLISH_OPTION_POOL: PolishOptionDef[] = [
  { name: '힘 / 민첩 / 지능', min: 4000, max: 20000 },
  { name: '최대 생명력', min: 100, max: 800 },
  { name: '극대화', min: 15, max: 120 },
  { name: '무력화 피해', min: 0.05, max: 0.5, pct: true },
];

// [확정] 연마 효과표 — 공식 확률 공개 "장비, 장신구 연마" (2026-12-23 08:00). 재련 페이지가 쓴다
//   · 효과 줄은 티어 4 고대 장비 · 장신구와 티어 4 에스더 무기에만 있고, 연마할 때마다 1줄씩 열린다
//   · 줄 위치로 풀이 갈린다: 1 · 2 · 4번째 줄(normal) / 3 · 5번째 줄(special). 5줄의 종류 · 수치는 겹칠 수 있다
//   · chance = 그 풀 안에서의 등장 확률, min ~ max = 하급 ~ 상급 수치, flash = 번뜩임(최고) 수치
//   · 번뜩임이 아니면 하급 ~ 상급 구간을 5분할한 경계값 중 하나가 같은 확률로 나온다
//     (양 끝을 포함한 6개 값으로 봤다 — 화면의 +160 · +240 · +400, +0.08 · +0.09 · +0.11% 가 이 계산과 맞는다)
//   · %수치는 소수 셋째 자리에서, 그 밖은 소수 첫째 자리에서 버린다
//   · 서포터는 극대화 → 가호, 숙련도 → 성흔
export interface PolishEffectDef { name: string; chance: number; min: number; max: number; flash: number; pct?: boolean; }
export type PolishLinePool = Record<'normal' | 'special', PolishEffectDef[]>;
export const POLISH_VALUE_STEPS = 5;
// big = 무기 · 완갑 · 보구(성물 · 인장) / 아니면 방어구 6종 · 장신구 6종. special = 3 · 5번째 줄에만 나오는 효과 이름
const polishLinePool = (big: boolean, special: string): PolishLinePool => (big ? {
  normal: [
    { name: '무기 공격력', chance: 0.05, min: 0.3, max: 0.6, flash: 0.9, pct: true },
    { name: '기본 공격력', chance: 0.08, min: 600, max: 1200, flash: 1800 },
    { name: '힘 / 민첩 / 지능', chance: 0.12, min: 3900, max: 7800, flash: 11700 },
    { name: '최대 마나', chance: 0.25, min: 9, max: 24, flash: 36 },
    { name: '최대 생명력', chance: 0.25, min: 500, max: 1000, flash: 1500 },
    { name: '무력화 피해', chance: 0.25, min: 0.17, max: 0.33, flash: 0.5, pct: true },
  ],
  special: [
    { name: special, chance: 0.05, min: 15, max: 30, flash: 45 },
    { name: '무기 공격력', chance: 0.08, min: 0.4, max: 0.8, flash: 1.2, pct: true },
    { name: '기본 공격력', chance: 0.12, min: 600, max: 1200, flash: 1800 },
    { name: '최대 마나', chance: 0.25, min: 19, max: 48, flash: 72 },
    { name: '최대 생명력', chance: 0.25, min: 1000, max: 2000, flash: 3000 },
    { name: '무력화 피해', chance: 0.25, min: 0.33, max: 0.67, flash: 1, pct: true },
  ],
} : {
  normal: [
    { name: '무기 공격력', chance: 0.05, min: 0.1, max: 0.2, flash: 0.3, pct: true },
    { name: '기본 공격력', chance: 0.08, min: 200, max: 400, flash: 600 },
    { name: '힘 / 민첩 / 지능', chance: 0.12, min: 1300, max: 2600, flash: 3900 },
    { name: '최대 마나', chance: 0.25, min: 3, max: 8, flash: 12 },
    { name: '최대 생명력', chance: 0.25, min: 160, max: 330, flash: 500 },
    { name: '무력화 피해', chance: 0.25, min: 0.05, max: 0.11, flash: 0.17, pct: true },
  ],
  special: [
    { name: special, chance: 0.05, min: 5, max: 10, flash: 15 },
    { name: '무기 공격력', chance: 0.08, min: 0.13, max: 0.26, flash: 0.4, pct: true },
    { name: '기본 공격력', chance: 0.12, min: 200, max: 400, flash: 600 },
    { name: '최대 마나', chance: 0.25, min: 6, max: 16, flash: 24 },
    { name: '최대 생명력', chance: 0.25, min: 330, max: 660, flash: 1000 },
    { name: '무력화 피해', chance: 0.25, min: 0.11, max: 0.22, flash: 0.33, pct: true },
  ],
});
export const POLISH_EFFECTS: Record<PolishKind, PolishLinePool> = {
  weapon: polishLinePool(true, '극대화 / 가호'),      // 티어 4 에스더 무기 / 고대 무기 · 완갑
  armor: polishLinePool(false, '극대화 / 가호'),      // 고대 방어구 6종 (투구 · 견갑 · 상의 · 하의 · 장갑 · 허리띠)
  relic: polishLinePool(true, '숙련도 / 성흔'),       // 고대 성물 · 인장
  acc: polishLinePool(false, '숙련도 / 성흔'),        // 고대 장신구 6종 (목걸이 · 귀걸이 2 · 반지 2 · 팔찌)
};
// line = 0부터 센 줄 번호
export const polishPoolOf = (kind: PolishKind, line: number) => POLISH_EFFECTS[kind][line === 2 || line === 4 ? 'special' : 'normal'];
// 현재 연마 단계를 직접 고쳐 줄이 열렸을 때 보여 줄 5줄 — 각 줄의 풀 안에 있는 값만 쓴다(장신구는 화면 값)
export const POLISH_EFFECT_DEFAULTS: Record<PolishKind, { name: string; value: number }[]> = {
  weapon: Array.from({ length: 5 }, () => ({ name: '기본 공격력', value: 600 })),
  armor: Array.from({ length: 5 }, () => ({ name: '기본 공격력', value: 200 })),
  acc: [
    { name: '최대 생명력', value: 160 },
    { name: '무력화 피해', value: 0.09 },
    { name: '기본 공격력', value: 400 },
    { name: '최대 마나', value: 8 },
    { name: '숙련도 / 성흔', value: 10 },
  ],
  relic: [
    { name: '최대 생명력', value: 500 },
    { name: '무력화 피해', value: 0.17 },
    { name: '기본 공격력', value: 600 },
    { name: '최대 마나', value: 9 },
    { name: '숙련도 / 성흔', value: 15 },
  ],
};
// 화면 예시 그대로의 첫 옵션 4줄 + [예시] 5번째 줄
export const POLISH_DEFAULT_OPTIONS = [
  { name: '힘 / 민첩 / 지능', value: 15600 },
  { name: '최대 생명력', value: 500 },
  { name: '극대화', value: 75 },
  { name: '무력화 피해', value: 0.33 },
  { name: '극대화', value: 40 },
];

// ---------- 슬롯 재련 ----------
// [확정] 실패 마일리지를 없애고 처음부터 가득 찬 상태로 시작한다 (방송 1:02)
//        "25강은 지금 0.5%에서 시작해 10번 실패하면 1%까지 오르는데, 이제는 처음부터 1%"
//        → 성공률 = 현재 계승 후 기본 확률 × 2, 실패해도 더 오르지 않는다. 장인의 기운은 그대로 있다.
// [주의] 방송 화면(img/07)의 11→12단계는 5.00%로 찍혀 있어 이 규칙(10%)과 다르다. 화면은 개발 중 빌드라
//        말로 밝힌 규칙을 따랐다. 공식 확률표가 나오면 REFINE_PROB 를 그 값으로 바꿀 것.
export const REFINE_MIN = 11;
export const REFINE_MAX = 25;
// [화면] 2026-12-24 인게임(허리띠 슬롯 0 → 21단계): 0 ~ 4단계 30.00% (장인의 기운 +13.95%), 5 ~ 10단계 20.00% (+9.30%). 모두 성공률 ÷ 2.15.
//        6 · 7단계는 화면이 없지만 앞뒤(5 · 8단계)가 20% 라 20% 로 둔다.
//        11 ~ 22단계는 10 · 10 · 8 · 8 · 8 · 6 · 6 · 6 · 3 · 3 · 2 · 2% 로 아래 규칙(계승 확률 × 2)과 전부 일치한다. 23 · 24단계만 화면이 없다(규칙대로 1%).
const REFINE_PROB_SEEN: Record<number, number> = { 0: 0.3, 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.3, 5: 0.2, 6: 0.2, 7: 0.2, 8: 0.2, 9: 0.2, 10: 0.2 };
// 성공률은 무기 · 완갑 · 방어구가 따로다. 완갑은 20% 구간이 5 ~ 9단계에서 끝나고 10단계부터 10% 다
//   [화면] 2026-12-24 인게임(완갑): 10→11 · 11→12 · 12→13 모두 불씨 체크 20.00% (장인의 기운 +9.30%) = 기본 10.00%
//   [외부] 13단계부터는 화면이 없다 — slot_honing.html: 완갑은 5단계씩 30 · 20 · 10 · 6 · 3% (10 ~ 14단계 10%, 15 ~ 19단계 6%, 20 ~ 24단계 3%).
//          공지 화면(img/02)의 완갑 21→22 불씨 체크 6.00% 가 이 값(기본 3% + 불씨 3%)과 맞는다 — 예전 규칙(2%)으로는 4% 여야 해서 안 맞았다
const REFINE_PROB_SEEN_BY_KIND: Partial<Record<RefineCostKind, Record<number, number>>> = {
  wangap: {
    10: 0.1, 11: 0.1, 12: 0.1, 13: 0.1, 14: 0.1,
    15: 0.06, 16: 0.06, 17: 0.06, 18: 0.06, 19: 0.06,
    20: 0.03, 21: 0.03, 22: 0.03, 23: 0.03, 24: 0.03,
  },
};
export const refineBaseProb = (stage: number, kind?: RefineCostKind) =>
  (kind ? REFINE_PROB_SEEN_BY_KIND[kind]?.[stage] : undefined) ?? REFINE_PROB_SEEN[stage] ?? (SUCCESSION_BASE_PROBABILITY[stage] ?? 0) * 2;
export { JANGIN_ACCUMULATE_DIVIDER };
// [예시] 1회 비용 — 화면 값(재료 118 / 7, 실링 22,567, 골드 1,565)을 전 단계에 씀
export const REFINE_COST = { blue: 118, orange: 7, silver: 22567, gold: 1565 };
// [예시] 보조 재료(위대한 바늘) 20개 사용 시 기본 확률만큼 추가
export const NEEDLE_COUNT = 20;
// [역산] 선택 재료의 추가 확률 = 기본 확률 × 2.
//        공지 화면(img/02): 완갑 21→22, 불씨 체크 상태 6.00%. 무기 쪽 기본 확률이 방어구와 같은 2.00% 라면 +4.00%p 다.
//        방어구에서 바늘을 체크한 화면이 나오면 이 값을 확정할 것.
// [화면] 2026-12-24 인게임(허리띠): 바늘 체크 시 0→1 30.00% → 60.00% (장인의 기운 +27.90%), 5→6 20.00% → 40.00% (+18.60%), 20→21 3.00% → 6.00% (+2.79%). 방어구의 추가 확률 = 기본 확률 × 1 로 확정.
// [화면] 2026-12-24 인게임 영상(무기): 불씨 체크 시 14→15 · 15→16 이 16.00% (기본 8.00%), 장인의 기운 +7.44% (= 16 ÷ 2.15). 불씨도 바늘과 같이 기본 확률 × 1 추가.
//        완갑도 같다 — 7→8 · 8→9 불씨 체크 40.00% (기본 20.00%). 위 공지 화면의 완갑 21단계 6.00% 는 이 규칙이면 4.00% 여야 해서 맞지 않는다(21단계 화면이 나오면 확인할 것)
const NEEDLE_BONUS = 1, EMBER_BONUS = 1;
export const auxBonusRate = (weaponSide: boolean) => (weaponSide ? EMBER_BONUS : NEEDLE_BONUS);

// 2026-12-23 인게임 화면 (docs/season3-patchnote-2026-12-23 img/34, 35) — 방어구, 선택 재료 미체크:
//   21→22 = 2.00%, 22→23 = 2.00%, 장인의 기운 +0.93% (= 2.00 ÷ 2.15). 위 refineBaseProb 규칙(계승 확률 × 2)과 두 점 모두 일치한다.
// 1회 비용 — [화면] 값이 있는 단계는 그대로, 없는 단계는 같은 쪽의 가장 가까운 단계 값을 쓴다([예시]).
//   mat = 파괴석(무기 · 완갑) 또는 수호석(방어구), fusion = 루멘테르 융화 재료, aux = 위대한 불씨 또는 바늘
// [규칙] 11단계 이상(완갑은 전 단계)의 골드 · 융화 재료 = floor(예전 재련 표의 골드 · 상급 아비도스 × 배율).
//   예전 표 = lib/refiningData.ts SUCCESSION_*_MATERIAL_COSTS · lib/wangapData.ts (키가 도전 단계라 현재 단계 + 1 을 본다).
//   배율은 예전 기본 확률 구간마다 하나: 5% 1.2555 / 4% 1.2135 / 3% 1.1666 / 1.5% 1.0885 / 1% 1.0602 / 0.5% 1.0308, 완갑 15% 1.5165 / 10% 1.4103.
//   방어구 11 ~ 24단계 · 무기 11 ~ 19단계는 골드 · 융화 재료 41개 중 40개가 맞는다(방어구 18단계 골드만 5,191 이 아니라 5,170).
//   완갑은 반만 맞는다 — 0 ~ 3 · 7 · 21단계는 맞고 4 ~ 6 · 8 · 9단계는 규칙보다 낮거나 다르다(같은 값이 이어지는 구간). 완갑은 이 규칙으로 채우지 말 것
//   재료석 · 실링 · 선택 재료 개수는 이 규칙으로 안 나온다 — 화면 값이 필요하다.
export interface RefineCost { mat: number; fusion: number; aux: number; silver: number; gold: number; }
// 성공률(위 refineBaseProb)과 비용 모두 무기 · 완갑 · 방어구가 따로다
export type RefineCostKind = 'weapon' | 'wangap' | 'armor';
const REFINE_COST_SEEN: Record<RefineCostKind, Record<number, RefineCost>> = {
  weapon: {
    // 인게임 영상 2026-12-24 (무기 0 → 14단계 연속). 성공률 · 장인의 기운은 방어구와 전 단계 같다(30 · 20 · 10 · 8%).
    // 0 ~ 11단계는 방어구처럼 파괴석 · 실링 · 골드가 전 단계 ÷ 0.95(올림), 융화 재료 +1. 12단계부터 실링 고정
    0: { mat: 273, fusion: 10, aux: 20, silver: 43717, gold: 2888 },
    1: { mat: 288, fusion: 11, aux: 20, silver: 46018, gold: 3040 },
    2: { mat: 304, fusion: 12, aux: 20, silver: 48441, gold: 3201 },
    3: { mat: 320, fusion: 13, aux: 20, silver: 50991, gold: 3370 },
    // [계산] 4 · 6단계는 화면 글자에 가려 파괴석 · 융화 재료가 안 보였다 — 앞뒤 단계와 위 규칙으로 채운 값(실링 · 골드는 화면 값)
    4: { mat: 337, fusion: 14, aux: 20, silver: 53675, gold: 3548 },
    5: { mat: 355, fusion: 15, aux: 20, silver: 56500, gold: 3735 },
    6: { mat: 374, fusion: 16, aux: 20, silver: 59474, gold: 3932 },
    7: { mat: 394, fusion: 17, aux: 20, silver: 62605, gold: 4139 },
    8: { mat: 415, fusion: 18, aux: 20, silver: 65900, gold: 4357 },
    9: { mat: 437, fusion: 19, aux: 20, silver: 69369, gold: 4587 },
    10: { mat: 461, fusion: 20, aux: 25, silver: 73020, gold: 4829 },
    11: { mat: 486, fusion: 22, aux: 25, silver: 76864, gold: 5084 },
    12: { mat: 542, fusion: 26, aux: 25, silver: 76864, gold: 5649 },
    13: { mat: 574, fusion: 27, aux: 25, silver: 76864, gold: 6006 },
    // 14단계는 화면 글자에 가려 파괴석 · 융화 재료가 안 보였다(실링 · 골드 · 불씨는 화면 값).
    //   융화 재료 30 = [규칙] floor(예전 상급 아비도스 25 × 1.2135) — 아래 '예전 표 × 배율' 규칙.
    //   파괴석 626 = [추정] 같은 4% 구간 13 · 15단계의 비율(예전 파괴석 결정 × 0.2758)로 넣은 값, ±1 틀릴 수 있다
    14: { mat: 626, fusion: 30, aux: 25, silver: 76864, gold: 6552 },
    15: { mat: 678, fusion: 32, aux: 25, silver: 76864, gold: 7099 },   // 인게임 영상 2026-12-24 (무기)
    17: { mat: 766, fusion: 37, aux: 30, silver: 76864, gold: 8049 },   // 인게임 2026-12-24 (무기)
    19: { mat: 822, fusion: 40, aux: 30, silver: 76864, gold: 8653 },   // 인게임 영상 2026-12-24 (무기)
    // [외부] 화면이 없는 단계 — sekwahar/loa_datamining pages/slot_honing.html (2026-12-23 갱신, 클라이언트 추출값).
    //        같은 자료가 위 화면 확인 단계 전부(무기 · 완갑 · 방어구)와 한 칸도 안 틀리고 일치해서 채웠다. 추정으로 넣었던 14단계(626 / 30)도 그 자료와 같다
    16: { mat: 710, fusion: 33, aux: 30, silver: 76864, gold: 7466 },
    18: { mat: 816, fusion: 39, aux: 30, silver: 76864, gold: 8632 },
    20: { mat: 874, fusion: 42, aux: 30, silver: 78102, gold: 9252 },
    21: { mat: 902, fusion: 44, aux: 40, silver: 78102, gold: 9595 },
    22: { mat: 958, fusion: 46, aux: 40, silver: 78102, gold: 10178 },
    23: { mat: 982, fusion: 48, aux: 50, silver: 78102, gold: 10462 },
    24: { mat: 1036, fusion: 51, aux: 50, silver: 79005, gold: 11029 },
  },
  wangap: {
    // 인게임 영상 2026-12-24 (완갑 0 → 10단계 연속). 성공률은 방어구와 같다(0 ~ 4단계 30%, 5 ~ 9단계 20%).
    // 7 · 8단계 화면은 불씨를 체크한 40.00%(장인의 기운 +18.60%) — 기본 20% 의 2배. 완갑도 불씨 배율이 무기와 같다.
    // 파괴석이 4 → 5단계에서 562 → 528 로 한 번 줄고(불씨는 30 → 40개로 는다), 골드는 4 · 5단계 8,981, 7 ~ 9단계 9,604 로 같은 값이 이어진다
    0: { mat: 502, fusion: 33, aux: 30, silver: 318224, gold: 7885 },
    1: { mat: 516, fusion: 34, aux: 30, silver: 318224, gold: 8189 },
    2: { mat: 532, fusion: 36, aux: 30, silver: 318224, gold: 8507 },
    3: { mat: 546, fusion: 37, aux: 30, silver: 318224, gold: 8841 },
    4: { mat: 562, fusion: 38, aux: 30, silver: 318224, gold: 8981 },
    5: { mat: 528, fusion: 38, aux: 40, silver: 318224, gold: 8981 },
    6: { mat: 548, fusion: 39, aux: 40, silver: 318224, gold: 9337 },
    7: { mat: 566, fusion: 40, aux: 40, silver: 318224, gold: 9604 },
    8: { mat: 584, fusion: 40, aux: 40, silver: 318224, gold: 9604 },
    9: { mat: 614, fusion: 40, aux: 40, silver: 318224, gold: 9604 },
    // 인게임 2026-12-24 (완갑 10 ~ 12단계). 파괴석이 9 → 10단계에서 614 → 534 로 다시 한 번 준다(4 → 5단계와 같은 모양)
    // 세 화면 모두 불씨를 체크한 20.00%(장인의 기운 +9.30%) — 기본 10%
    10: { mat: 534, fusion: 40, aux: 40, silver: 318224, gold: 9604 },
    11: { mat: 552, fusion: 41, aux: 40, silver: 318224, gold: 9981 },
    12: { mat: 574, fusion: 42, aux: 40, silver: 318224, gold: 10370 },
    21: { mat: 652, fusion: 57, aux: 50, silver: 381575, gold: 12757 }, // 공지 화면 img/02 (완갑)
    // [외부] 화면이 없는 단계 — 무기 쪽과 같은 출처(slot_honing.html). 파괴석은 확률 구간이 바뀌는 14 → 15 · 19 → 20단계에서도 다시 준다
    13: { mat: 596, fusion: 45, aux: 40, silver: 318224, gold: 10785 },
    14: { mat: 620, fusion: 46, aux: 40, silver: 318224, gold: 10826 },
    15: { mat: 580, fusion: 46, aux: 50, silver: 318224, gold: 10826 },
    16: { mat: 602, fusion: 48, aux: 50, silver: 318224, gold: 11257 },
    17: { mat: 624, fusion: 51, aux: 50, silver: 318224, gold: 11701 },
    18: { mat: 648, fusion: 53, aux: 50, silver: 318224, gold: 12167 },
    19: { mat: 672, fusion: 54, aux: 50, silver: 318224, gold: 12267 },
    20: { mat: 630, fusion: 54, aux: 50, silver: 318224, gold: 12267 },
    22: { mat: 676, fusion: 60, aux: 50, silver: 390994, gold: 13258 },
    23: { mat: 700, fusion: 64, aux: 50, silver: 454345, gold: 13780 },
    24: { mat: 726, fusion: 67, aux: 50, silver: 465447, gold: 14325 },
  },
  armor: {
    0: { mat: 254, fusion: 2, aux: 20, silver: 26190, gold: 1747 },     // 인게임 2026-12-24 (허리띠)
    1: { mat: 268, fusion: 3, aux: 20, silver: 27569, gold: 1839 },     // 인게임 2026-12-24 (허리띠)
    2: { mat: 283, fusion: 4, aux: 20, silver: 29020, gold: 1936 },     // 인게임 2026-12-24 (허리띠)
    3: { mat: 298, fusion: 5, aux: 20, silver: 30548, gold: 2038 },     // 인게임 2026-12-24 (허리띠)
    4: { mat: 314, fusion: 6, aux: 20, silver: 32156, gold: 2146 },     // 인게임 2026-12-24 (허리띠)
    5: { mat: 331, fusion: 7, aux: 20, silver: 33849, gold: 2259 },     // 인게임 2026-12-24 (허리띠)
    // [계산] 6 · 7단계는 화면이 없다. 0 ~ 11단계는 수호석 · 실링 · 골드가 전 단계 ÷ 0.95(올림), 융화 재료가 단계 + 2 인데,
    //        5단계에서 이 규칙으로 두 번 넘긴 값이 8단계 화면 값(388 / 39,482 / 2,636)과 정확히 이어진다
    6: { mat: 349, fusion: 8, aux: 20, silver: 35631, gold: 2378 },
    7: { mat: 368, fusion: 9, aux: 20, silver: 37507, gold: 2504 },
    8: { mat: 388, fusion: 10, aux: 20, silver: 39482, gold: 2636 },    // 인게임 2026-12-24 (허리띠) — 이하 20단계까지 같은 출처
    9: { mat: 409, fusion: 11, aux: 20, silver: 41560, gold: 2775 },
    10: { mat: 431, fusion: 12, aux: 25, silver: 43748, gold: 2922 },
    11: { mat: 454, fusion: 13, aux: 25, silver: 46051, gold: 3076 },
    12: { mat: 502, fusion: 15, aux: 25, silver: 46051, gold: 3389 },
    13: { mat: 520, fusion: 15, aux: 25, silver: 46051, gold: 3579 },
    14: { mat: 574, fusion: 18, aux: 25, silver: 46051, gold: 3943 },
    15: { mat: 616, fusion: 19, aux: 25, silver: 46051, gold: 4247 },
    16: { mat: 636, fusion: 19, aux: 30, silver: 46051, gold: 4433 },
    17: { mat: 684, fusion: 22, aux: 30, silver: 46051, gold: 4783 },
    18: { mat: 718, fusion: 23, aux: 30, silver: 46051, gold: 5170 },
    19: { mat: 746, fusion: 23, aux: 30, silver: 46051, gold: 5170 },
    20: { mat: 774, fusion: 25, aux: 30, silver: 46816, gold: 5551 },
    21: { mat: 794, fusion: 26, aux: 40, silver: 46816, gold: 5778 },   // 인게임 img/35 (견갑)
    22: { mat: 842, fusion: 27, aux: 40, silver: 46816, gold: 6096 },   // 인게임 img/34 (투구)
    // [외부] 인벤 12-23 업데이트 정리글 · loasplit.co.kr/refining 에 같은 값으로 올라온 두 단계(성공률 1%, 장인의 기운 +0.46%).
    //        바늘 · 실링은 그 글에 없어 slot_honing.html 값(바늘 50개, 24단계 실링 47,380)을 넣었다 — 수호석 · 융화 재료 · 골드는 두 출처가 같다
    23: { mat: 854, fusion: 28, aux: 50, silver: 46816, gold: 6287 },
    24: { mat: 900, fusion: 30, aux: 50, silver: 47380, gold: 6597 },
  },
};
// 표에는 있지만 쓰지 않을 단계 — 지금은 없다. 무기 14(추정값) · 완갑 21(공지 화면)은 slot_honing.html 과 같은 값이라 풀었다
const REFINE_COST_UNSURE: Record<RefineCostKind, number[]> = { weapon: [], wangap: [], armor: [] };
// 그 단계의 1회 비용을 화면 값(또는 0 ~ 11단계 증가 규칙으로 정확히 계산한 값)으로 알고 있는지
export const refineCostKnown = (kind: RefineCostKind, stage: number) =>
  stage in REFINE_COST_SEEN[kind] && !REFINE_COST_UNSURE[kind].includes(stage);
export function refineCostOf(kind: RefineCostKind, stage: number): RefineCost {
  const seen = REFINE_COST_SEEN[kind];
  const stages = Object.keys(seen).map(Number);
  const nearest = stages.reduce((a, b) => (Math.abs(b - stage) < Math.abs(a - stage) ? b : a));
  return seen[nearest];
}

// ---------- 마력 주입 ----------
// [확정] 위상 1~11 (12-23 업데이트 내역 본문), 옵션 3줄, 변성 시도 3회 / [예시] 포화도 게이지 10000 (게임 화면에는 숫자가 없다)
export const MAX_PHASE = 11;
export const SATURATION_MAX = 10000;
export const INFUSE_LINES = 3;
export const TRANSMUTE_TRIES = 3;
// [예시] 비용 — 화면 값(주입 재료 10개 + 3,000골드, 변성 제어기 1개 + 750골드)
export const INFUSE_GOLD = 3000;
export const INFUSE_MAT_COUNT = 10;
export const TRANSMUTE_GOLD = 750;
export const TRANSMUTE_MAT_COUNT = 1;
// [예시] 주입 1회당 포화도 증가 범위
export const SATURATION_GAIN: [number, number] = [150, 450];
// [확정] 가끔 게이지를 다 채우지 않아도 다음 위상으로 넘어간다 (방송 1:06) / [예시] 그 확률
export const PHASE_LUCKY_CHANCE = 0.02;
// [역산] 위상 1단계당 저장 옵션 수치 +15% — 공지 화면의 "마력 효과 45% 증가"(4위상)와 3→4위상 값 세 개가 1.30 → 1.45 배로 맞는다
export const PHASE_BONUS = 0.15;
// [화면] 마력 주입 재료 — 보구(성물 · 인장) / 장신구(목걸이 · 귀걸이 2 · 반지 2 · 팔찌). 인게임 img/36, 37
// controllerCrystal = 마력 제어기 1개의 상점 판매가(블루 크리스탈, 주간 구매 제한) — 패키지 효율의 제어기 값도 이 숫자를 쓴다
export const INFUSE_MAT = {
  relic: { icon: 'core_relic', name: '보구 마력핵', controllerIcon: 'controller_relic', controllerName: '보구 마력 제어기', controllerCrystal: 100 },
  acc: { icon: 'core_acc', name: '장신구 마력핵', controllerIcon: 'controller_acc', controllerName: '장신구 마력 제어기', controllerCrystal: 35 },
};

// [확정] 위상표 — 공식 확률 공개 "마력 주입" (2026-12-23 08:00). 재련 페이지가 쓴다
//   · 주입 · 변성을 시도할 때마다 정해진 양의 위상 경험치가 쌓이고, 가득 차면 위상 +1. 일정 확률로는 바로 가득 차 즉시 +1
//   · 위상이 오르면 경험치는 0 으로 초기화. 최고 위상에서는 경험치 · 위상이 더 오르지 않지만 주입 · 변성은 계속 된다
//   PHASE_STEPS[n - 1] = n위상 → n+1위상
export interface PhaseStep { need: number; infuseJump: number; infuseExp: number; transmuteJump: number; transmuteExp: number; }
export const PHASE_STEPS: PhaseStep[] = [
  { need: 10000, infuseJump: 0.027, infuseExp: 180, transmuteJump: 0.0065, transmuteExp: 45 },
  { need: 11000, infuseJump: 0.027, infuseExp: 180, transmuteJump: 0.0065, transmuteExp: 45 },
  { need: 12000, infuseJump: 0.027, infuseExp: 180, transmuteJump: 0.0065, transmuteExp: 45 },
  { need: 13000, infuseJump: 0.027, infuseExp: 180, transmuteJump: 0.0065, transmuteExp: 45 },
  { need: 14000, infuseJump: 0.018, infuseExp: 140, transmuteJump: 0.0045, transmuteExp: 35 },
  { need: 15000, infuseJump: 0.018, infuseExp: 140, transmuteJump: 0.0045, transmuteExp: 35 },
  { need: 16000, infuseJump: 0.018, infuseExp: 140, transmuteJump: 0.0045, transmuteExp: 35 },
  { need: 17000, infuseJump: 0.01, infuseExp: 100, transmuteJump: 0.0025, transmuteExp: 25 },
  { need: 18000, infuseJump: 0.01, infuseExp: 100, transmuteJump: 0.0025, transmuteExp: 25 },
  { need: 19000, infuseJump: 0.01, infuseExp: 100, transmuteJump: 0.0025, transmuteExp: 25 },
];

// [확정] 옵션 등급 5단계와 등급 등장 확률 — 슬롯 부위 · 줄 위치와 상관없이 같다. 변성 때도 같은 확률
export const INFUSE_GRADES = ['최하급', '하급', '중급', '상급', '최상급'] as const;
export const INFUSE_GRADE_COLORS = ['#8890a4', '#7ddc6a', '#4aa8ff', '#c46bff', '#ff6a3d'];
export const INFUSE_GRADE_CHANCE = [0.32, 0.28, 0.24, 0.105, 0.055];
// [확정] 옵션 종류 7종과 종류 등장 확률(chance). 한 슬롯의 3줄에 같은 옵션이 겹칠 수 있다
//        서포터는 스킬 위력 → 스킬 위력 지원, 스킬 피해 → 스킬 피해 지원
// 등급별 수치(1위상 기준, 최하급 → 최상급 순)는 공식 확률표에 없다.
//   [화면] 인게임 · 공지 화면 값을 위상 배율로 나눠 얻은 값만 확인된 것이고, 나머지는 그 사이를 채운 [예시]다.
//   2026-12-23 API(캐릭터 툴팁의 마력 주입 효과, 글자색 = 등급)로 더 확인: 보구 스킬 위력 중급 0.56 · 최상급 1.5 / 장신구 스킬 위력 상급 0.37, 스킬 피해 최하급 0.08
//   확인된 값 — 보구: 스킬 위력 최하급 0.33 / 스킬 피해 최상급 1.5 / 기본 공격력 최하급 520 · 하급 690 · 상급 1730
//                     힘민지 최하급 2550 · 하급 3400 / 마법 방어력 최하급 290
//              장신구: 스킬 위력 하급 0.15 · 최상급 0.5 / 스킬 피해 중급 0.14 / 힘민지 중급 1410 / 최대 마나 최하급 4
//                      기본 공격력 중급 280 (12-23 업데이트 내역 본문의 변성 예시: "기본 공격력 +280 (중급)" → "스킬 피해 +0.14% (중급)")
type GradeValues = [number, number, number, number, number];
export interface InfuseEffectDef { name: string; chance: number; relic: GradeValues; acc: GradeValues; pct?: boolean; }
export const INFUSE_EFFECTS: InfuseEffectDef[] = [
  { name: '스킬 위력', chance: 0.045, relic: [0.33, 0.45, 0.56, 1.11, 1.5], acc: [0.11, 0.15, 0.19, 0.37, 0.5], pct: true },
  { name: '스킬 피해', chance: 0.07, relic: [0.3, 0.4, 0.5, 1, 1.5], acc: [0.08, 0.1, 0.14, 0.33, 0.5], pct: true },
  { name: '기본 공격력', chance: 0.105, relic: [520, 690, 865, 1730, 2600], acc: [173, 230, 280, 577, 867] },
  { name: '힘 / 민첩 / 지능', chance: 0.18, relic: [2550, 3400, 4250, 8500, 12750], acc: [850, 1133, 1410, 2833, 4250] },
  { name: '최대 마나', chance: 0.2, relic: [12, 16, 20, 40, 60], acc: [4, 5, 7, 13, 20] },
  { name: '물리 방어력', chance: 0.2, relic: [290, 385, 480, 965, 1450], acc: [97, 128, 160, 322, 483] },
  { name: '마법 방어력', chance: 0.2, relic: [290, 385, 480, 965, 1450], acc: [97, 128, 160, 322, 483] },
];

// ---- 아래는 옛 /growth 시뮬(GrowthSimulator)만 쓰는 [예시] 값 — 재련 페이지는 위의 공식 표를 쓴다 ----
export const OPTION_GRADES = ['하급', '중급', '상급', '최상급'] as const;
export const OPTION_GRADE_COLORS = ['#7ddc6a', '#4aa8ff', '#c46bff', '#ff6a3d'];
// [예시] 등급별 출현 확률
export const OPTION_GRADE_WEIGHTS = [0.45, 0.32, 0.18, 0.05];
// [예시] 등급별 전투력 기여
export const OPTION_GRADE_POWER = [6, 14, 26, 42];

export interface InfuseOptionDef { name: string; values: [number, number, number, number]; pct?: boolean; }
// 화면 예시: 최대 마나 +25(최상급), 스킬 위력 +0.24%(중급), 기본 공격력 +1850(상급). 나머지 등급 값은 [예시]
export const INFUSE_OPTION_POOL: InfuseOptionDef[] = [
  { name: '최대 마나', values: [6, 12, 18, 25] },
  { name: '스킬 위력', values: [0.08, 0.24, 0.4, 0.56], pct: true },
  { name: '기본 공격력', values: [600, 1200, 1850, 2600] },
  { name: '무기 공격력', values: [300, 600, 950, 1350] },
  { name: '최대 생명력', values: [1000, 2000, 3200, 4500] },
  { name: '공격력', values: [0.1, 0.2, 0.35, 0.5], pct: true },
];

// 시작 상태 — 전 칸 제 1위상 · 포화도 0 (전투력 기본값만 칸마다 다른 예시)
export const INFUSE_START: Record<string, { phase: number; saturation: number; basePower: number }> = {
  relic: { phase: 1, saturation: 0, basePower: 7571.04 },
  seal: { phase: 1, saturation: 0, basePower: 7480.2 },
  necklace: { phase: 1, saturation: 0, basePower: 7322.6 },
  earring1: { phase: 1, saturation: 0, basePower: 7210.15 },
  earring2: { phase: 1, saturation: 0, basePower: 7105.4 },
  ring1: { phase: 1, saturation: 0, basePower: 7198.3 },
  ring2: { phase: 1, saturation: 0, basePower: 7090.75 },
  bracelet: { phase: 1, saturation: 0, basePower: 7655.9 },
};
