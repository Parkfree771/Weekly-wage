'use client';
/* eslint-disable @next/next/no-img-element */

// 재련 페이지 본체 — 2부(2026-12-23) 성장 관리 창과 같은 세 탭(연마 / 재련 / 마력 주입).
// 한 판에 다 있다: 머리(탭 + 검색) / 왼쪽 8칸 | 고른 칸의 작업 화면 | 오른쪽 8칸.
// 검색 전에는 칸이 비어 있다. 검색하면 지금 착용 장비로 채우고, 빈 칸을 누르면 그 칸에만 장비를 놓는다.
// 세 탭이 같은 판을 쓴다. 탭에 따라 칸에 보이는 값과 누를 수 있는 칸만 바뀐다.
//   연마      : 16칸 전부 — 아이템 레벨
//   재련      : 왼쪽 8칸(장비) — 현재 단계 -> 목표 단계
//   마력 주입 : 오른쪽 8칸(장신구 · 보구) — 위상
// 수치는 components/growth/growthData.ts 를 그대로 쓴다([확정] / [예시] 구분은 그 파일 주석).
// 캐릭터를 검색하면 로아 API 의 지금 착용 장비(등급 · 아이템 레벨 · 연마 · 재련 · 연마 효과)에서 시작한다 — ./currentGear.ts.
// 칸 그림은 API 가 준 장비 아이콘을 쓴다. 장비를 모르는 칸(직접 놓은 칸)은 그림 없이 이름만 둔다.
// 재료값은 latest_prices.json 의 거래소 시세(전부 1개 단위)로 따로 보여 준다. 조율석 · 마력 제어기 · 재료 장비는 거래소에 없다.

import React, { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchHistory } from '@/lib/useSearchHistory';
import {
  ICON, GRADES, GRADE_COLORS, MAX_POLISH, itemLevelOf,
  POLISH_MAT_COUNT, CONVERT_MAT_COUNT, FLASH_CHANCE,
  POLISH_GOLD_ESTHER, polishGoldOf, convertGoldOf, TUNE_STONE, polishPoolOf, POLISH_VALUE_STEPS, POLISH_EFFECT_DEFAULTS, POLISH_EFFECTS, type PolishKind, type PolishEffectDef,
  REFINE_MIN, REFINE_MAX, refineBaseProb, JANGIN_ACCUMULATE_DIVIDER, refineCostOf, refineCostKnown, type RefineCostKind,
  auxBonusRate,
  MAX_PHASE, INFUSE_LINES, TRANSMUTE_TRIES, INFUSE_MAT_COUNT,
  TRANSMUTE_MAT_COUNT, PHASE_STEPS, PHASE_BONUS,
  INFUSE_GRADES, INFUSE_GRADE_COLORS, INFUSE_GRADE_CHANCE, INFUSE_EFFECTS, INFUSE_MAT,
} from '@/components/growth/growthData';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { readGear, type ApiEquip, type ApiProfile, type CurrentGear } from './currentGear';
import { Row, Col } from 'react-bootstrap';
import MaterialCard from './MaterialCard';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import styles from './GrowthBoard.module.css';

// ---------------------------------------------------------------------
// 칸 정의
// ---------------------------------------------------------------------
type TabKey = 'polish' | 'refine' | 'infuse';
type Side = 'left' | 'right';
interface SlotDef { key: string; label: string; side: Side; weaponSide?: boolean; relic?: boolean; }

// 왼쪽 8칸 — 슬롯 재련 대상. 무기 · 완갑은 파괴석, 나머지는 수호석
const LEFT: SlotDef[] = [
  { key: 'weapon', label: '무기', side: 'left', weaponSide: true },
  { key: 'wangap', label: '완갑', side: 'left', weaponSide: true },
  { key: 'helmet', label: '투구', side: 'left' },
  { key: 'shoulder', label: '견갑', side: 'left' },
  { key: 'chest', label: '상의', side: 'left' },
  { key: 'belt', label: '허리띠', side: 'left' },
  { key: 'pants', label: '하의', side: 'left' },
  { key: 'gloves', label: '장갑', side: 'left' },
];
// 오른쪽 8칸 — 마력 주입 대상. 성물 · 인장은 보구(주입 비용이 다르다).
// 순서는 게임 성장 관리 창의 목록 그대로(보구가 위)
const RIGHT: SlotDef[] = [
  { key: 'relic', label: '성물', side: 'right', relic: true },
  { key: 'seal', label: '인장', side: 'right', relic: true },
  { key: 'necklace', label: '목걸이', side: 'right' },
  { key: 'earring1', label: '귀걸이', side: 'right' },
  { key: 'earring2', label: '귀걸이', side: 'right' },
  { key: 'ring1', label: '반지', side: 'right' },
  { key: 'ring2', label: '반지', side: 'right' },
  { key: 'bracelet', label: '팔찌', side: 'right' },
];
const ALL = [...LEFT, ...RIGHT];
const SLOT = Object.fromEntries(ALL.map(s => [s.key, s])) as Record<string, SlotDef>;

const TABS: { key: TabKey; label: string; sub: string }[] = [
  { key: 'polish', label: '연마', sub: '아이템 레벨' },
  { key: 'refine', label: '재련', sub: '장비 8칸' },
  { key: 'infuse', label: '마력 주입', sub: '장신구 · 보구 8칸' },
];

// 마력 주입 1회 골드 — 12/23 공지 · 인게임 화면: 보구(성물 · 인장) 3,000 / 장신구 1,000 (마력핵 10개)
const INFUSE_GOLD_RELIC = 3000;
const INFUSE_GOLD_ACC = 1000;
const infuseGoldOf = (key: string) => (SLOT[key].relic ? INFUSE_GOLD_RELIC : INFUSE_GOLD_ACC);
const infuseMatOf = (s: SlotDef) => (s.relic ? INFUSE_MAT.relic : INFUSE_MAT.acc);
// 재료 그림 이름 → 거래소 아이템 id (2026-12-23 거래소 API 조회로 확인, 전부 묶음 1개)
const MAT_PRICE_ID: Record<string, string> = {
  life_destruction: '66420011', life_guardian: '66420012', fusion: '66420015',
  great_ember: '66420013', great_needle: '66420014', core_relic: '66420003', core_acc: '66420001',
};
const POLISH_KIND_LABEL: Record<PolishKind, string> = {
  weapon: '티어 4 에스더 무기 / 티어 4 고대 무기 · 완갑', armor: '티어 4 고대 방어구 6종',
  relic: '티어 4 고대 성물 · 인장', acc: '티어 4 고대 장신구 6종',
};
// 연마 비용 · 조율석이 갈리는 묶음 — 무기 · 완갑 / 방어구 / 장신구 / 보구
const costKindOf = (s: SlotDef): RefineCostKind => (s.key === 'wangap' ? 'wangap' : s.weaponSide ? 'weapon' : 'armor');
// 재련 탭 — 1회 비용이 확정된 단계만 연다(growthData refineCostKnown). 지금은 무기 · 완갑 · 방어구 전 단계가 채워져 있다.
// refineReach = 지금 단계에서 비용이 확정된 단계만 밟아 올릴 수 있는 가장 높은 목표(지금 단계와 같으면 올릴 수 없다)
const refineReach = (s: SlotDef, stage: number) => {
  let g = stage;
  while (g < REFINE_MAX && refineCostKnown(costKindOf(s), g)) g++;
  return g;
};
const kindOf = (s: SlotDef): PolishKind => (s.weaponSide ? 'weapon' : s.side === 'left' ? 'armor' : s.relic ? 'relic' : 'acc');

// ---------------------------------------------------------------------
// 상태
// ---------------------------------------------------------------------
interface PolishOpt { name: string; value: number; flash?: boolean; }
// shown = API 가 준 저장 효과의 실제 표시값. 그 위상에 있는 동안은 표 계산 대신 이 글자를 그대로 보여 준다
interface InfuseOpt { idx: number; grade: number; shown?: { phase: number; text: string }; }
interface SlotState {
  icon?: string;              // API 가 준 장비 아이콘. 직접 놓은 칸은 없다
  // 장비 (연마)
  grade: number;              // GRADES 인덱스. 등급표 밖(에스더 · 저티어)은 -1
  gradeLabel?: string;        // 등급표 밖일 때 보여줄 이름
  base: number | null;        // 연마 0단계의 아이템 레벨. 모르면 null
  polish: number;
  options: PolishOpt[];
  // 슬롯 재련 (왼쪽)
  stage: number;
  target: number | null;
  jangin: number;
  // 마력 주입 (오른쪽)
  phase: number;
  phaseTarget: number | null;
  saturation: number;
  saved: InfuseOpt[] | null;
  cand: InfuseOpt[] | null;
  tries: number;
}
type Board = Record<string, SlotState | null>;

const TOP_GRADE = GRADES.length - 1;
const blank = (key: string, over: Partial<SlotState> = {}): SlotState => ({
  grade: TOP_GRADE, base: itemLevelOf(TOP_GRADE, 0), polish: 0,
  options: POLISH_EFFECT_DEFAULTS[kindOf(SLOT[key])].map(o => ({ ...o })),
  stage: REFINE_MIN, target: null, jangin: 0,
  phase: 1, phaseTarget: null, saturation: 0, saved: null, cand: null, tries: 0,
  ...over,
});
// 검색 전 — 전 칸 비어 있음
const emptyBoard = (): Board => Object.fromEntries(ALL.map(s => [s.key, null]));

// 지금 착용 장비 → 칸 상태. 장비가 없는 칸은 빈 칸으로 둔다
function boardFrom(gear: Record<string, CurrentGear>): Board {
  const b: Board = emptyBoard();
  for (const s of ALL) {
    const g = gear[s.key];
    if (!g) continue;
    const grade = (GRADES as readonly string[]).indexOf(g.grade);
    const kind = kindOf(s);
    // 열린 줄은 API 값 그대로, 아직 안 열린 줄은 기본값. 번뜩임 수치(상급보다 높은 최고값)면 번뜩임 줄이다
    const options: PolishOpt[] = POLISH_EFFECT_DEFAULTS[kind].map((d, i) => {
      const e = g.effects[i];
      if (!e) return { ...d };
      const def = polishPoolOf(kind, i).find(x => x.name === e.name);
      return { ...e, flash: !!def && e.value >= def.flash };
    });
    // 저장된 마력 주입 효과 — 표에 있는 종류만
    const saved = g.infuse
      .map(o => ({ idx: INFUSE_EFFECTS.findIndex(d => d.name === o.name), grade: o.grade, shown: { phase: g.phase, text: o.text } }))
      .filter(o => o.idx >= 0);
    const polish = Math.min(MAX_POLISH, g.polish);
    const phase = Math.min(MAX_PHASE, g.phase);
    b[s.key] = blank(s.key, {
      icon: g.icon, grade, gradeLabel: grade < 0 ? g.grade : undefined,
      base: g.level == null ? null : g.level - g.polish * 5,
      polish, options, stage: g.refine, phase, saved: saved.length > 0 ? saved : null,
    });
  }
  return b;
}

const levelOf = (st: SlotState) => (st.base == null ? null : st.base + st.polish * 5);
const gradeName = (st: SlotState) => (st.grade >= 0 ? GRADES[st.grade] : st.gradeLabel ?? '');
const isEsther = (st: SlotState) => st.gradeLabel === '에스더';
// 연마 효과 줄은 티어 4 고대 장비 · 장신구와 티어 4 에스더 무기에만 있다
const hasLines = (st: SlotState) => st.grade === TOP_GRADE || isEsther(st);
const polishGold = (s: SlotDef, st: SlotState) => (isEsther(st) ? POLISH_GOLD_ESTHER : polishGoldOf(kindOf(s), st.grade === TOP_GRADE));
const gradeColor = (st: SlotState) => (st.grade >= 0 ? GRADE_COLORS[st.grade] : st.gradeLabel === '에스더' ? '#3dd2cc' : '#8890a4');

// ---------------------------------------------------------------------
// 계산
// ---------------------------------------------------------------------
const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
const fmt2 = (n: number) => n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const refineProb = (stage: number, boost: boolean, weaponSide: boolean, kind?: RefineCostKind) => {
  const b = refineBaseProb(stage, kind);
  return Math.min(1, b + (boost ? b * auxBonusRate(weaponSide) : 0));
};
// 한 단계를 올리는 데 드는 평균 시도 횟수.
// 실패하면 장인의 기운이 (성공률 / 2.15) 만큼 쌓이고, 100% 가 되면 다음 시도는 반드시 성공한다.
function expectedTries(stage: number, boost: boolean, weaponSide: boolean, kind?: RefineCostKind): number | null {
  const p = refineProb(stage, boost, weaponSide, kind);
  if (p <= 0) return null;
  let e = 0, alive = 1, jangin = 0;
  while (alive > 1e-12) {
    e += alive;
    if (jangin >= 1) break;
    alive *= 1 - p;
    jangin += p / JANGIN_ACCUMULATE_DIVIDER;
  }
  return e;
}

// 선택 재료 최적화 — 한 단계를 올릴 때 선택 재료를 어느 시도에 써야 평균 골드가 가장 적은지.
// 실패하면 장인의 기운이 (그 시도의 성공률 / 2.15) 만큼 쌓이므로, 선택 재료를 쓴 실패는 장인의 기운도 그만큼 더 쌓는다.
// 상태 = 지금까지 쌓인 장인의 기운(선택 재료 없는 실패 1회분을 1칸으로 센다). 뒤(100%)에서부터 칸마다
// '쓴다 / 안 쓴다' 중 남은 평균 비용이 적은 쪽을 고른다 — 시뮬레이션이 아니라 기댓값을 그대로 계산한 값이다.
// base = 선택 재료 없는 1회 비용(골드 환산), aux = 선택 재료 1회분 값. uses = 선택 재료를 쓰는 평균 횟수.
// 선택 재료는 장인의 기운이 적을 때 값어치가 크다(100% 가 가까우면 어차피 곧 확정이라) — 그래서 결론은 '처음 n회만 쓴다' 꼴이 된다.
// count = 계속 실패한다고 할 때 선택 재료를 쓰는 시도 수, all = 100% 가 될 때까지 매번 쓰는지
function bestAuxPlan(stage: number, weaponSide: boolean, base: number, aux: number, kind?: RefineCostKind): { tries: number; uses: number; count: number; all: boolean } | null {
  const p = refineBaseProb(stage, kind);
  if (p <= 0) return null;
  const q = [p, refineProb(stage, true, weaponSide, kind)];
  const step = [1, Math.max(1, Math.round(q[1] / p))];
  const full = Math.ceil((1 - 1e-9) / (p / JANGIN_ACCUMULATE_DIVIDER));   // 장인의 기운 100% 가 되는 칸
  const cost = new Array<number>(full + 1).fill(base);                    // 100% 면 다음 1회로 끝난다
  const use = new Array<boolean>(full + 1).fill(false);
  for (let j = full - 1; j >= 0; j--) {
    const plain = base + (1 - q[0]) * cost[Math.min(full, j + step[0])];
    const boosted = base + aux + (1 - q[1]) * cost[Math.min(full, j + step[1])];
    use[j] = boosted < plain;
    cost[j] = Math.min(plain, boosted);
  }
  // 고른 대로 따라가며 평균 시도 횟수 · 선택 재료 사용 횟수를 센다
  let tries = 0, uses = 0, alive = 1, j = 0, all = true, count = 0;
  while (j < full && alive > 1e-12) {
    const a = use[j] ? 1 : 0;
    tries += alive;
    if (a) { uses += alive; count++; } else all = false;
    alive *= 1 - q[a];
    j += step[a];
  }
  if (j >= full) tries += alive;
  return { tries, uses, count, all };
}

// 한 위상을 올리는 데 드는 평균 주입 횟수 (변성 없이 주입만 할 때).
// 주입마다 경험치가 정해진 만큼 차고, 일정 확률로 바로 다음 위상으로 넘어간다.
function expectedInfusions(phase: number, exp: number): number {
  const step = PHASE_STEPS[phase - 1];
  const n = Math.max(1, Math.ceil((step.need - exp) / step.infuseExp));
  const q = step.infuseJump;
  return (1 - Math.pow(1 - q, n)) / q;
}
// 등장 확률(합 1)에 따라 하나를 뽑는다
function pickIndex(chances: number[]) {
  let r = Math.random();
  for (let i = 0; i < chances.length; i++) { if (r < chances[i]) return i; r -= chances[i]; }
  return chances.length - 1;
}
const INFUSE_EFFECT_CHANCE = INFUSE_EFFECTS.map(e => e.chance);
// 옵션 종류의 귀한 정도 — 등장 확률이 낮을수록 높다. 등급(최하급 ~ 최상급)과 같은 색을 쓰고 굵기도 따라 올린다
//   스킬 위력 4.5% = 4 / 스킬 피해 7% = 3 / 기본 공격력 10.5% = 2 / 힘민지 18% = 1 / 나머지 20% = 0
const kindTier = (idx: number) => { const c = INFUSE_EFFECTS[idx].chance; return c < 0.05 ? 4 : c < 0.08 ? 3 : c < 0.15 ? 2 : c < 0.2 ? 1 : 0; };
const KIND_WEIGHT = [500, 600, 700, 700, 800];
// 같은 옵션이 여러 줄에 겹쳐 나올 수 있다 — 줄마다 종류와 등급을 따로 뽑는다
const rollLine = (): InfuseOpt => ({ idx: pickIndex(INFUSE_EFFECT_CHANCE), grade: pickIndex(INFUSE_GRADE_CHANCE) });
const phaseMul = (phase: number) => 1 + PHASE_BONUS * (phase - 1);
// %수치는 소수 셋째 자리에서, 그 밖은 소수 첫째 자리에서 버린다
const cut = (v: number, pct?: boolean) => (pct ? Math.floor(v * 100 + 1e-6) / 100 : Math.floor(v + 1e-6));
function infuseText(o: InfuseOpt, phase: number, relic: boolean) {
  if (o.shown && o.shown.phase === phase) return o.shown.text;
  const def = INFUSE_EFFECTS[o.idx];
  const v = cut((relic ? def.relic : def.acc)[o.grade] * phaseMul(phase), def.pct);
  return def.pct ? `+${v.toFixed(2)}%` : `+${fmt(v)}`;
}

const polishDef = (o: PolishOpt, kind: PolishKind, line: number) => polishPoolOf(kind, line).find(d => d.name === o.name);
function polishText(o: PolishOpt, kind: PolishKind, line: number) {
  return polishDef(o, kind, line)?.pct ? `+${o.value.toFixed(2)}%` : `+${fmt(o.value)}`;
}
// 값이 그 효과의 범위에서 어디쯤인지 — 0(하급) ~ 1(번뜩임)
function polishRatio(o: PolishOpt, kind: PolishKind, line: number) {
  const def = polishDef(o, kind, line);
  return def ? Math.max(0, Math.min(1, (o.value - def.min) / (def.flash - def.min))) : 0;
}

// ---------------------------------------------------------------------
// 옵션 목표 — 원하는 옵션이 나올 확률
// ---------------------------------------------------------------------
// 연마: 줄마다 원하는 효과와 수치. name '' = 목표 없음 / tier 0 수치 상관없음 · 1 최상급(상급 구간의 가장 높은 값).
// 번뜩임은 목표가 아니다 — 누르다 보면 뜨는 것이고, 뜨면 최상급보다 높은 값이라 그대로 성공으로 친다(아래 계산에 들어 있다)
interface PolishGoal { name: string; tier: 0 | 1; }
// 효과 변환 1회에 그 줄에 목표가 나올 확률 = 종류 등장 확률 × 수치 확률.
// 이미 번뜩임인 줄은 어떤 효과가 나와도 최고 수치라 수치 확률이 1 이다
function polishGoalChance(kind: PolishKind, line: number, goal: PolishGoal, flash: boolean): number {
  const def = polishPoolOf(kind, line).find(d => d.name === goal.name);
  if (!def) return 0;
  const value = flash || goal.tier === 0 ? 1 : FLASH_CHANCE + (1 - FLASH_CHANCE) / (POLISH_VALUE_STEPS + 1);
  return def.chance * value;
}
// 목표가 나올 때까지 드는 평균 효과 변환 횟수. 1 ÷ (1회 확률)이 아니다 — 번뜩임은 한 번 뜨면 그 줄에 남아서,
// 원하는 효과가 아니어도 번뜩임만 뜨면 그 뒤로는 종류만 맞으면 끝난다(수치는 항상 최고).
//   번뜩임 줄        : 종류만 맞으면 된다 → 1 ÷ c
//   번뜩임 아닌 줄 E : 1회 돌리고, 번뜩임이 떴는데 종류가 빗나가면(f × (1 − c)) 번뜩임 줄로 넘어가고,
//                      번뜩임이 안 뜨고 목표도 아니면((1 − f) × (1 − c × v)) 제자리 → E = (1 + f(1 − c) ÷ c) ÷ (1 − (1 − f)(1 − c × v))
//   c = 종류 등장 확률, f = 번뜩임 확률, v = 번뜩임이 아닐 때 수치가 목표를 채울 확률(수치 상관없음 1 · 최상급 1/6)
function polishGoalTries(kind: PolishKind, line: number, goal: PolishGoal, flash: boolean): number {
  const def = polishPoolOf(kind, line).find(d => d.name === goal.name);
  if (!def || def.chance <= 0) return Infinity;
  const c = def.chance, f = FLASH_CHANCE;
  if (flash) return 1 / c;
  const v = goal.tier === 0 ? 1 : 1 / (POLISH_VALUE_STEPS + 1);
  return (1 + (f * (1 - c)) / c) / (1 - (1 - f) * (1 - c * v));
}
// 장비 한 칸의 연마 옵션 목표 비용 — 줄별 풀이와 합계. 효과 줄이 없는 장비거나 목표가 하나도 없으면 null
function polishSlotCost(s: SlotDef, v: SlotState, goals: PolishGoal[] | undefined): GoalCost | null {
  if (!hasLines(v)) return null;
  const kind = kindOf(s);
  const lines: NonNullable<GoalCost['lines']> = [];
  let reach = v.polish;
  (goals ?? []).forEach((g, i) => {
    const def = g.name ? polishPoolOf(kind, i).find(d => d.name === g.name) : undefined;
    if (!def) return;
    const open = i < v.polish;
    const o = v.options[i];
    const chance = polishGoalChance(kind, i, g, open && !!o.flash);
    // 지금 붙어 있는 효과가 이미 목표를 채웠는지
    const done = open && o.name === g.name && (g.tier === 0 || o.value >= def.max);
    // 열린 줄: 이미 맞으면 0회, 아니면 polishGoalTries(번뜩임이 남는 것까지 센 평균).
    // 잠긴 줄: 연마로 열릴 때 효과가 한 번 정해지므로(공짜 1회) 그 1회를 뺀다
    const need = polishGoalTries(kind, i, g, open && !!o.flash);
    const tries = done ? 0 : open ? need : need - 1;
    if (!open) reach = Math.max(reach, i + 1);
    lines.push({ line: i, chance, tries, done, open });
  });
  if (lines.length === 0) return null;
  const tries = lines.reduce((a, l) => a + l.tries, 0);
  const polishes = reach - v.polish;
  return {
    chance: null, tries, polishes, matGold: 0, lines,
    gold: tries * convertGoldOf(kind) + polishes * polishGold(s, v),
    mats: [
      { icon: TUNE_STONE[kind].icon, name: TUNE_STONE[kind].name, count: tries * CONVERT_MAT_COUNT, gold: 0 },
      ...(polishes > 0 ? [{ icon: null, name: '재료 장비 (같은 장비)', count: polishes * POLISH_MAT_COUNT, gold: 0 }] : []),
    ],
  };
}

// 최적 사용법 한 줄 — 빗나간 칸이 종류 kind 칸 · 등급 grade 칸일 때, 남은 변성 1 · 2 · 3회(use[0..2])에서 변성을 쓰는 비율(0 = 다시 주입, 1 = 사용)
interface OptimalRule { kind: number; grade: number; use: number[]; }
// 자동 돌리기가 쓰는 판단 — decide = 지금 3줄과 남은 변성 횟수에서 다음에 변성할 칸(null = 변성 안 함 → 다시 주입), done = 목표를 다 채웠는지
interface InfusePlan {
  chance: number;
  controllers: number;
  // stock = 남은 보유 제어기(보유 개수 기준 사용법만 본다 — 남은 개수에 따라 판단이 달라진다)
  decide: (lines: InfuseOpt[], left: number, stock?: number) => { line: number; what: 'kind' | 'grade' } | null;
  done: (lines: InfuseOpt[]) => boolean;
  // 보유 개수 기준 사용법 — 목표가 나올 때까지의 평균 주입 횟수 · 평균 제어기 개수(판마다 남은 개수가 달라 chance 로는 못 구한다)
  tries?: number;
  ctrl?: number;
}
// 옵션 목표 기댓값 — 판 아래 카드가 읽는 모양
interface GoalCost {
  chance: number | null;       // 주입 1회 성공 확률 (마력 주입만)
  tries: number;               // 평균 주입 횟수 / 평균 효과 변환 횟수
  polishes: number;            // 잠긴 줄을 여는 데 필요한 연마 횟수 (연마만)
  gold: number;                // 누르는 골드
  matGold: number;             // 재료의 거래소 시세 환산
  mats: { icon: string | null; name: string; count: number; gold: number }[];
  // 마력 주입: 제어기 사용법(자동 돌리기가 그대로 따른다)과 그 사용법 표. owned = 넣은 보유 개수(null = 비움)
  // 보유 개수를 넣으면 그 안에서 가장 적게 주입하는 사용법, 비우면 제어기를 상점에서 사서 쓴다고 보고 총비용이 가장 적은 사용법
  // ctrlGold = 상점에서 살 때 제어기 1개 값(골드). 0 = 사지 않는다(보유분만 쓰거나 환율을 안 넣음)
  plan?: InfusePlan;
  owned?: number | null;
  ctrlGold?: number;
  rules?: OptimalRule[];
  // 연마: 줄별 풀이. done = 지금 효과가 이미 목표를 채움 / open = 열린 줄
  lines?: { line: number; chance: number; tries: number; done: boolean; open: boolean }[];
}

// 마력 주입: 옵션 한 줄은 종류와 등급을 따로 뽑는다(종류 7종 확률 · 등급 5단계 확률, 서로 무관).
// 목표도 게임 화면처럼 줄 단위로 잡는다 — "이 종류가 이 등급 이상". type -1 = 목표 없음. 어느 줄에 뜨든 상관없다
// type -2 = 옵션 상관 없음(어떤 종류든 등급만 맞으면 된다) / grade -1 = 수치 상관 없음(종류만 맞으면 된다)
interface InfuseWant { type: number; grade: number; }
type InfuseGoal = InfuseWant[];
const ANY_INFUSE_TYPE = -2;
const ANY_INFUSE_GRADE = -1;
const NO_INFUSE_WANT: InfuseWant = { type: -1, grade: INFUSE_GRADES.length - 1 };
// 계산에 쓰는 목표만 — 수치 상관 없음은 최저 등급 이상(= 전부)으로 바꾸고, 종류도 수치도 상관없는 줄은 조건이 없으니 뺀다
const infuseWants = (goal: InfuseGoal): InfuseWant[] =>
  goal.filter(w => w.type !== -1).map(w => ({ type: w.type, grade: Math.max(0, w.grade) })).filter(w => w.type >= 0 || w.grade > 0);
// 목표 칸 수 — 종류를 정한 줄은 1칸, 등급을 정한 줄은 1칸(둘 다 정하면 2칸)
const infuseGoalCells = (goal: InfuseGoal) => infuseWants(goal).reduce((a, w) => a + (w.type >= 0 ? 1 : 0) + (w.grade > 0 ? 1 : 0), 0);
const gradeChance = (grade: number) => INFUSE_GRADE_CHANCE.slice(grade).reduce((a, x) => a + x, 0);
const LINE_ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const oddsCache = new Map<string, InfusePlan>();
// 주입 1회(3줄 새로 뽑기 + 변성 최대 3회)로 목표를 전부 채울 확률과, 그때 쓰는 제어기 평균 개수.
// 변성은 한 줄의 종류 또는 등급 하나만 다시 뽑으므로, 매번 성공 확률이 가장 높아지는 줄 · 항목을 고른다고 본다(목표를 채우면 멈춘다).
// tries = 주입 1회에 쓸 수 있는 변성 횟수. 0 을 주면 변성 없이 주입만 할 때의 확률이 나온다(제어기 값을 매길 때 쓴다)
// minHit = 주입 결과에서 목표 칸(종류 · 등급 조건 하나하나)이 이만큼 이상 맞았을 때만 변성을 쓴다. 0 이면 맞출 수 있는 판은 매번 쓴다
// 목표에 맞춘 줄 상태 — 계산을 가볍게: 목표에 없는 종류는 '그 밖' 하나로, 등급은 목표 등급 경계로만 나눈다.
// 줄 하나 = 종류 묶음 × NG + 등급 구간. 주입 결과 = 줄 3개(순서 무관)
function infuseSpace(want: InfuseWant[]) {
  const types = [...new Set(want.map(w => w.type).filter(t => t >= 0))];
  const cuts = [...new Set(want.map(w => w.grade))].filter(g => g > 0).sort((x, y) => x - y);
  const pType = [...types.map(t => INFUSE_EFFECTS[t].chance), 1 - types.reduce((a, t) => a + INFUSE_EFFECTS[t].chance, 0)];
  const pGrade = Array.from({ length: cuts.length + 1 }, (_, k) => gradeChance(k === 0 ? 0 : cuts[k - 1]) - (k < cuts.length ? gradeChance(cuts[k]) : 0));
  const NT = pType.length, NG = pGrade.length, N = NT * NG;
  const typeOk = (code: number, w: InfuseWant) => w.type === ANY_INFUSE_TYPE || Math.floor(code / NG) === types.indexOf(w.type);
  const gradeOk = (code: number, w: InfuseWant) => code % NG >= (w.grade > 0 ? cuts.indexOf(w.grade) + 1 : 0);
  // 목표들을 서로 다른 줄에 하나씩 맞출 수 있으면 성공
  const done = (l: number[]) => LINE_ORDERS.some(o => want.every((w, k) => typeOk(l[o[k]], w) && gradeOk(l[o[k]], w)));
  // 빗나간 목표 칸 [종류 칸 수, 등급 칸 수] — 목표를 줄에 가장 유리하게 짝지었을 때(칸 수가 같으면 종류가 덜 빗나간 쪽)
  const missOf = (l: number[]): [number, number] => {
    let best: [number, number] = [9, 9];
    for (const o of LINE_ORDERS) {
      let a = 0, b = 0;
      want.forEach((w, k) => { if (!typeOk(l[o[k]], w)) a++; if (!gradeOk(l[o[k]], w)) b++; });
      if (a + b < best[0] + best[1] || (a + b === best[0] + best[1] && a < best[0])) best = [a, b];
    }
    return best;
  };
  const pLine = Array.from({ length: N }, (_, c) => pType[Math.floor(c / NG)] * pGrade[c % NG]);
  // 주입 결과를 전부 돈다 — 순서만 다른 조합은 한 번만 세고 경우의 수를 곱한다
  const eachRoll = (fn: (l: number[], pr: number) => void) => {
    for (let x = 0; x < N; x++) for (let y = x; y < N; y++) for (let z = y; z < N; z++) {
      const ways = x === y && y === z ? 1 : x === y || y === z ? 3 : 6;
      fn([x, y, z], ways * pLine[x] * pLine[y] * pLine[z]);
    }
  };
  // 실제 줄(종류 · 등급) → 계산용 줄
  const codeOf = (o: InfuseOpt) => (types.indexOf(o.idx) < 0 ? NT - 1 : types.indexOf(o.idx)) * NG + cuts.filter(c => c <= o.grade).length;
  return { NT, NG, N, pType, pGrade, done, missOf, eachRoll, codeOf };
}
// 계산이 고른 변성 칸을 실제 줄에 옮긴다 — act = (정렬한 줄 번호) × 2 + (0 종류 / 1 등급), -1 = 변성 안 함
const actOf = (codes: number[], sorted: number[], act: number) =>
  (act < 0 ? null : { line: codes.indexOf(sorted[act >> 1]), what: act % 2 === 0 ? 'kind' as const : 'grade' as const });

// 제어기 값까지 넣은 최적화 — (주입 비용 + 제어기 값) 의 평균 합계가 가장 적은 사용법.
// 변성 한 번마다 '제어기 1개를 더 쓴다 / 이 판을 버리고 다시 주입한다' 중 남은 평균 비용이 적은 쪽을 고른다.
// 버리면 처음부터 다시이므로 그 값은 전체 평균 비용 V 자신이다 — V 를 낮춰 가며 사용법이 더 바뀌지 않을 때까지 되풀이한다.
// infuseCost = 주입 1회 비용(골드 + 마력핵 시세), ctrlCost = 제어기 1개 값. 사용법은 둘의 비율로만 정해진다
const optimalCache = new Map<string, InfusePlan & { rules: OptimalRule[] }>();
function infuseGoalOptimal(goal: InfuseGoal, infuseCost: number, ctrlCost: number): (InfusePlan & { rules: OptimalRule[] }) | null {
  const want = infuseWants(goal);
  if (want.length === 0 || infuseCost <= 0 || ctrlCost <= 0) return null;
  const r = ctrlCost / infuseCost;        // 주입 1회 비용을 1 로 둔다
  const cacheKey = `${want.map(w => `${w.type}.${w.grade}`).sort().join('|')}#${r.toFixed(6)}`;
  const cached = optimalCache.get(cacheKey);
  if (cached) return cached;
  const { NT, NG, N, pType, pGrade, done, missOf, eachRoll, codeOf } = infuseSpace(want);
  // 버리는 값이 V 일 때 한 판을 가장 싸게 굴린다 — [남은 평균 비용, 성공 확률, 쓰는 제어기 수, 고른 칸(actOf)]
  const run = (V: number) => {
    const memo = new Map<number, [number, number, number, number]>();
    const solve = (l: number[], left: number): [number, number, number, number] => {
      const s = [...l].sort((x, y) => x - y);
      if (done(s)) return [0, 1, 0, -1];
      if (left === 0) return [V, 0, 0, -1];
      const key = ((s[0] * N + s[1]) * N + s[2]) * 4 + left;
      const hit = memo.get(key);
      if (hit) return hit;
      let best: [number, number, number, number] = [V, 0, 0, -1];
      for (let i = 0; i < 3; i++) {
        if (i > 0 && s[i] === s[i - 1]) continue;
        const t = Math.floor(s[i] / NG), g = s[i] % NG;
        for (const kind of [true, false]) {
          let cost = r, p = 0, used = 1;
          for (let n = 0; n < (kind ? NT : NG); n++) {
            const next = solve(s.map((y, k) => (k === i ? (kind ? n * NG + g : t * NG + n) : y)), left - 1);
            const pr = kind ? pType[n] : pGrade[n];
            cost += pr * next[0];
            p += pr * next[1];
            used += pr * next[2];
          }
          if (cost < best[0] - 1e-12) best = [cost, p, used, i * 2 + (kind ? 0 : 1)];
        }
      }
      memo.set(key, best);
      return best;
    };
    let chance = 0, controllers = 0;
    eachRoll((l, pr) => { const v = solve(l, TRANSMUTE_TRIES); chance += pr * v[1]; controllers += pr * v[2]; });
    return { chance, controllers, solve };
  };
  let V = 1 / infuseGoalOdds(goal, 0).chance;   // 변성 없이 주입만 할 때의 평균 비용에서 시작
  let res = run(V);
  for (let i = 0; i < 100; i++) {
    const next = (1 + r * res.controllers) / res.chance;
    if (next >= V * (1 - 1e-12)) break;
    V = next;
    res = run(V);
  }
  // 사용법 표 — 빗나간 칸 구성(종류 · 등급 칸 수)마다 남은 변성 1 · 2 · 3회에서 변성을 쓰는 판의 비율
  const groups = new Map<string, { kind: number; grade: number; w: number; use: number[] }>();
  eachRoll((l, pr) => {
    if (done(l)) return;
    const [kind, grade] = missOf(l);
    if (kind + grade > TRANSMUTE_TRIES) return;
    const k = `${kind}.${grade}`;
    const grp = groups.get(k) ?? { kind, grade, w: 0, use: [0, 0, 0] };
    grp.w += pr;
    for (let left = 1; left <= TRANSMUTE_TRIES; left++) if (res.solve(l, left)[2] > 0) grp.use[left - 1] += pr;
    groups.set(k, grp);
  });
  const rules = [...groups.values()]
    .map(x => ({ kind: x.kind, grade: x.grade, use: x.use.map(u => u / x.w) }))
    .sort((x, y) => x.kind + x.grade - (y.kind + y.grade) || x.kind - y.kind);
  const out = {
    chance: res.chance, controllers: res.controllers, rules,
    done: (lines: InfuseOpt[]) => done(lines.map(codeOf)),
    decide: (lines: InfuseOpt[], left: number) => {
      const codes = lines.map(codeOf), sorted = [...codes].sort((x, y) => x - y);
      return actOf(codes, sorted, res.solve(sorted, left)[3]);
    },
  };
  if (optimalCache.size >= 50) optimalCache.clear();
  optimalCache.set(cacheKey, out);
  return out;
}

// 보유 제어기 기준 최적화 — 제어기가 n개 남았을 때 목표가 나올 때까지의 평균 주입 횟수 J(n) 이 가장 적은 사용법.
// 변성 한 번마다 '제어기 1개를 쓴다(남은 개수 n-1 로 이어 간다) / 이 판을 버리고 다시 주입한다(J(n) 을 다시 치른다)' 중 적은 쪽을 고른다.
// 남은 개수 0(변성 없음)에서 시작해 1개씩 늘려 가며 푼다 — 제어기를 쓰면 한 단계 아래 표를 읽으므로 되풀이 없이 한 번에 정해진다.
// 개수가 적으면 맞추기 쉬운 판에만 아껴 쓰고, 넉넉하면 맞출 수 있는 판마다 쓰게 된다. owned null = 제한 없음
const STOCK_MAX = 1000;      // 이보다 많으면 사실상 제한 없음으로 본다(표가 개수만큼 쌓여 계산 · 메모리가 커진다)
const ownedCache = new Map<string, InfusePlan & { rules: OptimalRule[] }>();
function infuseGoalOwned(goal: InfuseGoal, owned: number | null): (InfusePlan & { rules: OptimalRule[] }) | null {
  const want = infuseWants(goal);
  if (want.length === 0) return null;
  if (owned == null || owned > STOCK_MAX) return infuseGoalOptimal(goal, 1, 1e-6);   // 제어기 무게를 거의 0 으로 — 주입 횟수만 가장 적게
  const cacheKey = `${want.map(w => `${w.type}.${w.grade}`).sort().join('|')}#${owned}`;
  const cached = ownedCache.get(cacheKey);
  if (cached) return cached;
  const { NT, NG, N, done, missOf, eachRoll, codeOf, pType, pGrade } = infuseSpace(want);
  // 주입 결과(정렬한 줄 3개)에 번호를 붙인다
  const idOf = (l: number[]) => (l[0] * N + l[1]) * N + l[2];
  const states: number[][] = [], prob: number[] = [];
  const index = new Map<number, number>();
  eachRoll((l, pr) => { index.set(idOf(l), states.length); states.push(l); prob.push(pr); });
  const S = states.length;
  const isDone = states.map(done);
  // 변성 한 번의 결과 — 결과(si)마다 고를 수 있는 칸(move)들, 칸마다 [다음 결과 번호, 확률] 들.
  // 남은 개수만큼 되풀이해 읽는 표라 한 줄로 편 배열에 담는다: si 의 칸 = mFirst[si] ~ mFirst[si + 1], 칸 m 의 결과 = oFirst[m] ~ oFirst[m + 1]
  const mFirstList: number[] = [], mActList: number[] = [], oFirstList: number[] = [], oToList: number[] = [], oPrList: number[] = [];
  states.forEach((l, si) => {
    mFirstList.push(mActList.length);
    if (isDone[si]) return;
    for (let i = 0; i < 3; i++) {
      if (i > 0 && l[i] === l[i - 1]) continue;
      const t = Math.floor(l[i] / NG), g = l[i] % NG;
      for (const kind of [true, false]) {
        oFirstList.push(oToList.length);
        mActList.push(i * 2 + (kind ? 0 : 1));
        for (let n = 0; n < (kind ? NT : NG); n++) {
          const next = l.map((y, k) => (k === i ? (kind ? n * NG + g : t * NG + n) : y)).sort((x, y) => x - y);
          oToList.push(index.get(idOf(next))! * 4);
          oPrList.push(kind ? pType[n] : pGrade[n]);
        }
      }
    }
  });
  mFirstList.push(mActList.length);
  oFirstList.push(oToList.length);
  const mFirst = Int32Array.from(mFirstList), mAct = Int8Array.from(mActList), oFirst = Int32Array.from(oFirstList), oTo = Int32Array.from(oToList), oPr = Float64Array.from(oPrList);
  // 표 한 장 = 남은 개수 하나. [si * 4 + left] — W 남은 평균 주입 횟수 / U 남은 평균 제어기 개수 / P 이번 판에 맞을 확률
  const plain = prob.reduce((a, pr, si) => a + (isDone[si] ? pr : 0), 0);
  let J = 1 / plain, UJ = 0;
  let W = new Float64Array(S * 4), U = new Float64Array(S * 4), P = new Float64Array(S * 4);
  for (let si = 0; si < S; si++) for (let left = 0; left < 4; left++) { W[si * 4 + left] = isDone[si] ? 0 : J; P[si * 4 + left] = isDone[si] ? 1 : 0; }
  const acts: Int8Array[] = [new Int8Array(S * 4).fill(-1)];
  for (let n = 1; n <= owned; n++) {
    const W2 = new Float64Array(S * 4), U2 = new Float64Array(S * 4), P2 = new Float64Array(S * 4), A = new Int8Array(S * 4).fill(-1);
    // 변성을 쓸 때의 값 — 한 단계 아래(n-1) 표만 읽는다
    const cw = new Float64Array(S * 4), cu = new Float64Array(S * 4), cp = new Float64Array(S * 4);
    for (let si = 0; si < S; si++) {
      if (isDone[si]) continue;
      for (let left = 1; left < 4; left++) {
        let bw = Infinity, bu = 0, bp = 0, ba = -1;
        for (let m = mFirst[si]; m < mFirst[si + 1]; m++) {
          let w = 0, u = 1, pp = 0;
          for (let o = oFirst[m]; o < oFirst[m + 1]; o++) { const k = oTo[o] + left - 1, pr = oPr[o]; w += pr * W[k]; u += pr * U[k]; pp += pr * P[k]; }
          if (w < bw - 1e-12) { bw = w; bu = u; bp = pp; ba = mAct[m]; }
        }
        const k = si * 4 + left;
        cw[k] = bw; cu[k] = bu; cp[k] = bp; A[k] = ba;
      }
    }
    // J(n) = 1 + Σ 확률 × min(J(n), 변성을 쓸 때의 값) — 변성을 쓰는 판을 값이 작은 것부터 넣어 가며 가장 작은 J 를 고른다
    const order = Array.from({ length: S }, (_, si) => si).filter(si => !isDone[si]).sort((x, y) => cw[x * 4 + 3] - cw[y * 4 + 3]);
    let mass = plain, sum = 0, best = 1 / plain;
    for (const si of order) {
      mass += prob[si]; sum += prob[si] * cw[si * 4 + 3];
      const j = (1 + sum) / mass;
      if (j < best) best = j;
    }
    const Jn = best;
    // 표를 채운다 — 변성 값이 J(n) 보다 작을 때만 쓴다
    let useMass = 0, useCtrl = 0;
    for (let si = 0; si < S; si++) {
      for (let left = 0; left < 4; left++) {
        const k = si * 4 + left;
        if (isDone[si]) { P2[k] = 1; A[k] = -1; continue; }
        if (left > 0 && cw[k] < Jn - 1e-12) { W2[k] = cw[k]; U2[k] = cu[k]; P2[k] = cp[k]; }
        else { W2[k] = Jn; U2[k] = -1; A[k] = -1; }     // 버리는 판 — 제어기 개수는 아래에서 UJ(n) 으로 채운다
      }
      const k3 = si * 4 + 3;
      if (!isDone[si] && A[k3] >= 0) { useMass += prob[si]; useCtrl += prob[si] * cu[k3]; }
    }
    // 평균 제어기 개수 UJ(n) — 버리는 판은 UJ(n) 을 그대로 다시 치른다
    const UJn = useCtrl / (plain + useMass);
    for (let k = 0; k < S * 4; k++) if (U2[k] < 0) U2[k] = UJn;
    const same = J - Jn <= 1e-10 * J;
    W = W2; U = U2; P = P2; J = Jn; UJ = UJn;
    acts.push(A);
    // 제어기가 넉넉해 더 늘려도 주입 횟수가 줄지 않으면 그만 푼다 — 남은 개수는 같은 표를 쓴다
    if (same && n >= TRANSMUTE_TRIES * 2) { while (acts.length <= owned) acts.push(A); break; }
  }
  let chance = 0;
  for (let si = 0; si < S; si++) chance += prob[si] * P[si * 4 + 3];
  // 사용법 표 — 지금 보유 개수에서, 빗나간 칸 구성마다 남은 변성 1 · 2 · 3회에 변성을 쓰는 판의 비율
  const top = acts[owned];
  const groups = new Map<string, { kind: number; grade: number; w: number; use: number[] }>();
  states.forEach((l, si) => {
    if (isDone[si]) return;
    const [kind, grade] = missOf(l);
    if (kind + grade > TRANSMUTE_TRIES) return;
    const key = `${kind}.${grade}`;
    const grp = groups.get(key) ?? { kind, grade, w: 0, use: [0, 0, 0] };
    grp.w += prob[si];
    for (let left = 1; left <= TRANSMUTE_TRIES; left++) if (top[si * 4 + left] >= 0) grp.use[left - 1] += prob[si];
    groups.set(key, grp);
  });
  const rules = [...groups.values()]
    .map(x => ({ kind: x.kind, grade: x.grade, use: x.use.map(u => u / x.w) }))
    .sort((x, y) => x.kind + x.grade - (y.kind + y.grade) || x.kind - y.kind);
  const out = {
    chance, controllers: UJ / J, tries: J, ctrl: UJ * TRANSMUTE_MAT_COUNT, rules,
    done: (lines: InfuseOpt[]) => done(lines.map(codeOf)),
    decide: (lines: InfuseOpt[], left: number, stock: number = owned) => {
      const n = Math.min(owned, Math.floor(stock / TRANSMUTE_MAT_COUNT));
      if (n <= 0) return null;
      const codes = lines.map(codeOf), sorted = [...codes].sort((x, y) => x - y);
      return actOf(codes, sorted, acts[n][index.get(idOf(sorted))! * 4 + left]);
    },
  };
  if (ownedCache.size >= 12) ownedCache.clear();     // 표가 큰 편이라 몇 개만 들고 있는다
  ownedCache.set(cacheKey, out);
  return out;
}

function infuseGoalOdds(goal: InfuseGoal, tries: number = TRANSMUTE_TRIES, minHit = 0): InfusePlan {
  const want = infuseWants(goal);
  if (want.length === 0) return { chance: 0, controllers: 0, decide: () => null, done: () => false };
  const cacheKey = `${want.map(w => `${w.type}.${w.grade}`).sort().join('|')}#${tries}#${minHit}`;
  const cached = oddsCache.get(cacheKey);
  if (cached) return cached;
  const { NT, NG, N, pType, pGrade, done, missOf, eachRoll, codeOf } = infuseSpace(want);
  const cells = infuseGoalCells(goal);
  // 맞은 목표 칸 수 — 목표를 줄에 가장 유리하게 짝지었을 때
  const matched = (l: number[]) => { const [a, b] = missOf(l); return cells - a - b; };
  // [성공 확률, 쓰는 제어기 수, 고른 칸(actOf)]
  const memo = new Map<number, [number, number, number]>();
  const solve = (l: number[], left: number): [number, number, number] => {
    const s = [...l].sort((x, y) => x - y);
    if (done(s)) return [1, 0, -1];
    if (left === 0) return [0, 0, -1];
    const key = ((s[0] * N + s[1]) * N + s[2]) * 4 + left;
    const hit = memo.get(key);
    if (hit) return hit;
    let best: [number, number, number] = [0, 0, -1];
    for (let i = 0; i < 3; i++) {
      if (i > 0 && s[i] === s[i - 1]) continue;
      const t = Math.floor(s[i] / NG), g = s[i] % NG;
      for (const kind of [true, false]) {
        let v = 0, used = 1;
        for (let n = 0; n < (kind ? NT : NG); n++) {
          const r = solve(s.map((y, k) => (k === i ? (kind ? n * NG + g : t * NG + n) : y)), left - 1);
          const pr = kind ? pType[n] : pGrade[n];
          v += pr * r[0];
          used += pr * r[1];
        }
        if (v > best[0] + 1e-12) best = [v, used, i * 2 + (kind ? 0 : 1)];
      }
    }
    memo.set(key, best);
    return best;
  };
  let chance = 0, controllers = 0;
  eachRoll((l, pr) => {
    const [v, used] = minHit > 0 && !done(l) && matched(l) < minHit ? [0, 0] : solve(l, tries);
    chance += pr * v;
    controllers += pr * used;
  });
  const out: InfusePlan = {
    chance, controllers,
    done: lines => done(lines.map(codeOf)),
    // 기준(맞은 칸 수)은 주입 직후에만 본다 — 변성을 시작한 판은 남은 횟수로 맞출 수 있는 동안 계속 쓴다
    decide: (lines, left) => {
      const codes = lines.map(codeOf), sorted = [...codes].sort((x, y) => x - y);
      if (tries === 0 || done(sorted) || (left === TRANSMUTE_TRIES && minHit > 0 && matched(sorted) < minHit)) return null;
      return actOf(codes, sorted, solve(sorted, left)[2]);
    },
  };
  oddsCache.set(cacheKey, out);
  return out;
}

// ---------------------------------------------------------------------
// 작은 조각
// ---------------------------------------------------------------------
function Gold({ value }: { value: number }) {
  return <span className={styles.gold}>{fmt(value)}<img src="/gold.webp" alt="골드" /></span>;
}
function Silver({ value }: { value: number }) {
  return <span className={styles.silver}>{fmt(value)}<img src="/shilling.webp" alt="실링" /></span>;
}
function StageSelect({ value, options, onChange, tone, label }: {
  value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; tone: string; label: string;
}) {
  return (
    <select
      className={`${styles.pill} ${tone}`}
      value={value}
      aria-label={label}
      onClick={e => e.stopPropagation()}
      onChange={e => onChange(e.target.value)}
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

// ---------------------------------------------------------------------
// 본체
// ---------------------------------------------------------------------
interface CharInfo { name: string; className: string; image?: string; nowLevel: number; server?: string; combat?: string; charLevel?: number; }
interface Used { gold: number; silver: number; stone: Record<string, number>; tries: number; }
const noUse = (): Used => ({ gold: 0, silver: 0, stone: {}, tries: 0 });

export default function GrowthBoard() {
  const [tab, setTab] = useState<TabKey>('infuse');
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [char, setChar] = useState<CharInfo | null>(null);
  const [sel, setSel] = useState<Record<TabKey, string | null>>({ polish: null, refine: null, infuse: null });
  // 선택 재료 사용 여부 — 방어구(위대한 바늘)와 무기 · 완갑(위대한 불씨)을 따로 켠다
  const [boostBy, setBoostBy] = useState({ armor: false, weapon: false });
  const boostOf = (s: SlotDef) => boostBy[s.weaponSide ? 'weapon' : 'armor'];
  const toggleBoost = (side: 'armor' | 'weapon') => setBoostBy(v => ({ ...v, [side]: !v[side] }));
  // 선택 재료 최적화 — 방어구(위대한 바늘) / 무기 · 완갑(위대한 불씨) 따로. 켜면 단계마다 평균 골드가 가장 적게 드는 쪽으로 쓴다(시세 기준)
  const [optBy, setOptBy] = useState({ armor: false, weapon: false });
  // 재련 탭 일괄 목표에서 마지막으로 누른 단계 (묶음별)
  const [bulkPick, setBulkPick] = useState<Partial<Record<RefineCostKind, number | null>>>({});
  const [used, setUsed] = useState<Record<TabKey, Used>>({ polish: noUse(), refine: noUse(), infuse: noUse() });
  // win = 옵션 목표 달성(마력 주입 탭) — 알림 줄과 옵션 칸에 달성 효과를 준다
  const [msg, setMsg] = useState<{ ok: boolean; text: string; win?: boolean } | null>(null);
  // 방금 변성한 칸 — 그 칸의 새로고침 그림을 한 바퀴 돌린다. n 이 바뀔 때마다 다시 돈다(같은 칸을 연달아 눌러도)
  const [fx, setFx] = useState<{ line: number; what: 'kind' | 'grade'; n: number } | null>(null);
  const spinAt = (line: number, what: 'kind' | 'grade') => setFx(f => ({ line, what, n: (f?.n ?? 0) + 1 }));
  // 거래소 시세 (아이템 id → 골드). 못 받으면 재료값만 빠지고 나머지는 그대로 동작한다
  const [prices, setPrices] = useState<Record<string, number>>({});
  useEffect(() => { fetchLatestPrices().then(setPrices).catch(() => {}); }, []);

  // ----- 검색 -----
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { history, addToHistory, getSuggestions } = useSearchHistory();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSug, setShowSug] = useState(false);
  const [sugIdx, setSugIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const sugRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (sugRef.current && !sugRef.current.contains(t) && inputRef.current && !inputRef.current.contains(t)) setShowSug(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const runSearch = async (q: string) => {
    if (!q || loading) return;
    setLoading(true);
    setError(null);
    setShowSug(false);
    try {
      const res = await fetch(`/api/lostark?characterName=${encodeURIComponent(q)}&siblings=0`);
      const data = (await res.json()) as {
        profile?: (ApiProfile & { CharacterImage?: string; ServerName?: string; CombatPower?: string | null; CharacterLevel?: number }) | null;
        equipment?: ApiEquip[] | null; message?: string;
      };
      if (res.status === 404) throw new Error('캐릭터를 찾을 수 없습니다.');
      if (!res.ok) throw new Error(data.message || '캐릭터 정보를 가져오는데 실패했습니다.');
      if (!data.profile || !data.equipment) throw new Error('장비 정보를 찾을 수 없습니다.');
      const next = boardFrom(readGear(data.equipment));
      setBoard(next);
      setChar({
        name: data.profile.CharacterName, className: data.profile.CharacterClassName, image: data.profile.CharacterImage || undefined,
        nowLevel: Number(String(data.profile.ItemAvgLevel).replace(/,/g, '')),
        server: data.profile.ServerName, combat: data.profile.CombatPower || undefined, charLevel: data.profile.CharacterLevel,
      });
      const first = (list: SlotDef[]) => list.find(s => next[s.key])?.key ?? null;
      setSel({ polish: first(ALL), refine: first(LEFT), infuse: first(RIGHT) });
      setUsed({ polish: noUse(), refine: noUse(), infuse: noUse() });
      setBulkPick({});
      setMsg(null);
      addToHistory(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : '예상치 못한 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('캐릭터명을 입력해주세요.'); return; }
    runSearch(name.trim());
  };
  const onInput = (v: string) => {
    setName(v);
    if (error) setError(null);
    const list = v.trim() ? getSuggestions(v) : history;
    setSuggestions(list);
    setShowSug(list.length > 0);
    setSugIdx(-1);
  };
  const pick = (v: string) => { setName(v); runSearch(v); };
  const onKey = (e: KeyboardEvent) => {
    if (!showSug || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setSugIdx(i => Math.min(suggestions.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSugIdx(i => Math.max(-1, i - 1)); }
    else if (e.key === 'Enter' && sugIdx >= 0) { e.preventDefault(); pick(suggestions[sugIdx]); }
    else if (e.key === 'Escape') setShowSug(false);
  };
  // ----- 공통 -----
  const active = (s: SlotDef) => tab === 'polish' || (tab === 'refine' ? s.side === 'left' : s.side === 'right');
  const curKey = sel[tab];
  const slot = curKey ? SLOT[curKey] : null;
  const st = curKey ? board[curKey] : null;
  const filled = ALL.some(s => board[s.key]);

  const patch = (key: string, p: Partial<SlotState>) =>
    setBoard(b => (b[key] ? { ...b, [key]: { ...b[key]!, ...p } } : b));
  const spend = (t: TabKey, gold: number, extra: { silver?: number; tries?: number; stone?: Record<string, number> } = {}) =>
    setUsed(u => {
      const prev = u[t];
      const stone = { ...prev.stone };
      for (const [k, v] of Object.entries(extra.stone ?? {})) stone[k] = (stone[k] ?? 0) + v;
      return { ...u, [t]: { gold: prev.gold + gold, silver: prev.silver + (extra.silver ?? 0), tries: prev.tries + (extra.tries ?? 1), stone } };
    });
  // 빈 칸을 누르면 그 칸에 장비를 놓는다(고대 · 연마 0). 채워진 칸은 고르기만 한다
  const choose = (s: SlotDef) => {
    if (!active(s)) return;
    if (!board[s.key]) setBoard(b => ({ ...b, [s.key]: blank(s.key) }));
    setSel(v => ({ ...v, [tab]: s.key }));
    setMsg(null);
  };
  const changeTab = (t: TabKey) => { setTab(t); setMsg(null); };

  // ----- 재련 -----
  const attempt = (times: number) => {
    if (!st || !slot || !curKey || st.stage >= REFINE_MAX || refineBaseProb(st.stage) <= 0) return;
    // 성공하면 바로 멈추므로 한 번 돌리는 동안 단계(= 1회 비용)는 그대로다
    const cost = refineCostOf(costKindOf(slot), st.stage);
    let s = { stage: st.stage, jangin: st.jangin };
    let tries = 0, ok = false;
    for (let i = 0; i < times && s.stage < REFINE_MAX; i++) {
      tries++;
      const p = s.jangin >= 1 ? 1 : refineProb(s.stage, boostOf(slot), !!slot.weaponSide, costKindOf(slot));
      if (Math.random() < p) { s = { stage: s.stage + 1, jangin: 0 }; ok = true; break; }
      s = { stage: s.stage, jangin: Math.min(1, s.jangin + p / JANGIN_ACCUMULATE_DIVIDER) };
    }
    patch(curKey, { ...s, target: st.target != null && st.target <= s.stage ? null : st.target });
    spend('refine', cost.gold * tries, {
      silver: cost.silver * tries, tries,
      stone: {
        [slot.weaponSide ? 'red' : 'blue']: cost.mat * tries,
        fusion: cost.fusion * tries,
        ...(boostOf(slot) ? { [slot.weaponSide ? 'ember' : 'needle']: cost.aux * tries } : {}),
      },
    });
    setMsg(ok ? { ok: true, text: `성공 — ${s.stage}단계` } : { ok: false, text: tries > 1 ? `실패 ${tries}회` : '실패' });
  };

  // ----- 목표까지 평균 (이 페이지의 본론) -----
  const plan = useMemo(() => {
    type Row = { slot: SlotDef; from: number; to: number; tries: number; gold: number; silver: number };
    const rows: Row[] = [];
    // gold = 거래소 시세로 환산한 재료값 (시세를 모르거나 거래소에 없는 재료는 0)
    const mats: { icon: string | null; name: string; count: number; gold: number }[] = [];
    const add = (icon: string | null, name: string, count: number) => {
      if (count > 0) mats.push({ icon, name, count, gold: count * (prices[MAT_PRICE_ID[icon ?? '']] ?? 0) });
    };
    let unknown = false;
    // 최적화를 켰을 때 단계별 결론 — 매번 쓴다 / 처음 몇 회만 쓴다 / 안 쓴다
    // 묶음(무기 · 완갑 · 방어구)마다 비용 · 확률이 달라 따로 적는다
    const optStages: Record<RefineCostKind, Record<number, { kind: 'all' | 'part' | 'none'; count: number }>> = { weapon: {}, wangap: {}, armor: {} };

    // 연마는 단계 목표가 없다(100% 성공이라 돈만 든다) — 연마 탭의 계산은 아래 옵션 목표(goalCost)가 맡는다
    if (tab === 'refine') {
      let red = 0, blue = 0, fusion = 0, ember = 0, needle = 0;
      const price = (icon: string) => prices[MAT_PRICE_ID[icon]] ?? 0;
      for (const s of LEFT) {
        const v = board[s.key];
        if (!v || v.target == null || v.target <= v.stage || v.target > refineReach(s, v.stage)) continue;
        let tries = 0, gold = 0, silver = 0;
        for (let g = v.stage; g < v.target; g++) {
          const c = refineCostOf(costKindOf(s), g);
          const boost = boostBy[s.weaponSide ? 'weapon' : 'armor'];
          // e = 평균 시도 횟수, auxTries = 그중 선택 재료를 쓰는 횟수
          let e: number | null, auxTries: number;
          const ws = !!s.weaponSide, ck = costKindOf(s);
          const auxPrice = price(ws ? 'great_ember' : 'great_needle');
          if (optBy[ws ? 'weapon' : 'armor'] && auxPrice > 0) {
            const r = bestAuxPlan(g, ws, c.gold + c.mat * price(ws ? 'life_destruction' : 'life_guardian') + c.fusion * price('fusion'), c.aux * auxPrice, ck);
            e = r?.tries ?? null;
            auxTries = r?.uses ?? 0;
            if (r) optStages[ck][g] = { kind: r.count === 0 ? 'none' : r.all ? 'all' : 'part', count: r.count };
          } else {
            e = expectedTries(g, boost, !!s.weaponSide, costKindOf(s));
            auxTries = boost && e != null ? e : 0;
          }
          if (e == null) { unknown = true; continue; }
          tries += e;
          gold += e * c.gold;
          silver += e * c.silver;
          fusion += e * c.fusion;
          if (s.weaponSide) { red += e * c.mat; ember += auxTries * c.aux; }
          else { blue += e * c.mat; needle += auxTries * c.aux; }
        }
        rows.push({ slot: s, from: v.stage, to: v.target, tries, gold, silver });
      }
      add('life_destruction', '생명의 파괴석', red);
      add('life_guardian', '생명의 수호석', blue);
      add('fusion', '루멘테르 융화 재료', fusion);
      add('great_ember', '위대한 불씨', ember);
      add('great_needle', '위대한 바늘', needle);
    } else if (tab === 'infuse') {
      let coreRelic = 0, coreAcc = 0;
      for (const s of RIGHT) {
        const v = board[s.key];
        if (!v || v.phaseTarget == null || v.phaseTarget <= v.phase) continue;
        let tries = 0;
        for (let p = v.phase; p < v.phaseTarget; p++) tries += expectedInfusions(p, p === v.phase ? v.saturation : 0);
        rows.push({ slot: s, from: v.phase, to: v.phaseTarget, tries, gold: tries * infuseGoldOf(s.key), silver: 0 });
        if (s.relic) coreRelic += tries * INFUSE_MAT_COUNT; else coreAcc += tries * INFUSE_MAT_COUNT;
      }
      add(INFUSE_MAT.relic.icon, INFUSE_MAT.relic.name, coreRelic);
      add(INFUSE_MAT.acc.icon, INFUSE_MAT.acc.name, coreAcc);
    }
    return {
      rows, mats, unknown, optStages,
      matGold: mats.reduce((a, x) => a + x.gold, 0),
      tries: rows.reduce((a, r) => a + r.tries, 0),
      gold: rows.reduce((a, r) => a + r.gold, 0),
      silver: rows.reduce((a, r) => a + r.silver, 0),
    };
  }, [board, boostBy, optBy, tab, prices]);

  // ----- 옵션 목표 비용 — 고른 칸의 목표 -----
  // 연마 목표 — 칸마다 줄 다섯 개의 원하는 효과('' = 목표 없음). 수치 기준(1 최상급 · 0 상관없음)은 묶음(장비 = 왼쪽 8칸 / 장신구 · 보구 = 오른쪽 8칸)에 하나.
  // 화면도 묶음 탭으로 나눠 본다
  const [polishNames, setPolishNames] = useState<Record<string, string[]>>({});
  const [polishTier, setPolishTier] = useState<Record<Side, 0 | 1>>({ left: 1, right: 1 });
  const [polishSide, setPolishSide] = useState<Side>('left');
  // 묶음별 합계. 조율석은 종류(무기 · 방어구 · 보구 · 장신구)마다 달라 따로 센다
  const polishPlan = useMemo(() => {
    const bySlot: Record<string, GoalCost> = {};
    const stones: Record<PolishKind, number> = { weapon: 0, armor: 0, relic: 0, acc: 0 };
    const gold: Record<Side, number> = { left: 0, right: 0 };
    const gear: Record<Side, number> = { left: 0, right: 0 };
    for (const s of ALL) {
      const v = board[s.key];
      const c = v ? polishSlotCost(s, v, polishNames[s.key]?.map(name => ({ name, tier: polishTier[s.side] }))) : null;
      if (!c) continue;
      bySlot[s.key] = c;
      stones[kindOf(s)] += c.tries * CONVERT_MAT_COUNT;
      gold[s.side] += c.gold;
      gear[s.side] += c.polishes * POLISH_MAT_COUNT;
    }
    return { bySlot, stones, gold, gear };
  }, [board, polishNames, polishTier]);
  const [infuseGoals, setInfuseGoals] = useState<Record<string, InfuseGoal>>({});
  // 보유 마력 제어기 개수(직접 입력) — 넣으면 이 개수 안에서 주입이 가장 적은 사용법으로 계산 · 자동 돌리기를 한다.
  // 비우면 제어기를 상점에서 블루 크리스탈로 사서 쓴다고 본다(아래 환율로 골드 환산) — 주입 비용 + 제어기 값이 가장 적은 사용법
  const [ctrlOwned, setCtrlOwned] = useState('');
  // 환율 — 블루 크리스탈 100개당 골드(기본값은 2026-12-27 화폐 거래소 시세 근처). 0 이면 제어기에 값을 매기지 않는다.
  // 화면에서는 따로 묻지 않고 '제어기 1개 = 블루 크리스탈 N개 = 골드 얼마'의 골드 칸을 고치면 거기서 거꾸로 구한다
  const [crystalRate, setCrystalRate] = useState(19500);
  // chance = 1회 확률(마력 주입만 — 연마는 줄마다 달라 줄 옆에 따로 적는다), tries = 평균 횟수, mats = 드는 재료 개수
  const goalCost = useMemo((): GoalCost | null => {
    const s = curKey ? SLOT[curKey] : null;
    const v = curKey ? board[curKey] : null;
    if (!s || !v || !curKey) return null;
    if (tab === 'infuse' && s.side === 'right') {
      const goal = infuseGoals[curKey] ?? [];
      if (infuseGoalOdds(goal).chance <= 0) return null;
      const m = infuseMatOf(s);
      const owned = ctrlOwned === '' ? null : Number(ctrlOwned);
      const corePrice = prices[MAT_PRICE_ID[m.icon]] ?? 0;
      // 보유 개수를 비웠으면 상점 값(블루 크리스탈 × 환율)으로 사서 쓴다 — 보유분은 값을 치지 않는다
      const ctrlGold = owned == null ? m.controllerCrystal * crystalRate / 100 : 0;
      const plan = ctrlGold > 0
        ? infuseGoalOptimal(goal, infuseGoldOf(curKey) + INFUSE_MAT_COUNT * corePrice, ctrlGold * TRANSMUTE_MAT_COUNT)
        : infuseGoalOwned(goal, owned);
      if (!plan) return null;
      const { chance } = plan;
      const tries = plan.tries ?? 1 / chance;
      const core = tries * INFUSE_MAT_COUNT;
      const ctrl = plan.ctrl ?? tries * plan.controllers * TRANSMUTE_MAT_COUNT;
      return {
        plan, owned, ctrlGold, rules: plan.rules,
        chance, tries, polishes: 0, gold: tries * infuseGoldOf(curKey), matGold: core * corePrice + ctrl * ctrlGold,
        mats: [
          { icon: m.icon, name: m.name, count: core, gold: core * corePrice },
          { icon: m.controllerIcon, name: m.controllerName, count: ctrl, gold: ctrl * ctrlGold },
        ],
      };
    }
    return null;
  }, [tab, curKey, board, infuseGoals, prices, ctrlOwned, crystalRate]);

  // ----- 마력 주입: 제어기 — 보유 개수를 넣으면 그 안에서 주입이 가장 적은 사용법, 비우면 상점에서 사서 쓸 때 총비용이 가장 적은 사용법 -----
  // 제목 줄의 오른쪽 칸(확률 상자 바로 위) 왼쪽 끝: 보유 개수 칸 · 최적 사용법 버튼. 사용법(주입 결과가 목표와 몇 칸 틀렸을 때 변성을 쓰는지)은 버튼을 눌러야 뜬다
  const [showGuide, setShowGuide] = useState(false);
  const ctrlPanel = () => {
    if (!slot || !active(slot)) return null;
    const name = (x: OptimalRule) => (x.kind > 0 && x.grade > 0 ? `종류 ${x.kind} + 등급 ${x.grade}칸` : x.kind > 0 ? `종류 ${x.kind}칸` : `등급 ${x.grade}칸`);
    const first = (x: OptimalRule) => x.use[TRANSMUTE_TRIES - 1];
    const rules = goalCost?.rules ?? [];
    const yes = rules.filter(x => first(x) > 0.999), some = rules.filter(x => first(x) >= 0.001 && first(x) <= 0.999), no = rules.filter(x => first(x) < 0.001);
    const none = yes.length === 0 && some.length === 0;
    const m = infuseMatOf(slot);
    return (
      <>
        <label className={styles.ctrlField}>
          <span className={styles.ctrlLead}><img src={ICON(m.controllerIcon)} alt={m.controllerName} />보유</span>
          <input type="text" inputMode="numeric" value={ctrlOwned ? Number(ctrlOwned).toLocaleString('ko-KR') : ctrlOwned} placeholder="보유 개수" aria-label={`보유 ${m.controllerName} 개수`} onChange={e => setCtrlOwned(e.target.value.replace(/[^0-9]/g, '').slice(0, 7))} />
          <span>개</span>
        </label>
        <span className={styles.ctrlPopWrap}>
          <button type="button" className={styles.ctrlGuideBtn} aria-expanded={showGuide} disabled={!goalCost?.plan} title={goalCost?.plan ? undefined : '옵션 목표를 먼저 정하세요'} onClick={() => setShowGuide(v => !v)}>최적 사용법</button>
          {showGuide && goalCost?.plan && (
            <>
              <div className={styles.ctrlBackdrop} onClick={() => setShowGuide(false)} />
              <div className={styles.ctrlPop} role="dialog" aria-label="마력 제어기 최적 사용법">
                <b>{goalCost.owned != null ? `${fmt(goalCost.owned)}개로 주입을 가장 적게 하려면` : goalCost.ctrlGold ? `1개 ${fmt(Math.round(goalCost.ctrlGold))}골드에 사서 가장 싸게 하려면` : '제한 없이 쓸 때'}</b>
                <ul className={styles.ctrlGuide}>
                  {yes.length > 0 && <li className={styles.ctrlYes}><span>변성 사용</span>{no.length === 0 && some.length === 0 ? '틀린 칸 3칸 이하' : `틀린 칸이 ${yes.map(name).join(' · ')}`}</li>}
                  {some.map(x => <li key={`${x.kind}.${x.grade}`}><span>쉬운 칸만</span>틀린 칸이 {name(x)}</li>)}
                  <li className={styles.ctrlNo}><span>다시 주입</span>{none ? '변성을 쓰지 않습니다' : no.length > 0 ? `틀린 칸이 ${no.map(name).join(' · ')} 이상` : '틀린 칸 4칸 이상'}</li>
                </ul>
                <p>주입 결과가 목표와 틀린 칸(종류 · 등급) 수 기준입니다. {goalCost.owned != null ? '제어기가 줄어들수록 더 아껴 씁니다. ' : goalCost.ctrlGold ? '주입 비용과 제어기 값을 더한 총비용이 가장 적은 쪽을 고릅니다. ' : ''}목표까지 자동은 이대로 돌립니다.</p>
              </div>
            </>
          )}
        </span>
      </>
    );
  };

  // ----- 마력 주입: 제어기 1개 값 — 제목 줄의 오른쪽 칸(확률 상자 바로 위) 오른쪽 끝. 제어기 1개 = 블루 크리스탈 N개 = 골드 얼마 -----
  // 골드 칸을 고치면 환율이 바뀐다(환율 칸을 따로 두지 않는다). 보유 개수를 비웠을 때 이 값으로 사서 쓴다고 본다
  const ctrlWorth = () => {
    if (!slot || !active(slot)) return null;
    const m = infuseMatOf(slot);
    return (
      <label className={styles.ctrlField} title={`${m.controllerName} 1개 = 상점 블루 크리스탈 ${m.controllerCrystal}개 (주간 구매 제한) · 골드는 지금 환율에 맞게 고치세요`}>
        <span className={styles.ctrlLead}>
          <img src={ICON(m.controllerIcon)} alt={m.controllerName} />1개<i>=</i>
          <img src="/blue.webp" alt="블루 크리스탈" />{m.controllerCrystal}<i>=</i>
          <img src="/gold.webp" alt="골드" />
        </span>
        <input type="text" inputMode="numeric" value={crystalRate > 0 ? fmt(m.controllerCrystal * crystalRate / 100) : ''} placeholder="골드" aria-label={`${m.controllerName} 1개(블루 크리스탈 ${m.controllerCrystal}개)의 골드 값`} onChange={e => { const v = Number(e.target.value.replace(/[^0-9]/g, '').slice(0, 7)); setCrystalRate(v * 100 / m.controllerCrystal); }} />
      </label>
    );
  };

  // 지금 고른 제어기 사용 기준의 판단 — 자동 돌리기와, 직접 누를 때의 목표 달성 확인이 쓴다
  const goalPlan = goalCost?.plan;

  // ----- 마력 주입 돌려 보기 -----
  // 주입 1회 = 3줄(종류 · 등급 6칸)을 전부 새로 뽑는다. 그 뒤 변성 3회까지 — 한 줄의 종류나 등급 하나만 다시 뽑는다.
  // 돌려 보기만 한다 — 게임의 저장(슬롯에 반영)은 없다. 위상 경험치도 여기서 다루지 않는다
  const doInfuse = () => {
    if (!st || !curKey) return;
    const cand = Array.from({ length: INFUSE_LINES }, rollLine);
    patch(curKey, { cand, tries: TRANSMUTE_TRIES });
    spend('infuse', infuseGoldOf(curKey), { stone: { core: INFUSE_MAT_COUNT } });
    setFx(null);
    setMsg(goalPlan?.done(cand) ? { ok: true, win: true, text: '목표 달성' } : null);
  };
  const doTransmute = (line: number, what: 'kind' | 'grade') => {
    if (!st || !curKey || !st.cand || st.tries <= 0) return;
    const before = st.cand[line];
    const after: InfuseOpt = what === 'kind' ? { ...before, idx: pickIndex(INFUSE_EFFECT_CHANCE) } : { ...before, grade: pickIndex(INFUSE_GRADE_CHANCE) };
    const cand = st.cand.map((c, i) => (i === line ? after : c));
    patch(curKey, { cand, tries: st.tries - 1 });
    spinAt(line, what);
    // 변성은 마력 제어기만 든다 (인게임 화면에 골드 표시 없음)
    spend('infuse', 0, { stone: { controller: TRANSMUTE_MAT_COUNT }, tries: 0 });
    if (goalPlan?.done(cand)) { setMsg({ ok: true, win: true, text: '목표 달성 (변성으로 맞춤)' }); return; }
    // 무엇이 무엇으로 바뀌었는지 알려 준다 — 같은 결과가 다시 나오면 화면이 그대로라 안 눌린 것처럼 보인다
    const from = what === 'kind' ? INFUSE_EFFECTS[before.idx].name : INFUSE_GRADES[before.grade];
    const to = what === 'kind' ? INFUSE_EFFECTS[after.idx].name : INFUSE_GRADES[after.grade];
    setMsg({ ok: from !== to, text: from === to ? `${line + 1}번째 줄 ${what === 'kind' ? '종류' : '등급'} · 같은 결과 (${to})` : `${line + 1}번째 줄 ${from} → ${to}` });
  };

  // ----- 마력 주입 자동 돌리기 — 아래 옵션 목표가 나올 때까지 주입을 계속 누른다(실제로 뽑는다) -----
  // 변성은 아래에서 고른 제어기 사용 기준대로 쓴다. 변성할 판은 한 칸씩 천천히 보여 주고, 버리는 판은 빠르게 넘긴다.
  // 오래 걸리는 목표는 뒤로 갈수록 한 번에 여러 판을 넘긴다(화면에는 마지막 판만 보인다). 목표가 나오면 그 판에서 멈춘다
  const autoRun = useRef<{ key: string; plan: InfusePlan; cand: InfuseOpt[] | null; left: number; count: number; ctrlLeft: number | null; timer: ReturnType<typeof setTimeout> | null } | null>(null);
  const [auto, setAuto] = useState(false);
  const stopAuto = () => {
    if (autoRun.current?.timer) clearTimeout(autoRun.current.timer);
    autoRun.current = null;
    setAuto(false);
  };
  // 칸이나 탭을 바꾸면 멈춘다
  useEffect(() => stopAuto, [tab, curKey]);
  const AUTO_FAST = 70, AUTO_SLOW = 550, AUTO_LIMIT = 3_000_000;
  const autoStep = () => {
    const a = autoRun.current;
    if (!a) return;
    const finish = (text: string) => { setMsg({ ok: true, win: true, text }); stopAuto(); };
    const next = (ms: number) => { a.timer = setTimeout(autoStep, ms); };
    // ctrlLeft = 남은 보유 제어기(null = 제한 없음). 다 쓰면 변성 없이 주입만 한다
    const act = a.cand && a.ctrlLeft !== 0 ? a.plan.decide(a.cand, a.left, a.ctrlLeft ?? undefined) : null;
    if (a.cand && act) {
      // 변성 한 칸 — 고른 기준이 정한 칸을 다시 뽑는다
      const before = a.cand[act.line];
      const after: InfuseOpt = act.what === 'kind' ? { ...before, idx: pickIndex(INFUSE_EFFECT_CHANCE) } : { ...before, grade: pickIndex(INFUSE_GRADE_CHANCE) };
      a.cand = a.cand.map((c, i) => (i === act.line ? after : c));
      a.left--;
      if (a.ctrlLeft != null) a.ctrlLeft--;
      patch(a.key, { cand: a.cand, tries: a.left });
      spinAt(act.line, act.what);
      spend('infuse', 0, { stone: { controller: TRANSMUTE_MAT_COUNT }, tries: 0 });
      if (a.plan.done(a.cand)) return finish(`목표 달성 · 주입 ${fmt(a.count)}회째 (변성으로 맞춤)`);
      const from = act.what === 'kind' ? INFUSE_EFFECTS[before.idx].name : INFUSE_GRADES[before.grade];
      const to = act.what === 'kind' ? INFUSE_EFFECTS[after.idx].name : INFUSE_GRADES[after.grade];
      setMsg({ ok: from !== to, text: `변성 · ${act.line + 1}번째 줄 ${from} → ${to}` });
      return next(AUTO_SLOW);
    }
    // 주입 — 변성할 만한 판이나 목표가 나올 때까지, 한 번에 batch 판까지 넘긴다
    // 아주 어려운 목표가 화면을 몇 시간씩 붙잡지 않게 — 오래 걸릴수록 묶음을 키우고, AUTO_LIMIT 회를 넘기면 멈춘다
    if (a.count >= AUTO_LIMIT) { setMsg({ ok: false, text: `주입 ${fmt(a.count)}회까지 목표가 나오지 않아 멈췄습니다` }); stopAuto(); return; }
    const batch = a.count < 150 ? 1 : a.count < 1500 ? 10 : a.count < 15000 ? 100 : a.count < 150000 ? 1000 : 5000;
    let n = 0, hit = false, more = false;
    while (n < batch && !hit && !more) {
      a.cand = Array.from({ length: INFUSE_LINES }, rollLine);
      a.left = TRANSMUTE_TRIES;
      n++;
      hit = a.plan.done(a.cand);
      more = !hit && a.ctrlLeft !== 0 && !!a.plan.decide(a.cand, a.left, a.ctrlLeft ?? undefined);
    }
    a.count += n;
    setFx(null);
    patch(a.key, { cand: a.cand, tries: a.left });
    spend('infuse', infuseGoldOf(a.key) * n, { stone: { core: INFUSE_MAT_COUNT * n }, tries: n });
    if (hit) return finish(`목표 달성 · 주입 ${fmt(a.count)}회째`);
    setMsg({ ok: more, text: more ? `주입 ${fmt(a.count)}회째 · 변성 시도` : `주입 ${fmt(a.count)}회째` });
    next(more ? AUTO_SLOW : AUTO_FAST);
  };
  const startAuto = () => {
    const plan = goalPlan;
    if (!curKey || !st || !plan) return;
    // 지금 떠 있는 주입 결과가 이미 목표면 돌릴 게 없다
    if (st.cand && plan.done(st.cand)) { setMsg({ ok: true, text: '이미 목표가 나와 있습니다' }); return; }
    autoRun.current = { key: curKey, plan, cand: null, left: 0, count: 0, ctrlLeft: goalCost?.owned ?? null, timer: null };
    setAuto(true);
    autoStep();
  };

  // ----- 칸 한 줄 -----
  const row = (s: SlotDef) => {
    const v = board[s.key];
    const on = active(s);
    const picked = on && curKey === s.key;
    const cls = `${styles.row} ${picked ? styles.rowOn : ''} ${!on ? styles.rowOff : ''} ${!v ? styles.rowEmpty : ''}`;
    const common = {
      role: 'button' as const,
      tabIndex: on ? 0 : -1,
      'aria-pressed': picked,
      'aria-disabled': !on,
      className: cls,
      onClick: () => choose(s),
      onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(s); } },
    };
    if (!v) {
      return (
        <div key={s.key} {...common} aria-label={`${s.label} 칸 비어 있음`}>
          <span className={styles.rowIcon}><em>{s.label}</em></span>
          <span className={styles.rowName}><b>{s.label}</b></span>
          {on && <span className={styles.rowAdd} aria-hidden="true">+</span>}
        </div>
      );
    }
    const lv = levelOf(v);
    const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
    const pair = (label: string, now: number, target: number | null, nowList: number[], max: number,
      onNow: (n: number) => void, onTarget: (n: number | null) => void) => (
      <span className={styles.stages}>
        <StageSelect
          label={`${s.label} 현재 ${label}`}
          tone={styles.pillNow}
          value={String(now)}
          options={nowList.map(n => ({ value: String(n), label: String(n) }))}
          onChange={x => onNow(Number(x))}
        />
        <i aria-hidden="true" />
        <StageSelect
          label={`${s.label} 목표 ${label}`}
          tone={target == null ? styles.pillEmpty : styles.pillTarget}
          value={target == null ? '' : String(target)}
          options={[{ value: '', label: '목표' }, ...range(now + 1, max).map(n => ({ value: String(n), label: String(n) }))]}
          onChange={x => onTarget(x === '' ? null : Number(x))}
        />
      </span>
    );
    const keep = (t: number | null, now: number) => (t != null && t <= now ? null : t);
    return (
      <div key={s.key} {...common}>
        <span className={styles.rowIcon} style={{ ['--grade' as string]: gradeColor(v) }}>{v.icon ? <img src={v.icon} alt="" /> : <em>{s.label}</em>}</span>
        <span className={styles.rowName}>
          <b>{s.label}</b>
          <small><i style={{ background: gradeColor(v) }} />{gradeName(v)}{lv != null ? ` · ${lv}` : ''}</small>
        </span>
        <span className={styles.rowValue}>
          {tab === 'refine' && (s.side === 'left'
            ? pair('재련 단계', v.stage, v.target, range(0, REFINE_MAX), REFINE_MAX,
              n => patch(s.key, { stage: n, jangin: 0, target: keep(v.target, n) }),
              t => patch(s.key, { target: t }))
            : <b>{v.phase}<em>위상</em></b>)}
          {/* 마력 주입도 위상 목표가 없다 — 지금 위상만 고른다(옵션 수치가 위상을 따라간다) */}
          {tab === 'infuse' && (s.side === 'right'
            ? (
              <span className={styles.stages}>
                <StageSelect
                  label={`${s.label} 현재 위상`}
                  tone={styles.pillNow}
                  value={String(v.phase)}
                  options={range(1, MAX_PHASE).map(n => ({ value: String(n), label: String(n) }))}
                  onChange={x => patch(s.key, { phase: Number(x), saturation: 0 })}
                />
                <em>위상</em>
              </span>
            )
            : <b>{v.stage}<em>단계</em></b>)}
        </span>
      </div>
    );
  };

  const u = used[tab];
  const anyUsed = u.gold > 0 || u.tries > 0 || Object.keys(u.stone).length > 0;

  // ----- 가운데 작업 화면 — 배치만 게임 성장 관리 창을 따르고, 모양은 페이지의 나머지와 같게 둔다 -----
  // 위: 칸 그림 · 이름 · 단계 / 가운데: 효과 줄(연마) · 성공률 상자(재련) · 옵션 3줄(마력 주입) / 아래: 재료 · 비용 · 버튼
  const stage = () => {
    if (!st || !slot || !curKey || !active(slot)) {
      return (
        <div className={styles.idle}>
          <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M20 20l-3.6-3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <p>{filled ? '칸을 고르세요' : '캐릭터를 검색하거나 빈 칸을 눌러 장비를 놓으세요'}</p>
        </div>
      );
    }
    const icon = (
      <span className={styles.gIcon} style={{ ['--grade' as string]: gradeColor(st) }}>{st.icon ? <img src={st.icon} alt="" /> : <em>{slot.label}</em>}</span>
    );
    const toast = msg && <span className={`${styles.gMsg} ${msg.ok ? styles.gMsgOk : styles.gMsgBad}`} role="status">{msg.text}</span>;
    const arrows = <i aria-hidden="true">&rsaquo;&rsaquo;&rsaquo;</i>;
    // 효과 변환 · 변성 버튼 — 게임과 같은 새로고침(돌리기) 모양
    const refresh = (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" />
      </svg>
    );

    if (tab === 'refine') {
      const max = st.stage >= REFINE_MAX;
      const unknown = refineBaseProb(st.stage) <= 0;
      const boost = boostOf(slot);
      const prob = st.jangin >= 1 ? 1 : refineProb(st.stage, boost, !!slot.weaponSide, costKindOf(slot));
      const cost = refineCostOf(costKindOf(slot), st.stage);
      const gain = !max && !unknown && st.jangin < 1 ? Math.min(1 - st.jangin, prob / JANGIN_ACCUMULATE_DIVIDER) : 0;
      return (
        <>
          <div className={styles.gHead}>
            {icon}
            <h2 className={styles.gName}>{slot.label} 슬롯</h2>
            <p className={styles.gStep}>
              <span>{st.stage}단계</span>
              {!max && <>{arrows}<b>{st.stage + 1}단계</b></>}
            </p>
            <p className={styles.gSub}>장인의 기운 {(st.jangin * 100).toFixed(2)}%{gain > 0 && <em>(+{(gain * 100).toFixed(2)}%)</em>}</p>
            {toast}
          </div>
          <div className={styles.gRateBox}>
            <span>재련 성공률</span>
            <b>{max ? '최고 단계' : unknown ? '-' : `${(prob * 100).toFixed(2)}%`}</b>
            <div className={styles.gBar}><i style={{ width: `${Math.min(100, st.jangin * 100)}%` }} /></div>
          </div>
          {unknown && !max && <p className={styles.gNote}>6 ~ 10단계는 확률이 확인되지 않아 돌려 볼 수 없습니다</p>}
          <div className={styles.gMats}>
            <div className={styles.gMatGroup}>
              <span className={styles.gMatTitle}>필수 재료</span>
              <div className={styles.gMatRow}>
                <span className={styles.gMat}>
                  <img src={ICON(slot.weaponSide ? 'life_destruction' : 'life_guardian')} alt="" />
                  <b>{fmt(cost.mat)}</b>
                  <small>{slot.weaponSide ? '생명의 파괴석' : '생명의 수호석'}</small>
                </span>
                <span className={styles.gMat}>
                  <img src={ICON('fusion')} alt="" />
                  <b>{fmt(cost.fusion)}</b>
                  <small>루멘테르 융화 재료</small>
                </span>
              </div>
            </div>
            <div className={styles.gMatGroup}>
              <span className={styles.gMatTitle}>선택 재료</span>
              <button type="button" aria-pressed={boost} className={`${styles.gMat} ${styles.gMatPick} ${boost ? styles.gMatPickOn : ''}`} onClick={() => toggleBoost(slot.weaponSide ? 'weapon' : 'armor')}>
                <i className={styles.gCheck} aria-hidden="true">{boost ? '✓' : ''}</i>
                <img src={ICON(slot.weaponSide ? 'great_ember' : 'great_needle')} alt="" />
                <b>{fmt(cost.aux)}</b>
                <small>{slot.weaponSide ? '위대한 불씨' : '위대한 바늘'}</small>
              </button>
            </div>
          </div>
          <div className={styles.gRows}>
            <div><span>재련 비용</span><b><Silver value={cost.silver} /><Gold value={cost.gold} /></b></div>
          </div>
          <div className={styles.gActions}>
            <button type="button" className={styles.gBtn} disabled={max || unknown} onClick={() => attempt(1)}>슬롯 재련</button>
            <button type="button" className={`${styles.gBtn} ${styles.gBtnSub}`} disabled={max || unknown} onClick={() => attempt(10)}>10회</button>
          </div>
        </>
      );
    }

    // 마력 주입 — 눌러 보는 화면. 주입 결과가 있으면 그 3줄(변성 가능), 없으면 지금 저장된 3줄을 보여 준다
    const shown = st.cand ?? st.saved;
    const canTransmute = !!st.cand && st.tries > 0;
    const mat = infuseMatOf(slot);
    // 변성은 마력 주입을 한 뒤에만, 주입 1회당 3번까지 된다. 잠긴 버튼을 눌러도 아무 반응이 없으면 고장처럼 보여서 이유를 알려 준다
    // 방금 변성한 칸 — 새로고침 그림이 한 바퀴 돌고 칸이 톡 튄다. 목표 달성이면 여섯 칸 전부 초록 테두리
    const spinKey = (line: number, what: 'kind' | 'grade') => (st.cand && fx && fx.line === line && fx.what === what ? `spin${fx.n}` : undefined);
    const cell = (line: number, what: 'kind' | 'grade') =>
      `${styles.gCell} ${spinKey(line, what) ? styles.gCellNew : ''} ${msg?.win && st.cand ? styles.gCellWin : ''}`;
    const transmute = (line: number, what: 'kind' | 'grade') => {
      if (canTransmute) doTransmute(line, what);
      else setMsg({ ok: false, text: st.cand ? '변성 3회를 다 썼습니다 · 마력 주입을 다시 누르세요' : '마력 주입을 먼저 누르세요' });
    };
    return (
      <>
        <div className={styles.gHead}>
          {icon}
          <h2 className={styles.gName}>{slot.label} 슬롯<small className={styles.gPhaseText}>제 {st.phase}위상</small></h2>
          {/* 좁은 화면 — 장비 칸은 고르기만 하고(그림 · 이름), 위상은 여기서 바꾼다 */}
          <span className={styles.gPhasePick}>
            <StageSelect
              label={`${slot.label} 현재 위상`}
              tone={styles.pillNow}
              value={String(st.phase)}
              options={Array.from({ length: MAX_PHASE }, (_, k) => ({ value: String(k + 1), label: String(k + 1) }))}
              onChange={x => patch(curKey, { phase: Number(x), saturation: 0 })}
            />
            위상
          </span>
        </div>
        <div className={styles.gCyl}>
          {/* 옵션 줄 머리 — 왼쪽 무엇을 보고 있는지 / 오른쪽 남은 변성(점 3개). 변성 버튼이 바로 아래 줄에 있어 여기 둔다 */}
          <div className={styles.gCylHead}>
            <span className={styles.gLabel}>{st.cand ? '주입 결과' : '현재 저장된 옵션'}</span>
            <span className={styles.gLeft} aria-label={`남은 변성 ${st.cand ? st.tries : 0}회`}>
              남은 변성
              {Array.from({ length: TRANSMUTE_TRIES }).map((_, k) => <i key={k} className={st.cand && k < st.tries ? styles.gLeftOn : ''} />)}
            </span>
          </div>
          {Array.from({ length: INFUSE_LINES }).map((_, i) => {
            const o = shown?.[i];
            return (
              <div key={i} className={`${styles.gOpt}`}>
                {o ? (
                  <>
                    {/* 게임 화면처럼 한 줄을 두 칸으로 나눈다 — 왼쪽 칸 = 종류(+ 종류 변성), 오른쪽 칸 = 수치 · 등급(+ 등급 변성) */}
                    <span className={cell(i, 'kind')}>
                      <button key={spinKey(i, 'kind')} type="button" className={`${styles.gRound} ${canTransmute ? '' : styles.gRoundOff} ${spinKey(i, 'kind') ? styles.gSpin : ''}`} aria-label={`${i + 1}번째 줄 종류 변성`} title="종류 변성" aria-disabled={!canTransmute} onClick={() => transmute(i, 'kind')}>{refresh}</button>
                      <span className={styles.gOptName} style={{ color: INFUSE_GRADE_COLORS[kindTier(o.idx)], fontWeight: KIND_WEIGHT[kindTier(o.idx)] }}>{INFUSE_EFFECTS[o.idx].name}</span>
                    </span>
                    {/* 상급 · 최상급은 등급 색 테두리로 띄운다 */}
                    <span className={`${cell(i, 'grade')} ${st.cand && o.grade >= 3 ? styles.gCellHigh : ''}`} style={{ ['--g' as string]: INFUSE_GRADE_COLORS[o.grade] }}>
                      <span className={styles.gOptValue} style={{ color: INFUSE_GRADE_COLORS[o.grade] }}>{infuseText(o, st.phase, !!slot.relic)} ({INFUSE_GRADES[o.grade]})</span>
                      <button key={spinKey(i, 'grade')} type="button" className={`${styles.gRound} ${canTransmute ? '' : styles.gRoundOff} ${spinKey(i, 'grade') ? styles.gSpin : ''}`} aria-label={`${i + 1}번째 줄 등급 변성`} title="등급 변성" aria-disabled={!canTransmute} onClick={() => transmute(i, 'grade')}>{refresh}</button>
                    </span>
                  </>
                ) : <span className={styles.gOptEmpty}>저장된 옵션 없음</span>}
              </div>
            );
          })}
          {/* 알림 줄 — 옵션 6칸 바로 아래. 주입 횟수 · 변성 결과 · 목표 달성이 여기에 나온다 */}
          <div className={`${styles.gFeed} ${!msg ? '' : msg.win ? styles.gFeedWin : msg.ok ? styles.gFeedOk : styles.gFeedBad}`} role="status">
            {msg?.text}
          </div>
        </div>
        {/* 1회 비용 — 한 줄에 하나: 이름 | 재료 · 골드 */}
        <div className={styles.gRows}>
          <div>
            <span>마력 주입 1회</span>
            <b>
              <span className={styles.gRowMat}><img src={ICON(mat.icon)} alt="" />{mat.name} {INFUSE_MAT_COUNT}개</span>
              <Gold value={infuseGoldOf(curKey)} />
            </b>
          </div>
          <div>
            <span>마력 변성 1회</span>
            <b><span className={styles.gRowMat}><img src={ICON(mat.controllerIcon)} alt="" />{mat.controllerName} {TRANSMUTE_MAT_COUNT}개</span></b>
          </div>
        </div>
        <div className={styles.gActions}>
          <button type="button" className={styles.gBtn} disabled={auto} onClick={doInfuse}>마력 주입</button>
          {/* 목표가 나올 때까지 자동으로 누른다 — 돌아가는 동안은 멈춤 버튼 */}
          {auto
            ? <button type="button" className={`${styles.gBtn} ${styles.gBtnStop}`} onClick={stopAuto}>멈춤</button>
            : <button type="button" className={styles.gBtn} disabled={!goalPlan} title={goalPlan ? '아래 옵션 목표가 나올 때까지 자동으로 주입합니다' : '아래에서 옵션 목표를 먼저 정하세요'} onClick={startAuto}>목표까지 자동</button>}
        </div>
        {anyUsed && (
          <div className={styles.gUsed}>
            <span className={styles.gUsedTitle}>누적</span>
            <span>주입 <b>{fmt(u.tries)}</b>회</span>
            <span><img src="/gold.webp" alt="골드" /><b>{fmt(u.gold)}</b></span>
            <span><img src={ICON(mat.icon)} alt={mat.name} /><b>{fmt(u.stone.core ?? 0)}</b></span>
            <span><img src={ICON(mat.controllerIcon)} alt={mat.controllerName} /><b>{fmt(u.stone.controller ?? 0)}</b></span>
            <button type="button" className={styles.clear} onClick={() => setUsed(v => ({ ...v, infuse: noUse() }))}>지우기</button>
          </div>
        )}
      </>
    );
  };

  const pct4 = (x: number) => `${(x * 100).toFixed(4)}%`;
  const pct2 = (x: number) => `${(x * 100).toFixed(2)}%`;

  // ----- 옵션 목표 비용 — 원하는 옵션을 정하면 그게 나올 때까지 평균 몇 번, 얼마가 드는지 -----
  const goalPanel = () => {
    const on = !!(st && slot && curKey && active(slot));
    let editor: React.ReactNode = <p className={styles.planEmpty}>칸을 고르면 그 칸의 옵션 목표를 정할 수 있습니다</p>;
    if (on && st && slot && curKey) {
      const key = curKey;
      if (tab === 'infuse') {
        const g = infuseGoals[key] ?? [];
        editor = (
          <div className={styles.goalList}>
            {Array.from({ length: INFUSE_LINES }).map((_, i) => {
              const w = g[i] ?? NO_INFUSE_WANT;
              const set = (p: Partial<InfuseWant>) => setInfuseGoals(m => {
                const list = Array.from({ length: INFUSE_LINES }, (_x, k) => m[key]?.[k] ?? NO_INFUSE_WANT);
                list[i] = { ...list[i], ...p };
                return { ...m, [key]: list };
              });
              return (
                <div key={i} className={styles.goalRow}>
                  <span className={styles.goalNo}>원하는 줄 {i + 1}</span>
                  <select className={styles.goalSelect} value={w.type} aria-label={`원하는 줄 ${i + 1} 종류`} onChange={e => set({ type: Number(e.target.value) })}>
                    <option value={-1}>목표 없음</option>
                    <option value={ANY_INFUSE_TYPE}>옵션 상관 없음</option>
                    {INFUSE_EFFECTS.map((d, k) => <option key={d.name} value={k}>{d.name} ({pct2(d.chance)})</option>)}
                  </select>
                  <select className={styles.goalSelect} value={w.grade} aria-label={`원하는 줄 ${i + 1} 등급`} onChange={e => set({ grade: Number(e.target.value) })}>
                    {/* 등급마다 자기 확률(합 100%)을 보여 준다. 목표는 '고른 등급 이상' — 더 높은 등급이 떠도 성공이다 */}
                    <option value={ANY_INFUSE_GRADE}>수치 상관 없음</option>
                    {INFUSE_GRADES.map((n, k) => (
                      <option key={n} value={k}>{n}{w.type >= 0 ? ` ${infuseText({ idx: w.type, grade: k }, st.phase, !!slot.relic)}` : ''} ({pct2(INFUSE_GRADE_CHANCE[k])})</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        );
      }
    }
    return editor;
  };

  // ----- 옵션 목표 기댓값 — 위에서 정한 옵션이 나올 때까지 평균 얼마가 드는지 -----
  const goalResult = () => (
    <>
      {/* 제목 · 고르는 칸 · 확률 줄은 같은 판 바로 위에 있다(goalSplit) — 여기서는 재료 카드만 그린다 */}
      {goalCost && (
        <Row className="g-3 justify-content-center">
          {goalCost.mats.map(m => (
            <Col key={m.name} xs={6} md={3} style={{ minWidth: 0 }}>
              <MaterialCard icon={m.icon ? ICON(m.icon) : '장비'} name={m.name} amount={Math.round(m.count)} color="#818cf8" cost={m.gold > 0 ? m.gold : undefined} reserveCostSpace />
            </Col>
          ))}
          <Col xs={6} md={3} style={{ minWidth: 0 }}>
            <MaterialCard icon="/gold.webp" name="누르는 골드" amount={Math.round(goalCost.gold)} color="#f59e0b" reserveCostSpace />
          </Col>
          <Col xs={6} md={3} style={{ minWidth: 0 }}>
            <MaterialCard icon="/gold.webp" name="총 소모 골드" amount={Math.round(goalCost.gold + goalCost.matGold)} color="#f59e0b" style={{ borderColor: '#f59e0b' }} reserveCostSpace />
          </Col>
        </Row>
      )}
    </>
  );

  // ----- 연마 탭 — 위에서부터: 묶음 탭(장비 / 장신구 · 보구) · 현황(지금 효과 5줄) / 목표(일괄 버튼 + 줄마다 고르는 칸) / 예상 소모 조율석 -----
  // 연마는 직접 돌려 보지 않는다. 골드는 적게 들고 조율석(거래소에 없다)이 모자라는 콘텐츠라, 조율석이 몇 개 드는지가 본론이다.
  // 목표는 재련 탭처럼 건다 — 일괄 버튼으로 한 번에 채우고, 장비 카드에서 줄마다 따로 고친다. 수치 기준(최상급 / 상관없음)은 묶음에 하나
  const polishBoard = () => {
    const side = polishSide;
    const list = side === 'left' ? LEFT : RIGHT;
    const tier = polishTier[side];
    const lineNos = Array.from({ length: MAX_POLISH }, (_, i) => i);
    const isSpecial = (i: number) => i === 2 || i === 4;
    // 묶음 안에서는 효과 이름 · 등장 확률이 같다(수치만 다르다) — 일괄 버튼은 대표 풀 하나로 그린다
    const pool = POLISH_EFFECTS[side === 'left' ? 'weapon' : 'relic'];
    const lined = list.filter(s => board[s.key] && hasLines(board[s.key]!));
    const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
    // 값 색 — 번뜩임 주황 / 상급 쪽 보라 / 가운데 파랑 / 하급 쪽 초록
    const valueColor = (o: PolishOpt, kind: PolishKind, i: number) => {
      const r = polishRatio(o, kind, i);
      return o.flash ? 'var(--orange)' : r >= 0.45 ? '#a855f7' : r >= 0.2 ? 'var(--blue)' : 'var(--green)';
    };
    const nameAt = (key: string, i: number) => polishNames[key]?.[i] ?? '';
    const setLine = (key: string, i: number, name: string) => setPolishNames(m => {
      const next = lineNos.map(k => m[key]?.[k] ?? '');
      next[i] = name;
      return { ...m, [key]: next };
    });
    // 일괄 — 이 묶음의 모든 장비에서 일반 줄(또는 특수 줄) 전부에 같은 효과를 건다. 전부 같은 효과일 때만 그 버튼이 켜진다
    const bulkValue = (special: boolean) => {
      const names = lined.flatMap(s => lineNos.filter(i => isSpecial(i) === special).map(i => nameAt(s.key, i)));
      return names.length > 0 && names.every(n => n === names[0]) ? names[0] : '';
    };
    const setBulk = (special: boolean, name: string) => setPolishNames(m => {
      const next = { ...m };
      for (const s of lined) next[s.key] = lineNos.map(i => (isSpecial(i) === special ? name : m[s.key]?.[i] ?? ''));
      return next;
    });

    // 현황 카드 — 지금 붙은 효과 5줄. 아직 안 열린 줄은 빈 칸
    const statusCard = (s: SlotDef) => {
      const v = board[s.key];
      if (!v) {
        return (
          <div
            key={s.key} role="button" tabIndex={0} className={`${styles.pCard} ${styles.pCardEmpty}`} aria-label={`${s.label} 칸 비어 있음`}
            onClick={() => choose(s)}
            onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(s); } }}
          >
            <span className={styles.pHead}>
              <span className={styles.rowIcon}><em>{s.label}</em></span>
              <span className={styles.pName}><b>{s.label}</b><small>눌러서 장비 놓기</small></span>
            </span>
            <span className={styles.rowAdd} aria-hidden="true">+</span>
          </div>
        );
      }
      const kind = kindOf(s);
      const lv = levelOf(v);
      const cost = polishPlan.bySlot[s.key];
      return (
        <div key={s.key} className={styles.pCard}>
          <div className={styles.pHead}>
            <span className={styles.rowIcon} style={{ ['--grade' as string]: gradeColor(v) }}>{v.icon ? <img src={v.icon} alt="" /> : <em>{s.label}</em>}</span>
            <span className={styles.pName}><b>{s.label}</b><small>{gradeName(v)}{lv != null ? ` · ${lv}` : ''}</small></span>
            {v.base != null && (
              <span className={styles.pStage}>
                연마
                <StageSelect
                  label={`${s.label} 현재 연마 단계`}
                  tone={styles.pillNow}
                  value={String(v.polish)}
                  options={range(0, MAX_POLISH).map(n => ({ value: String(n), label: String(n) }))}
                  onChange={x => patch(s.key, { polish: Number(x) })}
                />
              </span>
            )}
          </div>
          <ol className={styles.pLines}>
            {lineNos.map(i => {
              // 효과 줄이 없는 장비(유물 이하)는 글 없이 빈 칸
              if (!hasLines(v)) return <li key={i} className={styles.pLineBlank} />;
              const o = v.options[i];
              const l = cost?.lines?.find(x => x.line === i);
              const goal = nameAt(s.key, i);
              // 한 줄이 곧 고르는 칸이다 — 목표가 없으면 지금 효과(아직 안 열린 줄은 빈 칸)가 보이고, 눌러서 목표 효과를 고른다.
              // 목표를 고른 줄은 파란 글자로 목표가 보이고, 오른쪽에 그 줄에 드는 평균 조율석(이미 채운 줄은 ✓)이 붙는다
              return (
                <li key={i} className={`${styles.pLineGoal} ${goal ? styles.pLineSet : ''}`}>
                  <select
                    value={goal} aria-label={`${s.label} ${i + 1}번째 줄 — 지금 효과 · 목표 효과 고르기`}
                    style={goal || i >= v.polish ? undefined : { color: valueColor(o, kind, i) }}
                    onChange={e => setLine(s.key, i, e.target.value)}
                  >
                    <option value="">{i < v.polish ? `${o.flash ? '★ ' : ''}${o.name} ${polishText(o, kind, i)}` : ' '}</option>
                    {polishPoolOf(kind, i).map(d => <option key={d.name} value={d.name}>→ {d.name} ({Math.round(d.chance * 100)}%)</option>)}
                  </select>
                  {l && <em className={l.done ? styles.pLineOk : ''} title={l.done ? '목표 달성' : undefined}>{l.done ? '✓' : `${l.tries.toFixed(1)}개`}</em>}
                </li>
              );
            })}
          </ol>
        </div>
      );
    };

    // 묶음 탭의 대표 그림 — 불러온 캐릭터의 무기 · 목걸이 그림, 없으면 그 묶음의 조율석
    const groups: { side: Side; label: string; icon: string; kinds: PolishKind[] }[] = [
      { side: 'left', label: '장비', icon: board.weapon?.icon ?? ICON(TUNE_STONE.weapon.icon), kinds: ['weapon', 'armor'] },
      { side: 'right', label: '장신구 · 보구', icon: board.necklace?.icon ?? ICON(TUNE_STONE.acc.icon), kinds: ['relic', 'acc'] },
    ];
    // 일괄 목표 한 상자 — 줄 종류(일반 / 특수) 이름 아래 효과 타일 여섯 개(이름 크게 · 등장 확률). 켜진 타일을 다시 누르면 해제
    const pickBox = (label: string, sub: string, defs: PolishEffectDef[], special: boolean) => {
      const value = bulkValue(special);
      return (
        <div className={styles.pPickBox}>
          <div className={styles.pPickTitle}><b>{label}</b><span>{sub}</span></div>
          <div className={styles.pPickTiles}>
            {defs.map(d => (
              <button key={d.name} type="button" aria-pressed={value === d.name} className={`${styles.pTile} ${value === d.name ? styles.pTileOn : ''}`} onClick={() => setBulk(special, value === d.name ? '' : d.name)}>
                <b>{d.name}</b><small>등장 {Math.round(d.chance * 100)}%</small>
              </button>
            ))}
          </div>
        </div>
      );
    };
    return (
      <>
        {/* 맨 위 — 묶음 고르기, 그 아래 장비 카드(지금 효과 + 줄마다 목표 고르는 칸) */}
        <div className={styles.plan}>
          <div className={`${styles.tabs} ${styles.pTabs}`} role="tablist" aria-label="장비 묶음">
            {groups.map(g => (
              <button key={g.side} type="button" role="tab" aria-selected={side === g.side} className={`${styles.tab} ${side === g.side ? styles.tabOn : ''}`} onClick={() => setPolishSide(g.side)}>
                <img src={g.icon} alt="" />{g.label}
              </button>
            ))}
          </div>
          <div className={styles.pList}>{list.map(statusCard)}</div>
        </div>

        {/* 목표 — 일괄 버튼만. 줄마다 따로 고치는 칸은 위 장비 카드에 있다 */}
        <div className={styles.plan}>
          <div className={styles.resultHead}>
            <div className={styles.probHead}>
              <h2>일괄 목표</h2>
              <span>누르면 {side === 'left' ? '장비' : '장신구 · 보구'} 전체에 한 번에 걸립니다</span>
            </div>
            {/* 수치 기준 — 원하는 효과가 어떤 수치로 붙어야 성공으로 칠지 */}
            {lined.length > 0 && (
              <div className={styles.pTier}>
                <span>목표 수치</span>
                <div className={`${styles.tabs} ${styles.pTabs}`} role="group" aria-label="목표 수치">
                  {([[1, '최상급'], [0, '상관없음']] as const).map(([t, label]) => (
                    <button key={t} type="button" aria-pressed={tier === t} className={`${styles.tab} ${tier === t ? styles.tabOn : ''}`} onClick={() => setPolishTier(x => ({ ...x, [side]: t }))}>{label}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
          {lined.length === 0 ? (
            <p className={styles.planEmpty}>{list.some(s => board[s.key]) ? '연마 효과 줄은 고대 장비 · 에스더 무기에만 있습니다' : '캐릭터를 불러오거나 위의 빈 칸을 눌러 장비를 놓으세요'}</p>
          ) : (
            <div className={styles.pPick}>
              {pickBox('일반 줄', '1 · 2 · 4번째 줄', pool.normal, false)}
              {pickBox('특수 줄', '3 · 5번째 줄', pool.special, true)}
            </div>
          )}
        </div>

        {midAd}

        <div className={styles.plan}>
          <div className={styles.resultHead}><h2>예상 소모 조율석</h2></div>
          {/* 두 묶음을 같이 보여 준다 — 탭을 오가지 않아도 장비 얼마 · 장신구 얼마가 한눈에 보이게 */}
          {!ALL.some(s => polishPlan.bySlot[s.key]) ? (
            <p className={styles.planEmpty}>{filled ? '목표에서 원하는 효과를 고르면 필요한 조율석이 나옵니다' : '캐릭터를 불러오거나 빈 칸을 눌러 장비를 놓으세요'}</p>
          ) : groups.filter(g => (g.side === 'left' ? LEFT : RIGHT).some(s => polishPlan.bySlot[s.key])).map(g => (
            <React.Fragment key={g.side}>
              <div className={styles.rGroup}>{g.label}</div>
              {/* 장비별 — 그림 · 이름 · 그 장비에 드는 평균 조율석. 목표를 건 장비만 */}
              <div className={styles.pSumList}>
                {(g.side === 'left' ? LEFT : RIGHT).filter(s => polishPlan.bySlot[s.key]).map(s => {
                  const v = board[s.key]!;
                  const c = polishPlan.bySlot[s.key];
                  return (
                    <div key={s.key} className={styles.pSumRow}>
                      <span className={styles.rowIcon} style={{ ['--grade' as string]: gradeColor(v) }}>{v.icon ? <img src={v.icon} alt="" /> : <em>{s.label}</em>}</span>
                      <b>{s.label}</b>
                      <span className={styles.pFoot}>
                        <img src={ICON(TUNE_STONE[kindOf(s)].icon)} alt={TUNE_STONE[kindOf(s)].name} />
                        {c.tries > 0 ? <><b>{c.tries.toFixed(1)}</b>개</> : '달성'}
                      </span>
                    </div>
                  );
                })}
              </div>
              {/* 합계 */}
              <Row className="g-3 justify-content-center">
                {g.kinds.map(kind => (
                  <Col key={kind} xs={6} md={3} style={{ minWidth: 0 }}>
                    <MaterialCard icon={ICON(TUNE_STONE[kind].icon)} name={TUNE_STONE[kind].name} amount={Math.round(polishPlan.stones[kind])} color="#818cf8" reserveCostSpace />
                  </Col>
                ))}
                {polishPlan.gear[g.side] > 0 && (
                  <Col xs={6} md={3} style={{ minWidth: 0 }}>
                    <MaterialCard icon="장비" name="재료 장비 (줄 열기)" amount={polishPlan.gear[g.side]} color="#818cf8" reserveCostSpace />
                  </Col>
                )}
                <Col xs={6} md={3} style={{ minWidth: 0 }}>
                  <MaterialCard icon="/gold.webp" name="누르는 골드" amount={Math.round(polishPlan.gold[g.side])} color="#f59e0b" style={{ borderColor: '#f59e0b' }} reserveCostSpace />
                </Col>
              </Row>
            </React.Fragment>
          ))}
        </div>
      </>
    );
  };

  // ----- 확률 정보 — 공식 확률 공개 페이지의 표를 그대로 옮긴 것 (고른 칸 기준) -----
  // t — 어느 탭의 표인가. 지금 탭이 아닌 표는 고른 칸과 무관하게 기본 부위로 그린다(검색 봇용으로 HTML 에만 싣는 표)
  const probInfo = (t: TabKey = tab) => {
    const own = t === tab;
    if (t === 'polish') {
      const kind: PolishKind = own && slot && active(slot) ? kindOf(slot) : 'weapon';
      const pool = POLISH_EFFECTS[kind];
      const range = (d: PolishEffectDef) => (d.pct ? `${d.min.toFixed(2)}% ~ ${d.max.toFixed(2)}%` : `${fmt(d.min)} ~ ${fmt(d.max)}`);
      const top = (d: PolishEffectDef) => (d.pct ? `${d.flash.toFixed(2)}%` : fmt(d.flash));
      return (
        <>
          <div className={styles.probHead}><h2>연마 확률 정보</h2><span>{POLISH_KIND_LABEL[kind]}</span></div>
          <ul className={styles.probRules}>
            <li>연마는 100% 성공하고 1회마다 아이템 레벨이 5 오릅니다. 최대 5회(+25)입니다.</li>
            <li>효과 줄은 티어 4 고대 장비 · 장신구와 티어 4 에스더 무기에만 있고, 연마할 때마다 1줄씩 열립니다.</li>
            <li>효과가 정해질 때(줄 개방 · 효과 변환) {pct4(FLASH_CHANCE)} 확률로 번뜩임이 됩니다. 번뜩임 줄은 이후 계속 최고 수치만 나옵니다.</li>
            <li>번뜩임이 아니면 하급 ~ 상급 구간을 5분할한 경계값 중 하나가 같은 확률로 나옵니다. 같은 종류 · 같은 수치가 다시 나올 수 있습니다.</li>
          </ul>
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.probTable}`}>
              <thead><tr><th>연마 효과 위치</th><th>등장 효과</th><th>등장 확률</th><th>하급 ~ 상급 수치</th><th>번뜩임(최고) 수치</th></tr></thead>
              <tbody>
                {(['normal', 'special'] as const).flatMap(g => pool[g].map((d, i) => (
                  <tr key={`${g}-${d.name}`} className={i === 0 ? styles.probGroup : ''}>
                    <td>{i === 0 ? (g === 'normal' ? '1 · 2 · 4번째 줄' : '3 · 5번째 줄') : ''}</td>
                    <td>{d.name}</td><td>{pct4(d.chance)}</td><td>{range(d)}</td><td>{top(d)}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </>
      );
    }
    if (t === 'refine') {
      const cur = own && slot && active(slot) && st ? st.stage : -1;
      // 선택 재료 배율이 무기 쪽(불씨)과 방어구(바늘)가 달라 고른 칸 기준으로 보여 준다
      const ws = !!(own && slot && active(slot) && slot.weaponSide);
      const pk: RefineCostKind = own && slot && active(slot) ? costKindOf(slot) : 'armor';
      return (
        <>
          <div className={styles.probHead}><h2>재련 확률 정보</h2><span>슬롯 재련 0 ~ 25단계 ({pk === 'weapon' ? '무기' : pk === 'wangap' ? '완갑' : '방어구'})</span></div>
          <ul className={styles.probRules}>
            <li>성공률은 단계마다 고정입니다. 실패해도 성공률은 오르지 않고 장인의 기운만 쌓입니다.</li>
            <li>실패 1회마다 장인의 기운이 성공률 ÷ {JANGIN_ACCUMULATE_DIVIDER} 만큼 쌓이고, 100%가 되면 다음 시도는 반드시 성공합니다.</li>
            <li>선택 재료(위대한 불씨 · 위대한 바늘)를 쓰면 성공률이 기본의 {auxBonusRate(ws) + 1}배가 됩니다.</li>
          </ul>
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.probTable}`}>
              <thead><tr><th>단계</th><th>재련 성공률</th><th>선택 재료 사용 시</th><th>실패 1회당 장인의 기운</th><th>평균 시도</th><th>선택 재료 사용 시 평균</th></tr></thead>
              <tbody>
                {Array.from({ length: REFINE_MAX }, (_, i) => i).filter(g => refineBaseProb(g) > 0).map(g => (
                  <tr key={g} className={g === cur ? styles.probNow : ''}>
                    <td>{g} → {g + 1}</td>
                    <td>{pct2(refineProb(g, false, ws, pk))}</td><td>{pct2(refineProb(g, true, ws, pk))}</td>
                    <td>+{pct2(refineProb(g, false, ws, pk) / JANGIN_ACCUMULATE_DIVIDER)}</td>
                    <td>{expectedTries(g, false, ws, pk)?.toFixed(1)}회</td><td>{expectedTries(g, true, ws, pk)?.toFixed(1)}회</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }
    const curPhase = own && slot && active(slot) && st ? st.phase : -1;
    return (
      <>
        <div className={styles.probHead}><h2>마력 주입 확률 정보</h2><span>슬롯 부위 · 줄 위치와 상관없이 같은 확률</span></div>
        <ul className={styles.probRules}>
          <li>마력 주입을 하면 3줄의 옵션 종류와 등급이 모두 새로 정해집니다. 저장해야 슬롯에 반영되고, 저장하면 기존 3줄은 사라집니다.</li>
          <li>주입 후 변성을 최대 {TRANSMUTE_TRIES}회 할 수 있습니다. 변성은 옵션 종류 또는 등급 1개를 골라 같은 확률로 다시 뽑고, 저장한 뒤에는 할 수 없습니다.</li>
          <li>주입 · 변성마다 위상 경험치가 쌓이고, 일정 확률로 즉시 위상이 오릅니다. 위상이 오르면 경험치는 초기화되고 저장된 옵션 수치가 강화됩니다.</li>
        </ul>
        <div className={styles.probPair}>
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.probTable}`}>
              <thead><tr><th>옵션 종류</th><th>종류 등장 확률</th></tr></thead>
              <tbody>{INFUSE_EFFECTS.map(d => <tr key={d.name}><td>{d.name}</td><td>{pct4(d.chance)}</td></tr>)}</tbody>
            </table>
          </div>
          <div className={styles.tableWrap}>
            <table className={`${styles.table} ${styles.probTable}`}>
              <thead><tr><th>옵션 등급</th><th>등급 등장 확률</th></tr></thead>
              <tbody>
                {INFUSE_GRADES.map((g, i) => [g, i] as const).reverse().map(([g, i]) => (
                  <tr key={g}><td><i className={styles.probDot} style={{ background: INFUSE_GRADE_COLORS[i] }} />{g}</td><td>{pct4(INFUSE_GRADE_CHANCE[i])}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.probTable}`}>
            <thead><tr><th>위상 구간</th><th>필요한 경험치</th><th>주입 시 즉시 상승 확률</th><th>주입 시 획득 경험치</th><th>변성 시 즉시 상승 확률</th><th>변성 시 획득 경험치</th><th>평균 주입 횟수</th></tr></thead>
            <tbody>
              {PHASE_STEPS.map((p, i) => (
                <tr key={i} className={i + 1 === curPhase ? styles.probNow : ''}>
                  <td>{i + 1}위상 → {i + 2}위상</td><td>{fmt(p.need)}</td>
                  <td>{pct2(p.infuseJump)}</td><td>{p.infuseExp}</td><td>{pct2(p.transmuteJump)}</td><td>{p.transmuteExp}</td>
                  <td>{expectedInfusions(i + 1, 0).toFixed(1)}회</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  // ----- 재련 탭 — 예전 재련 평균 시뮬의 구성 그대로: 장비 카드(현재 → 목표) · 묶음별 일괄 목표 · 예상 소모 재료 -----
  const refineBoard = () => {
    const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
    // 장비 한 칸 = 그림 | 이름 · 현재 → 목표 숫자 | − / +
    const card = (s: SlotDef) => {
      const v = board[s.key];
      const common = {
        role: 'button' as const,
        tabIndex: 0,
        'aria-pressed': curKey === s.key,
        onClick: () => choose(s),
        onKeyDown: (e: KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(s); } },
      };
      if (!v) {
        return (
          <div key={s.key} {...common} className={`${styles.rRow} ${styles.rRowEmpty}`} aria-label={`${s.label} 칸 비어 있음`}>
            <span className={styles.rWho}>
              <span className={styles.rowIcon}><em>{s.label}</em></span>
              <span className={styles.rName}><b>{s.label}</b></span>
            </span>
            <span className={styles.rHint}>눌러서 장비 놓기</span>
            <span className={styles.rowAdd} aria-hidden="true">+</span>
          </div>
        );
      }
      const max = v.stage >= REFINE_MAX;
      // 비용이 확정된 단계까지만 목표로 잡을 수 있다. 지금 단계부터 모르면 '준비 중'
      const reach = refineReach(s, v.stage);
      const closed = !max && reach === v.stage;
      const setTarget = (n: number | null) => patch(s.key, { target: n != null && n > v.stage ? Math.min(n, reach) : null });
      return (
        <div key={s.key} {...common} className={`${styles.rRow} ${!max && v.target == null ? styles.rRowIdle : ''} ${closed ? styles.rRowClosed : ''}`}>
          <span className={styles.rWho}>
            <span className={styles.rowIcon} style={{ ['--grade' as string]: gradeColor(v) }}>{v.icon ? <img src={v.icon} alt="" /> : <em>{s.label}</em>}</span>
            <span className={styles.rName}>
              <b>{s.label}</b>
              {/* 현재 단계 숫자가 곧 고르기 칸이다 — 눌러서 바꾼다 */}
              <span className={styles.rGoalText} onClick={e => e.stopPropagation()}>
                <span className={styles.rNowBox}>
                  <select
                    value={v.stage}
                    aria-label={`${s.label} 현재 재련 단계`}
                    title="현재 단계 바꾸기"
                    onChange={e => { const n = Number(e.target.value); patch(s.key, { stage: n, jangin: 0, target: v.target != null && v.target > n && v.target <= refineReach(s, n) ? v.target : null }); }}
                  >
                    {range(0, REFINE_MAX).map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </span>
                {max || closed ? null : v.target == null ? <em>목표 없음</em> : <><i aria-hidden="true">→</i><b>{v.target}</b><small>+{v.target - v.stage}</small></>}
              </span>
            </span>
          </span>
          {/* 최고 단계는 더 올릴 게 없다 — 버튼 대신 표시만 */}
          {max ? <span className={styles.rMaxTag}>최고 단계</span> : closed ? <span className={styles.rMaxTag} title="이 단계의 재련 비용이 아직 확인되지 않았습니다">준비 중</span> : (
          <div className={styles.rGoal} onClick={e => e.stopPropagation()}>
            <button type="button" className={styles.rPm} aria-label={`${s.label} 목표 한 단계 내리기`} disabled={v.target == null} onClick={() => setTarget(v.target! - 1)}>−</button>
            <button type="button" className={styles.rPm} aria-label={`${s.label} 목표 한 단계 올리기`} disabled={(v.target ?? v.stage) >= reach} title={reach < REFINE_MAX && (v.target ?? v.stage) >= reach ? `${reach}단계 이후는 비용이 아직 확인되지 않았습니다` : undefined} onClick={() => setTarget((v.target ?? v.stage) + 1)}>+</button>
          </div>
          )}
        </div>
      );
    };

    // 묶음별 일괄 목표 — 고른 버튼을 다시 누르면 해제
    const bulkRow = (kind: RefineCostKind, label: string, list: number[]) => {
      const slots = LEFT.filter(s => costKindOf(s) === kind && board[s.key]);
      // 그 단계까지 비용이 확정된 칸만 대상이다
      const below = (n: number) => slots.filter(s => board[s.key]!.stage < n && refineReach(s, board[s.key]!.stage) >= n);
      // 지금 단계보다 높은 목표만 보여 준다 — 올릴 장비가 없는 단계는 버튼을 두지 않는다
      list = list.filter(n => below(n).length > 0);
      if (list.length === 0) return null;
      // 직접 누른 버튼만 켜진 모양으로 둔다 — 불러올 때 자동으로 잡힌 '다음 단계' 목표와 우연히 맞아도 켜지지 않게
      const isOn = (n: number) => bulkPick[kind] === n && below(n).length > 0 && below(n).every(s => board[s.key]!.target === n);
      const setTo = (n: number | null) => setBoard(b => {
        const next = { ...b };
        for (const s of slots) { const v = b[s.key]!; next[s.key] = { ...v, target: n != null && n > v.stage && refineReach(s, v.stage) >= n ? n : null }; }
        return next;
      });
      return (
        <div key={kind} className={styles.rBulkRow} data-kind={kind}>
          <span className={styles.rBulkLabel}>{label}</span>
          <div className={styles.rBulkBtns}>
            {list.map(n => (
              <button key={n} type="button" aria-pressed={isOn(n)}
                className={`${styles.rBulkBtn} ${isOn(n) ? styles.rBulkOn : ''}`}
                onClick={() => { const off = isOn(n); setTo(off ? null : n); setBulkPick(v => ({ ...v, [kind]: off ? null : n })); }}>{n}</button>
            ))}
          </div>
        </div>
      );
    };

    const mat = (icon: string) => plan.mats.find(m => m.icon === icon);
    // 선택 재료 최적화 — 카드 아래 미사용 / 사용 / 최적화 중 최적화를 고르면 단계별 결론을 목록으로 보여 준다
    const canOptBy = { armor: (prices[MAT_PRICE_ID.great_needle] ?? 0) > 0, weapon: (prices[MAT_PRICE_ID.great_ember] ?? 0) > 0 };
    const optGroups = ([['armor', '방어구', 'great_needle'], ['weapon', '무기', 'great_ember'], ['wangap', '완갑', 'great_ember']] as const)
      .map(([kind, label, icon]) => ({
        kind, label, icon,
        list: Object.entries(plan.optStages[kind]).map(([g, o]) => ({ stage: Number(g), ...o })).sort((x, y) => x.stage - y.stage),
      }))
      .filter(x => x.list.length > 0);
    const base = ['life_guardian', 'life_destruction', 'fusion'].map(mat).filter((m): m is NonNullable<typeof m> => !!m);
    const hasArmor = plan.rows.some(r => !r.slot.weaponSide), hasWeapon = plan.rows.some(r => r.slot.weaponSide);
    // 선택 재료 카드 — 안 쓰면 0개로 두고 카드 아래에서 켜고 끈다
    const auxCard = (side: 'armor' | 'weapon', icon: string, name: string) => {
      const m = mat(icon);
      const canOpt = canOptBy[side];
      const opt = optBy[side] && canOpt;
      const setOpt = (v: boolean) => setOptBy(o => ({ ...o, [side]: v }));
      return (
        <Col xs={6} md={3} style={{ minWidth: 0 }}>
          <MaterialCard icon={ICON(icon)} name={name} amount={Math.round(m?.count ?? 0)} color="#34d399" cost={m && m.gold > 0 ? m.gold : undefined} reserveCostSpace
            footer={
              <div className={`${styles.rSeg} ${styles.rSeg3}`} role="group" aria-label={`${name} 사용`}>
                <button type="button" aria-pressed={!opt && !boostBy[side]} className={!opt && !boostBy[side] ? styles.rSegOn : ''} onClick={() => { setOpt(false); if (boostBy[side]) toggleBoost(side); }}>미사용</button>
                <button type="button" aria-pressed={!opt && boostBy[side]} className={!opt && boostBy[side] ? styles.rSegOn : ''} onClick={() => { setOpt(false); if (!boostBy[side]) toggleBoost(side); }}>사용</button>
                <button type="button" aria-pressed={opt} disabled={!canOpt} title={canOpt ? '지금 시세로 단계마다 가장 싼 사용법을 계산해 적용합니다' : `${name} 시세를 불러오지 못했습니다`} className={opt ? styles.rSegOn : ''} onClick={() => setOpt(true)}>최적화</button>
              </div>
            } />
        </Col>
      );
    };

    return (
      <>
        <div className={styles.plan}>
          <div className={styles.resultHead}><h2>장비 슬롯 재련</h2></div>
          <div className={styles.rList}>
            {LEFT.map(card)}
          </div>
          {LEFT.some(s => board[s.key]) && (
            <div className={styles.rBulk}>
              {bulkRow('armor', '방어구', range(1, REFINE_MAX))}
              {bulkRow('weapon', '무기', range(1, REFINE_MAX))}
              {bulkRow('wangap', '완갑', range(1, REFINE_MAX))}
            </div>
          )}
        </div>

        {midAd}

        <div className={styles.plan}>
          <div className={styles.resultHead}><h2>예상 소모 재료</h2></div>
          {plan.rows.length === 0 ? (
            <p className={styles.planEmpty}>{filled ? '슬롯마다 목표 단계를 고르면 필요한 재료와 골드가 나옵니다' : '캐릭터를 불러오거나 빈 칸을 눌러 장비를 놓으세요'}</p>
          ) : (
            <>
              <p className={styles.planNote}>
                평균 {plan.tries.toFixed(1)}회 시도
              </p>
              <Row className="g-3 justify-content-center">
                {base.map(x => (
                  <Col key={x.name} xs={6} md={3} style={{ minWidth: 0 }}>
                    <MaterialCard icon={ICON(x.icon!)} name={x.name} amount={Math.round(x.count)} color="#818cf8" cost={x.gold > 0 ? x.gold : undefined} reserveCostSpace />
                  </Col>
                ))}
                <Col xs={6} md={3} style={{ minWidth: 0 }}>
                  <MaterialCard icon="/shilling.webp" name="실링" amount={Math.round(plan.silver)} color="#9ca3af" reserveCostSpace />
                </Col>
              </Row>
              <div className={styles.rGroup}>선택 재료</div>
              <Row className="g-3 justify-content-center">
                {hasArmor && auxCard('armor', 'great_needle', '위대한 바늘')}
                {hasWeapon && auxCard('weapon', 'great_ember', '위대한 불씨')}
              </Row>
              {optGroups.map(grp => (
                <div key={grp.kind} className={styles.rOptGroup}>
                  <div className={styles.rOptKind}>{grp.label}</div>
                  <div className={styles.rOptList}>
                    {grp.list.map(o => (
                      <div key={o.stage} className={`${styles.rOptRow} ${o.kind === 'none' ? styles.rOptNone : ''}`}>
                        <b>{o.stage} → {o.stage + 1}</b>
                        <img src={ICON(grp.icon)} alt="" />
                        <span>{o.kind === 'none' ? '미사용' : o.kind === 'all' ? '매번 사용' : `1~${o.count}회차 사용`}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <div className={styles.rGroup}>골드</div>
              <Row className="g-3 justify-content-center">
                <Col xs={6} md={3} style={{ minWidth: 0 }}>
                  <MaterialCard icon="/gold.webp" name="누르는 골드" amount={Math.round(plan.gold)} color="#f59e0b" reserveCostSpace />
                </Col>
                <Col xs={6} md={3} style={{ minWidth: 0 }}>
                  <MaterialCard icon="/gold.webp" name="총 소모 골드" amount={Math.round(plan.gold + plan.matGold)} color="#f59e0b" style={{ borderColor: '#f59e0b' }} reserveCostSpace />
                </Col>
              </Row>
              <details className={styles.fold}>
                <summary>슬롯별 내역</summary>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead><tr><th>슬롯</th><th>구간</th><th>평균 횟수</th><th>실링</th><th>골드</th></tr></thead>
                    <tbody>
                      {plan.rows.map(r => (
                        <tr key={r.slot.key}><td>{r.slot.label}</td><td>{r.from} → {r.to}</td><td>{r.tries.toFixed(1)}</td><td>{fmt(r.silver)}</td><td>{fmt(r.gold)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      </>
    );
  };

  // 장비(판)와 결과 사이 얇은 띠 광고 — 데스크톱 728×90 · 모바일 320×100. 탭마다 한 번만 그려진다(같은 단위가 한 화면에 둘이면 안 채워진다).
  const midAd = (
    <div className={styles.midAd}>
      <DesktopBannerAd wide />
      <div className="d-block d-lg-none">
        <AdBanner index={0} />
      </div>
    </div>
  );
  // 결과 바로 아래 광고 — 데스크톱 · 모바일 모두 큰 사각(모바일은 2026-12-29 얇은 띠에서 바꿨다 — 페이지 맨 아래라 흐름을 끊지 않는다).
  // 데스크톱 300×250 은 재련 탭에만 둔다(연마 · 마력 주입 탭은 결과 아래를 비운다)
  const bottomAd = (
    <div className={styles.midAd}>
      {tab === 'refine' && <DesktopBannerAd />}
      <div className="d-block d-lg-none">
        <AdBanner />
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>재련 · 연마 · 마력 주입</h1>

      <section className={styles.board}>
        {/* 머리 — 탭과 검색이 한 줄 */}
        <header className={styles.top}>
          <div className={styles.tabs} role="tablist" aria-label="성장 종류">
            {TABS.map(t => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`${styles.tab} ${tab === t.key ? styles.tabOn : ''}`}
                onClick={() => changeTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form className={styles.search} onSubmit={onSubmit}>
            <svg className={styles.searchIcon} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-3.6-3.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              ref={inputRef}
              className={styles.searchInput}
              value={name}
              placeholder="캐릭터명"
              aria-label="캐릭터명"
              autoComplete="off"
              onChange={e => onInput(e.target.value)}
              onKeyDown={onKey}
              onFocus={() => { if (history.length > 0 && !name.trim()) { setSuggestions(history); setShowSug(true); } }}
            />
            <button type="submit" className={styles.searchBtn} disabled={loading}>{loading ? '불러오는 중' : '불러오기'}</button>
            {showSug && suggestions.length > 0 && (
              <div ref={sugRef} className={styles.suggest}>
                {suggestions.map((n, i) => (
                  <button key={n} type="button" className={`${styles.suggestItem} ${i === sugIdx ? styles.suggestOn : ''}`} onClick={() => pick(n)}>
                    {n}
                  </button>
                ))}
              </div>
            )}
          </form>
        </header>
        {error && <p className={styles.error} role="alert">{error}</p>}

        {/* 캐릭터 판 — 검색했을 때만 */}
        {char && (
          <div className={styles.charCard}>
            <div className={styles.char}>
              {char.image && <span className={styles.charImg}><img src={char.image} alt="" /></span>}
              <div className={styles.charName}>
                <b>{char.name}</b>
                <span>{char.className}{char.server ? ` · ${char.server}` : ''}</span>
              </div>
              <dl className={styles.charStats}>
                <div><dt>아이템 레벨</dt><dd className={styles.charNow}>{fmt2(char.nowLevel)}</dd></div>
                {char.combat && <div><dt>전투력</dt><dd>{char.combat}</dd></div>}
                {char.charLevel != null && <div><dt>전투 레벨</dt><dd>{char.charLevel}</dd></div>}
              </dl>
            </div>
          </div>
        )}

        {/* 재련 탭은 구성이 다르다 — 장비 카드 · 일괄 목표 · 예상 소모 재료 */}
        {tab === 'refine' && refineBoard()}

        {/* 연마 탭도 재련처럼 전체 장비를 한 판에 — 장비 카드(지금 효과 5줄) · 고른 칸의 옵션 목표 · 조율석 합계 */}
        {tab === 'polish' && polishBoard()}

        {/* 본판(마력 주입) — 왼쪽 8칸 | 작업 화면 | 오른쪽 8칸 */}
        {tab === 'infuse' && (
        <div className={styles.body} data-tab={tab}>
          <div className={`${styles.col} ${tab === 'infuse' ? styles.colOff : ''}`}>
            <div className={styles.colHead}><span>장비</span><em>슬롯 재련</em></div>
            <div className={styles.rows}>{LEFT.map(row)}</div>
          </div>

          {/* 가운데 — 고른 칸의 작업 화면 (직접 돌려 보기) */}
          <div className={`${styles.result} ${styles.game}`} data-tab={tab}>
            {stage()}
          </div>

          <div className={styles.col}>
            <div className={styles.colHead}><span>장신구 · 보구</span><em>마력 주입</em></div>
            <div className={styles.rows}>{RIGHT.map(row)}</div>
          </div>

          {/* 장비 목록 바로 아래 얇은 띠 광고 — 넓은 화면은 세 칸 아래 한 줄, 좁은 화면(장비 목록 → 작업 화면 순으로 쌓일 때)은
              목록과 작업 화면 사이에 온다(CSS 의 order) */}
          <div className={styles.bodyAd}>{midAd}</div>
        </div>
        )}

        {/* 마력 주입 — 옵션 목표를 한 판에 모은다: 제목 줄(제목 | 보유 개수 · 최적 사용법 · 제어기 1개 값), 왼쪽 고르는 칸 | 오른쪽 확률 · 평균 횟수, 그 아래 드는 재료 */}
        {tab === 'infuse' && (
          <div className={styles.plan}>
            {/* 맨 윗줄 — 아래 두 칸(고르는 칸 | 확률 상자)과 같은 폭으로 나눈다: 왼쪽 칸 = 제목 |
                오른쪽 칸 = 확률 상자의 왼쪽 끝에 보유 개수 · 최적 사용법 버튼, 오른쪽 끝에 제어기 1개 값 */}
            <div className={styles.ctrlBar}>
              <div className={styles.probHead}><h2>옵션 목표</h2></div>
              <div className={styles.ctrlCell}>
                <div className={styles.ctrlGroup}>{ctrlPanel()}</div>
                {ctrlWorth()}
              </div>
            </div>
            <div className={styles.goalSplit}>
              <div className={styles.goalSide}>{goalPanel()}</div>
              {/* 오른쪽 — 확률 줄 */}
              <div className={styles.goalSide}>
                {goalCost?.chance != null ? (
                  <dl className={styles.goalStats}>
                    <div><dt>주입 1회에 목표가 나올 확률</dt><dd>{pct4(goalCost.chance)}</dd></div>
                    <div><dt>평균 주입 횟수</dt><dd>{goalCost.tries.toFixed(1)}<em>회</em></dd></div>
                  </dl>
                ) : <p className={styles.goalHint}>원하는 옵션을 정하면, 그 옵션이 나올 때까지 드는 평균 골드와 재료 개수가 나옵니다</p>}
              </div>
            </div>
            {goalResult()}
          </div>
        )}
        {/* 결과 바로 아래 광고 — 어느 탭이든 마지막 결과 칸(예상 소모 재료 · 목표 기댓값) 다음, 확률표 접힘 줄 앞 */}
        {bottomAd}

        {/* 확률표 — 화면에는 두지 않는다(연마 · 마력 주입은 고르는 칸에 확률이 다 적혀 있다). HTML 에는 같이 싣는다 —
            탭 하나만 그리면 검색 봇이 받는 본문에 나머지 탭(재련 · 연마 · 마력 주입)의 내용이 통째로 빠진다 */}
        {TABS.filter(({ key }) => key !== tab || key !== 'refine').map(({ key }) => (
          <div key={key} hidden>{probInfo(key)}</div>
        ))}
      </section>
    </div>
  );
}
