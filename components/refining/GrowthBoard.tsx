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
  polishTarget: number | null;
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
  grade: TOP_GRADE, base: itemLevelOf(TOP_GRADE, 0), polish: 0, polishTarget: null,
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
      // 불러오자마자 비용이 보이게 목표를 바로 다음 단계로 잡아 둔다
      polishTarget: g.level != null && polish < MAX_POLISH ? polish + 1 : null,
      target: s.side === 'left' && refineReach(s, g.refine) > g.refine ? g.refine + 1 : null,
      phaseTarget: phase < MAX_PHASE ? phase + 1 : null,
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

// 연마 효과 한 줄을 정한다 — 줄 위치의 풀에서 종류를 뽑고, 번뜩임이면 최고 수치, 아니면 하급 ~ 상급을 5분할한 경계값 중 하나.
// 번뜩임은 한 번 뜨면 그 줄에 남는다 — 이후로는 어떤 효과가 나와도 값은 항상 최고
function rollPolish(kind: PolishKind, line: number, had: boolean): PolishOpt {
  const pool = polishPoolOf(kind, line);
  const def = pool[pickIndex(pool.map(d => d.chance))];
  const flash = had || Math.random() < FLASH_CHANCE;
  const k = Math.floor(Math.random() * (POLISH_VALUE_STEPS + 1));
  const value = flash ? def.flash : cut(def.min + ((def.max - def.min) * k) / POLISH_VALUE_STEPS, def.pct);
  return { name: def.name, value, flash };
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
// 연마: 줄마다 원하는 효과와 수치. name '' = 목표 없음 / tier 0 아무 수치 · 1 상급 이상 · 2 번뜩임
interface PolishGoal { name: string; tier: 0 | 1 | 2; }
const NO_POLISH_GOAL: PolishGoal = { name: '', tier: 0 };
const rarest = <T extends { chance: number }>(list: T[]) => list.reduce((a, b) => (b.chance < a.chance ? b : a));
const TIER_LABEL = ['아무 수치', '상급 이상', '번뜩임'];
// 효과 변환 1회에 그 줄에 목표가 나올 확률 = 종류 등장 확률 × 수치 확률.
// 이미 번뜩임인 줄은 어떤 효과가 나와도 최고 수치라 수치 확률이 1 이다
function polishGoalChance(kind: PolishKind, line: number, goal: PolishGoal, flash: boolean): number {
  const def = polishPoolOf(kind, line).find(d => d.name === goal.name);
  if (!def) return 0;
  const value = flash || goal.tier === 0 ? 1
    : goal.tier === 2 ? FLASH_CHANCE
    : FLASH_CHANCE + (1 - FLASH_CHANCE) / (POLISH_VALUE_STEPS + 1);
  return def.chance * value;
}

// 옵션 목표 기댓값 — 판 아래 카드가 읽는 모양
interface GoalCost {
  chance: number | null;       // 주입 1회 성공 확률 (마력 주입만)
  tries: number;               // 평균 주입 횟수 / 평균 효과 변환 횟수
  polishes: number;            // 잠긴 줄을 여는 데 필요한 연마 횟수 (연마만)
  gold: number;                // 누르는 골드
  matGold: number;             // 재료의 거래소 시세 환산
  mats: { icon: string | null; name: string; count: number; gold: number }[];
  // 마력 주입: 이 목표에서 마력 제어기 1개가 아껴 주는 값. mult = 주입 몇 회분인지, gold = 그 골드(마력핵 시세 포함)
  //   (변성 없이 드는 평균 주입 횟수 − 변성을 쓸 때의 평균 주입 횟수) ÷ 그동안 쓴 제어기 수
  controller?: { mult: number; gold: number; plainTries: number };
  // 마력 주입: 변성을 n회까지 쓸 때 주입 1회에 목표가 다 맞을 확률 (steps[0] = 변성 없이 … steps[3] = chance)
  steps?: number[];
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
const gradeChance = (grade: number) => INFUSE_GRADE_CHANCE.slice(grade).reduce((a, x) => a + x, 0);
const LINE_ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const oddsCache = new Map<string, { chance: number; controllers: number }>();
// 주입 1회(3줄 새로 뽑기 + 변성 최대 3회)로 목표를 전부 채울 확률과, 그때 쓰는 제어기 평균 개수.
// 변성은 한 줄의 종류 또는 등급 하나만 다시 뽑으므로, 매번 성공 확률이 가장 높아지는 줄 · 항목을 고른다고 본다(목표를 채우면 멈춘다).
// tries = 주입 1회에 쓸 수 있는 변성 횟수. 0 을 주면 변성 없이 주입만 할 때의 확률이 나온다(제어기 값을 매길 때 쓴다)
function infuseGoalOdds(goal: InfuseGoal, tries: number = TRANSMUTE_TRIES): { chance: number; controllers: number } {
  const want = infuseWants(goal);
  if (want.length === 0) return { chance: 0, controllers: 0 };
  const cacheKey = `${want.map(w => `${w.type}.${w.grade}`).sort().join('|')}#${tries}`;
  const cached = oddsCache.get(cacheKey);
  if (cached) return cached;
  // 계산을 가볍게 — 목표에 없는 종류는 '그 밖' 하나로, 등급은 목표 등급 경계로만 나눈다
  const types = [...new Set(want.map(w => w.type).filter(t => t >= 0))];
  const cuts = [...new Set(want.map(w => w.grade))].filter(g => g > 0).sort((x, y) => x - y);
  const pType = [...types.map(t => INFUSE_EFFECTS[t].chance), 1 - types.reduce((a, t) => a + INFUSE_EFFECTS[t].chance, 0)];
  const pGrade = Array.from({ length: cuts.length + 1 }, (_, k) => gradeChance(k === 0 ? 0 : cuts[k - 1]) - (k < cuts.length ? gradeChance(cuts[k]) : 0));
  const NT = pType.length, NG = pGrade.length, N = NT * NG;
  // 줄 하나 = 종류 묶음 × NG + 등급 구간
  const fits = (code: number, w: InfuseWant) =>
    (w.type === ANY_INFUSE_TYPE || Math.floor(code / NG) === types.indexOf(w.type)) && code % NG >= (w.grade > 0 ? cuts.indexOf(w.grade) + 1 : 0);
  // 목표들을 서로 다른 줄에 하나씩 맞출 수 있으면 성공
  const done = (l: number[]) => LINE_ORDERS.some(o => want.every((w, k) => fits(l[o[k]], w)));
  const memo = new Map<number, [number, number]>();
  const solve = (l: number[], left: number): [number, number] => {
    const s = [...l].sort((x, y) => x - y);
    if (done(s)) return [1, 0];
    if (left === 0) return [0, 0];
    const key = ((s[0] * N + s[1]) * N + s[2]) * 4 + left;
    const hit = memo.get(key);
    if (hit) return hit;
    let best: [number, number] = [0, 0];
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
        if (v > best[0] + 1e-12) best = [v, used];
      }
    }
    memo.set(key, best);
    return best;
  };
  const pLine = Array.from({ length: N }, (_, c) => pType[Math.floor(c / NG)] * pGrade[c % NG]);
  let chance = 0, controllers = 0;
  for (let x = 0; x < N; x++) for (let y = x; y < N; y++) for (let z = y; z < N; z++) {
    // 순서만 다른 조합은 한 번만 계산하고 경우의 수를 곱한다
    const ways = x === y && y === z ? 1 : x === y || y === z ? 3 : 6;
    const pr = ways * pLine[x] * pLine[y] * pLine[z];
    const [v, used] = solve([x, y, z], tries);
    chance += pr * v;
    controllers += pr * used;
  }
  const out = { chance, controllers };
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
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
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

  const avgLevel = useMemo(() => {
    const lv = ALL.map(s => (board[s.key] ? levelOf(board[s.key]!) : null));
    return lv.every((l): l is number => l != null) ? lv.reduce((a, l) => a + l, 0) / lv.length : null;
  }, [board]);

  // ----- 연마 -----
  const doPolish = () => {
    if (!st || !slot || !curKey || st.polish >= MAX_POLISH || st.base == null) return;
    // 효과 줄이 있는 장비(고대 · 에스더 무기)는 연마로 열린 줄의 효과가 그 자리에서 정해진다
    const opened = hasLines(st) ? rollPolish(kindOf(slot), st.polish, false) : null;
    patch(curKey, {
      polish: st.polish + 1,
      polishTarget: st.polishTarget != null && st.polishTarget <= st.polish + 1 ? null : st.polishTarget,
      ...(opened ? { options: st.options.map((o, k) => (k === st.polish ? opened : o)) } : {}),
    });
    spend('polish', polishGold(slot, st), { stone: { gear: POLISH_MAT_COUNT } });
    setMsg({ ok: true, text: opened?.flash ? `연마 ${st.polish + 1}단계 · 번뜩임 발동` : `연마 ${st.polish + 1}단계` });
  };
  const doConvert = (i: number) => {
    if (!st || !slot || !curKey) return;
    const had = !!st.options[i].flash;
    const next = rollPolish(kindOf(slot), i, had);
    patch(curKey, { options: st.options.map((o, k) => (k === i ? next : o)) });
    spend('polish', convertGoldOf(kindOf(slot)), { stone: { tune: CONVERT_MAT_COUNT } });
    setMsg(!had && next.flash ? { ok: true, text: '번뜩임 발동' } : null);
  };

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
    let levelAfter: number | null = null;
    let unknown = false;
    // 최적화를 켰을 때 단계별 결론 — 매번 쓴다 / 처음 몇 회만 쓴다 / 안 쓴다
    // 묶음(무기 · 완갑 · 방어구)마다 비용 · 확률이 달라 따로 적는다
    const optStages: Record<RefineCostKind, Record<number, { kind: 'all' | 'part' | 'none'; count: number }>> = { weapon: {}, wangap: {}, armor: {} };

    if (tab === 'polish') {
      for (const s of ALL) {
        const v = board[s.key];
        if (!v || v.base == null || v.polishTarget == null || v.polishTarget <= v.polish) continue;
        const n = v.polishTarget - v.polish;
        rows.push({ slot: s, from: v.polish, to: v.polishTarget, tries: n, gold: n * polishGold(s, v), silver: 0 });
      }
      add(null, '재료 장비 (같은 장비)', rows.reduce((a, r) => a + r.tries * POLISH_MAT_COUNT, 0));
      const lv = ALL.map(s => {
        const v = board[s.key];
        if (!v || v.base == null) return null;
        return v.base + Math.max(v.polish, v.polishTarget ?? 0) * 5;
      });
      if (lv.every((l): l is number => l != null)) levelAfter = lv.reduce((a, l) => a + l, 0) / lv.length;
    } else if (tab === 'refine') {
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
    } else {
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
      rows, mats, levelAfter, unknown, optStages,
      matGold: mats.reduce((a, x) => a + x.gold, 0),
      tries: rows.reduce((a, r) => a + r.tries, 0),
      gold: rows.reduce((a, r) => a + r.gold, 0),
      silver: rows.reduce((a, r) => a + r.silver, 0),
    };
  }, [board, boostBy, optBy, tab, prices]);

  // ----- 옵션 목표 비용 — 고른 칸의 목표 -----
  const [polishGoals, setPolishGoals] = useState<Record<string, PolishGoal[]>>({});
  const [infuseGoals, setInfuseGoals] = useState<Record<string, InfuseGoal>>({});
  // chance = 1회 확률(마력 주입만 — 연마는 줄마다 달라 줄 옆에 따로 적는다), tries = 평균 횟수, mats = 드는 재료 개수
  const goalCost = useMemo((): GoalCost | null => {
    const s = curKey ? SLOT[curKey] : null;
    const v = curKey ? board[curKey] : null;
    if (!s || !v || !curKey) return null;
    if (tab === 'polish' && hasLines(v)) {
      const kind = kindOf(s);
      const lines: NonNullable<GoalCost['lines']> = [];
      let reach = v.polish;
      (polishGoals[curKey] ?? []).forEach((g, i) => {
        const def = g.name ? polishPoolOf(kind, i).find(d => d.name === g.name) : undefined;
        if (!def) return;
        const open = i < v.polish;
        const o = v.options[i];
        const chance = polishGoalChance(kind, i, g, open && !!o.flash);
        // 지금 붙어 있는 효과가 이미 목표를 채웠는지
        const done = open && o.name === g.name && (g.tier === 0 || (g.tier === 1 ? o.value >= def.max : !!o.flash));
        // 열린 줄: 이미 맞으면 0회, 아니면 평균 1/p 회.
        // 잠긴 줄: 연마로 열릴 때 효과가 한 번 정해지므로(공짜 1회), 그게 빗나갔을 때만 변환한다 → 평균 (1-p)/p 회
        const tries = done ? 0 : open ? 1 / chance : (1 - chance) / chance;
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
    if (tab === 'infuse' && s.side === 'right') {
      const { chance, controllers } = infuseGoalOdds(infuseGoals[curKey] ?? []);
      if (chance <= 0) return null;
      const tries = 1 / chance;
      const m = infuseMatOf(s);
      const core = tries * INFUSE_MAT_COUNT;
      // 제어기 1개의 값 — 변성 없이 주입만 할 때와 비교해 아낀 주입 횟수를 쓴 제어기 수로 나눈다
      const steps = Array.from({ length: TRANSMUTE_TRIES + 1 }, (_, n) => infuseGoalOdds(infuseGoals[curKey] ?? [], n).chance);
      const plain = steps[0];
      const used = tries * controllers;
      const mult = plain > 0 && used > 0 ? (1 / plain - tries) / used : 0;
      const infuseOnce = infuseGoldOf(curKey) + INFUSE_MAT_COUNT * (prices[MAT_PRICE_ID[m.icon]] ?? 0);
      return {
        controller: mult > 0 ? { mult, gold: mult * infuseOnce, plainTries: 1 / plain } : undefined,
        steps,
        chance, tries, polishes: 0, gold: tries * infuseGoldOf(curKey), matGold: core * (prices[MAT_PRICE_ID[m.icon]] ?? 0),
        mats: [
          { icon: m.icon, name: m.name, count: core, gold: core * (prices[MAT_PRICE_ID[m.icon]] ?? 0) },
          { icon: m.controllerIcon, name: m.controllerName, count: tries * controllers * TRANSMUTE_MAT_COUNT, gold: 0 },
        ],
      };
    }
    return null;
  }, [tab, curKey, board, polishGoals, infuseGoals, prices]);

  // 한 번에 목표 걸기 — 탭의 대상 칸 전부
  const setAllTargets = (target: number | null) =>
    setBoard(b => {
      const next = { ...b };
      for (const s of ALL) {
        const v = b[s.key];
        if (!v || !active(s)) continue;
        if (tab === 'polish') next[s.key] = { ...v, polishTarget: target != null && target > v.polish ? target : null };
        else if (tab === 'refine') next[s.key] = { ...v, target: target != null && target > v.stage ? target : null };
        else next[s.key] = { ...v, phaseTarget: target != null && target > v.phase ? target : null };
      }
      return next;
    });
  const quick = tab === 'polish' ? [3, MAX_POLISH] : tab === 'refine' ? [15, 20, REFINE_MAX] : [3, 5, MAX_PHASE];
  const unit = tab === 'polish' ? '단계' : tab === 'refine' ? '단계' : '위상';

  // ----- 마력 주입 돌려 보기 -----
  // 주입 1회 = 3줄(종류 · 등급 6칸)을 전부 새로 뽑는다. 그 뒤 변성 3회까지 — 한 줄의 종류나 등급 하나만 다시 뽑는다.
  // 저장하면 슬롯의 3줄이 통째로 바뀌고 남은 변성은 사라진다. 위상 경험치는 여기서 다루지 않는다
  const doInfuse = () => {
    if (!st || !curKey) return;
    patch(curKey, { cand: Array.from({ length: INFUSE_LINES }, rollLine), tries: TRANSMUTE_TRIES });
    spend('infuse', infuseGoldOf(curKey), { stone: { core: INFUSE_MAT_COUNT } });
    setMsg(null);
  };
  const doTransmute = (line: number, what: 'kind' | 'grade') => {
    if (!st || !curKey || !st.cand || st.tries <= 0) return;
    const before = st.cand[line];
    const after: InfuseOpt = what === 'kind' ? { ...before, idx: pickIndex(INFUSE_EFFECT_CHANCE) } : { ...before, grade: pickIndex(INFUSE_GRADE_CHANCE) };
    patch(curKey, { cand: st.cand.map((c, i) => (i === line ? after : c)), tries: st.tries - 1 });
    // 변성은 마력 제어기만 든다 (인게임 화면에 골드 표시 없음)
    spend('infuse', 0, { stone: { controller: TRANSMUTE_MAT_COUNT }, tries: 0 });
    // 무엇이 무엇으로 바뀌었는지 알려 준다 — 같은 결과가 다시 나오면 화면이 그대로라 안 눌린 것처럼 보인다
    const from = what === 'kind' ? INFUSE_EFFECTS[before.idx].name : INFUSE_GRADES[before.grade];
    const to = what === 'kind' ? INFUSE_EFFECTS[after.idx].name : INFUSE_GRADES[after.grade];
    setMsg({ ok: from !== to, text: from === to ? `${line + 1}번째 줄 ${what === 'kind' ? '종류' : '등급'} · 같은 결과 (${to})` : `${line + 1}번째 줄 ${from} → ${to}` });
  };
  const doSave = () => {
    if (!st || !curKey || !st.cand) return;
    patch(curKey, { saved: st.cand, cand: null, tries: 0 });
    setMsg({ ok: true, text: '저장 완료' });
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
          {tab === 'polish' && (v.base == null ? <b>-</b> : pair('연마 단계', v.polish, v.polishTarget, range(0, MAX_POLISH), MAX_POLISH,
            n => patch(s.key, { polish: n, polishTarget: keep(v.polishTarget, n) }),
            t => patch(s.key, { polishTarget: t })))}
          {tab === 'refine' && (s.side === 'left'
            ? pair('재련 단계', v.stage, v.target, range(0, REFINE_MAX), REFINE_MAX,
              n => patch(s.key, { stage: n, jangin: 0, target: keep(v.target, n) }),
              t => patch(s.key, { target: t }))
            : <b>{v.phase}<em>위상</em></b>)}
          {tab === 'infuse' && (s.side === 'right'
            ? pair('위상', v.phase, v.phaseTarget, range(1, MAX_PHASE), MAX_PHASE,
              n => patch(s.key, { phase: n, saturation: 0, phaseTarget: keep(v.phaseTarget, n) }),
              t => patch(s.key, { phaseTarget: t }))
            : <b>{v.stage}<em>단계</em></b>)}
        </span>
      </div>
    );
  };

  const u = used[tab];
  const usedItems: { label: string; value: string }[] =
    tab === 'polish' ? [
      { label: '골드', value: fmt(u.gold) },
      { label: '재료 장비', value: fmt(u.stone.gear ?? 0) },
      { label: '조율석', value: fmt(u.stone.tune ?? 0) },
    ] : tab === 'refine' ? [
      { label: '시도', value: fmt(u.tries) },
      { label: '실링', value: fmt(u.silver) },
      { label: '골드', value: fmt(u.gold) },
      { label: '파괴석', value: fmt(u.stone.red ?? 0) },
      { label: '수호석', value: fmt(u.stone.blue ?? 0) },
      { label: '융화 재료', value: fmt(u.stone.fusion ?? 0) },
    ] : [
      { label: '주입', value: fmt(u.tries) },
      { label: '골드', value: fmt(u.gold) },
      { label: '마력핵', value: fmt(u.stone.core ?? 0) },
      { label: '마력 제어기', value: fmt(u.stone.controller ?? 0) },
    ];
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
    const lv = levelOf(st);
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
    const lock = (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1zm2 0h6V8a3 3 0 0 0-6 0v2z" fill="currentColor" /></svg>
    );

    if (tab === 'polish') {
      const max = st.polish >= MAX_POLISH;
      const blocked = st.base == null;
      const kind = kindOf(slot);
      // 값 색 — 번뜩임 주황 / 상급 쪽 보라 / 가운데 파랑 / 하급 쪽 초록
      const valueColor = (o: PolishOpt, i: number) => {
        const r = polishRatio(o, kind, i);
        return o.flash ? 'var(--orange)' : r >= 0.45 ? '#a855f7' : r >= 0.2 ? 'var(--blue)' : 'var(--green)';
      };
      return (
        <>
          <div className={styles.gHead}>
            {icon}
            <h2 className={styles.gName}>{slot.label}<small>{gradeName(st)}</small></h2>
            {lv != null && (
              <p className={styles.gStep}>
                <span>{st.polish} 단계 ({fmt2(lv)})</span>
                {!max && <>{arrows}<b>{st.polish + 1} 단계 ({fmt2(lv + 5)})</b></>}
              </p>
            )}
            {toast}
          </div>
          <div className={styles.gBlock}>
          <div className={styles.gLabel}>개방</div>
          <div className={`${styles.gPolish} ${hasLines(st) ? '' : styles.gSolo}`}>
            <div className={styles.gSlabs}>
              {hasLines(st) ? Array.from({ length: MAX_POLISH }).map((_, i) => {
                const open = i < st.polish;
                const o = st.options[i];
                const special = i === 2 || i === 4;
                return (
                  <div key={i} className={`${styles.gSlab} ${special ? styles.gSlabSpecial : ''} ${open && o.flash ? styles.gSlabFlash : ''} ${!open ? styles.gSlabLocked : ''}`}>
                    {open ? (
                      <>
                        {o.flash && <span className={styles.gStar} title="번뜩임">★</span>}
                        <span className={styles.gSlabText}>{o.name}<b style={{ color: valueColor(o, i) }}>{polishText(o, kind, i)}</b></span>
                        <button type="button" className={styles.gRound} aria-label={`${i + 1}번째 줄 효과 변환`} title="효과 변환" onClick={() => doConvert(i)}>{refresh}</button>
                      </>
                    ) : lock}
                  </div>
                );
              }) : <p className={styles.gNote}>유물 이하 등급은 효과 줄 없이 아이템 레벨만 오릅니다</p>}
            </div>
            {/* 효과 변환 1회 — 조율석 1개 + 골드. 효과 줄 묶음과 위아래 높이가 같다 */}
            {hasLines(st) && (
              <aside className={styles.gSide}>
                <div className={styles.gSideTitle}>효과 변환 1회</div>
                <img src={ICON(TUNE_STONE[kind].icon)} alt="" />
                <b>{TUNE_STONE[kind].name}</b>
                <span>{CONVERT_MAT_COUNT}개</span>
                <i className={styles.gSideLine} aria-hidden="true" />
                <Gold value={convertGoldOf(kind)} />
              </aside>
            )}
          </div>
          </div>
          {/* 옵션 목표 — 효과 줄 바로 아래에서 정한다 */}
          <div className={styles.gGoal}>{goalPanel()}</div>
          <div className={styles.gRows}>
            <div><span>재료 장비</span><b>{isEsther(st) ? '에스더의 기운 12 · 로맨틱 재료 키트 3,700' : `같은 장비 ${POLISH_MAT_COUNT}`}</b></div>
            <div><span>연마 비용</span><b><Gold value={polishGold(slot, st)} /></b></div>
          </div>
          <div className={styles.gActions}>
            <button type="button" className={styles.gBtn} disabled={max || blocked} onClick={doPolish}>{max ? '최고 단계 도달' : '연마'}</button>
          </div>
        </>
      );
    }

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
    const transmute = (line: number, what: 'kind' | 'grade') => {
      if (canTransmute) doTransmute(line, what);
      else setMsg({ ok: false, text: st.cand ? '변성 3회를 다 썼습니다 · 마력 주입을 다시 누르세요' : '마력 주입을 먼저 누르세요' });
    };
    return (
      <>
        <div className={styles.gHead}>
          {icon}
          <h2 className={styles.gName}>{slot.label} 슬롯<small>제 {st.phase}위상</small></h2>
          {toast}
        </div>
        <div className={styles.gCyl}>
          <div className={styles.gLabel}>{st.cand ? '주입 결과' : '현재 저장된 옵션'}</div>
          {Array.from({ length: INFUSE_LINES }).map((_, i) => {
            const o = shown?.[i];
            return (
              <div key={i} className={`${styles.gOpt}`}>
                {o ? (
                  <>
                    {/* 게임 화면처럼 한 줄을 두 칸으로 나눈다 — 왼쪽 칸 = 종류(+ 종류 변성), 오른쪽 칸 = 수치 · 등급(+ 등급 변성) */}
                    <span className={styles.gCell}>
                      <button type="button" className={`${styles.gRound} ${canTransmute ? '' : styles.gRoundOff}`} aria-label={`${i + 1}번째 줄 종류 변성`} title="종류 변성" aria-disabled={!canTransmute} onClick={() => transmute(i, 'kind')}>{refresh}</button>
                      <span className={styles.gOptName}>{INFUSE_EFFECTS[o.idx].name}</span>
                    </span>
                    <span className={styles.gCell}>
                      <span className={styles.gOptValue} style={{ color: INFUSE_GRADE_COLORS[o.grade] }}>{infuseText(o, st.phase, !!slot.relic)} ({INFUSE_GRADES[o.grade]})</span>
                      <button type="button" className={`${styles.gRound} ${canTransmute ? '' : styles.gRoundOff}`} aria-label={`${i + 1}번째 줄 등급 변성`} title="등급 변성" aria-disabled={!canTransmute} onClick={() => transmute(i, 'grade')}>{refresh}</button>
                    </span>
                  </>
                ) : <span className={styles.gOptEmpty}>저장된 옵션 없음</span>}
              </div>
            );
          })}
        </div>
        <div className={styles.gMats}>
          <div className={styles.gMatGroup}>
            <span className={styles.gMatTitle}>마력 주입 1회</span>
            <span className={styles.gMat}>
              <img src={ICON(mat.icon)} alt="" />
              <b>{INFUSE_MAT_COUNT}</b>
              <small>{mat.name}</small>
            </span>
          </div>
          <div className={styles.gMatGroup}>
            <span className={styles.gMatTitle}>마력 변성 1회</span>
            <span className={styles.gMat}>
              <img src={ICON(mat.controllerIcon)} alt="" />
              <b>{TRANSMUTE_MAT_COUNT}</b>
              <small>{mat.controllerName}</small>
            </span>
          </div>
          <div className={styles.gMatGroup}>
            <span className={styles.gMatTitle}>남은 변성</span>
            <span className={styles.gLeft}>
              {Array.from({ length: TRANSMUTE_TRIES }).map((_, k) => <i key={k} className={st.cand && k < st.tries ? styles.gLeftOn : ''} />)}
            </span>
            <small className={styles.gLeftText}>{!st.cand ? '주입 후 가능' : st.tries > 0 ? `${st.tries}회 남음` : '잠김'}</small>
          </div>
        </div>
        <div className={styles.gRows}>
          <div><span>주입 비용</span><b><Gold value={infuseGoldOf(curKey)} /></b></div>
        </div>
        <div className={styles.gActions}>
          <button type="button" className={styles.gBtn} onClick={doInfuse}>마력 주입</button>
          <button type="button" className={`${styles.gBtn} ${styles.gBtnSub}`} disabled={!st.cand} onClick={doSave}>저장</button>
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
        {/* 옵션 목표 — 여기서 정하면 판 아래에 기댓값이 나온다 */}
        <div className={styles.gGoal}>{goalPanel()}</div>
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
      if (tab === 'polish') {
        const kind = kindOf(slot);
        editor = !hasLines(st) ? <p className={styles.planEmpty}>연마 효과 줄은 고대 장비 · 에스더 무기에만 있습니다</p> : (
          <div className={styles.goalList}>
            <div className={styles.chips}>
              {/* 등장 확률이 가장 낮은 효과가 가장 좋은 효과다 — 줄마다 그 효과를 목표로 건다 */}
              {TIER_LABEL.map((t, k) => (
                <button key={t} type="button" className={styles.chip} onClick={() => setPolishGoals(m => ({
                  ...m, [key]: Array.from({ length: MAX_POLISH }, (_x, i) => ({ name: rarest(polishPoolOf(kind, i)).name, tier: k as PolishGoal['tier'] })),
                }))}>전 줄 최고 효과 · {t}</button>
              ))}
              <button type="button" className={styles.chip} onClick={() => setPolishGoals(m => ({ ...m, [key]: [] }))}>해제</button>
            </div>
            {Array.from({ length: MAX_POLISH }).map((_, i) => {
              const g = polishGoals[key]?.[i] ?? NO_POLISH_GOAL;
              const set = (p: Partial<PolishGoal>) => setPolishGoals(m => {
                const list = Array.from({ length: MAX_POLISH }, (_x, k) => m[key]?.[k] ?? NO_POLISH_GOAL);
                list[i] = { ...list[i], ...p };
                return { ...m, [key]: list };
              });
              const r = goalCost?.lines?.find(l => l.line === i);
              return (
                <div key={i} className={styles.goalRow}>
                  <span className={styles.goalNo}>{i + 1}번째 줄</span>
                  <select className={styles.goalSelect} value={g.name} aria-label={`${i + 1}번째 줄 목표 효과`} onChange={e => set({ name: e.target.value })}>
                    <option value="">목표 없음</option>
                    {polishPoolOf(kind, i).map(d => <option key={d.name} value={d.name}>{d.name} ({pct4(d.chance)})</option>)}
                  </select>
                  <select className={styles.goalSelect} value={g.tier} aria-label={`${i + 1}번째 줄 목표 수치`} onChange={e => set({ tier: Number(e.target.value) as PolishGoal['tier'] })}>
                    {TIER_LABEL.map((t, k) => <option key={t} value={k}>{t}</option>)}
                  </select>
                  <span className={styles.goalOdds}>
                    {!r ? '' : r.done ? <b>이미 달성</b> : <>변환 1회 <b>{pct4(r.chance)}</b> · {r.open ? '평균' : '연마로 연 뒤 평균'} <b>{r.tries.toFixed(1)}</b>회</>}
                  </span>
                </div>
              );
            })}
          </div>
        );
      } else if (tab === 'infuse') {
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
    return (
      <>
        <div className={styles.probHead}>
          <h2>옵션 목표</h2>
          <span>{tab === 'polish' ? '원하는 효과가 나올 때까지 효과 변환' : '원하는 옵션이 나올 때까지 주입 (변성 3회는 가장 유리하게)'}</span>
        </div>
        {editor}
      </>
    );
  };

  // ----- 마력 주입: 옵션 목표 기댓값 — 위에서 정한 옵션이 나올 때까지 평균 얼마가 드는지 -----
  const goalResult = () => (
    <>
      <div className={styles.probHead}>
        <h2>{tab === 'polish' ? '효과 목표 기댓값' : '옵션 목표 기댓값'}</h2>
        {goalCost && (goalCost.chance != null
          ? <span>주입 1회 확률 {pct4(goalCost.chance)} · 평균 {goalCost.tries.toFixed(1)}회 주입{goalCost.controller ? ` · 마력 제어기 1개 = 주입 ${goalCost.controller.mult.toFixed(2)}회 값 (${fmt(goalCost.controller.gold)}골드)` : ''}</span>
          : <span>평균 효과 변환 {goalCost.tries.toFixed(1)}회{goalCost.polishes > 0 ? ` · 잠긴 줄을 여는 연마 ${goalCost.polishes}회 포함` : ''}</span>)}
      </div>
      {!goalCost ? (
        <p className={styles.planEmpty}>{tab === 'polish' ? '위에서 줄마다 원하는 효과를 정하면, 그 효과가 나올 때까지 드는 평균 골드와 조율석 개수가 나옵니다' : '위에서 원하는 옵션을 정하면, 그 옵션이 나올 때까지 드는 평균 골드와 재료 개수가 나옵니다'}</p>
      ) : (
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
      {goalCost && goalCost.chance != null && curKey && (
        <details className={styles.fold}>
          <summary>계산 자세히</summary>
          <ul className={styles.probRules}>
            {infuseWants(infuseGoals[curKey] ?? []).map((w, i) => {
              // 상관없는 쪽은 확률 100% 로 곱한다
              const anyType = w.type === ANY_INFUSE_TYPE, anyGrade = w.grade === 0;
              const pT = anyType ? 1 : INFUSE_EFFECTS[w.type].chance;
              return (
                <li key={i}>
                  {anyType ? '옵션 상관 없음' : INFUSE_EFFECTS[w.type].name} {anyGrade ? '수치 상관 없음' : <>{INFUSE_GRADES[w.grade]}{w.grade < INFUSE_GRADES.length - 1 ? ' 이상' : ''}</>} — 종류 {pct2(pT)} × 등급 {pct2(gradeChance(w.grade))}
                  {!anyGrade && w.grade < INFUSE_GRADES.length - 1 && ` (${INFUSE_GRADES.slice(w.grade).map((n, k) => `${n} ${pct2(INFUSE_GRADE_CHANCE[w.grade + k])}`).join(' + ')})`}
                  {' '}= 한 줄에 뜰 확률 {pct4(pT * gradeChance(w.grade))}
                </li>
              );
            })}
            {goalCost.steps && (() => {
              // 변성 없이 주입만 할 때 — 목표가 한 줄이면 식을 그대로 적고, 여러 줄이면 값만 적는다(줄 배치 경우의 수가 섞인다)
              const wants = infuseWants(infuseGoals[curKey] ?? []);
              const one = wants.length === 1 ? (wants[0].type === ANY_INFUSE_TYPE ? 1 : INFUSE_EFFECTS[wants[0].type].chance) * gradeChance(wants[0].grade) : null;
              const plain = goalCost.steps[0];
              return (
                <>
                  <li>
                    변성 없이 주입만 하면 — {one != null
                      ? <>3줄 중 한 줄에만 뜨면 되므로 1 − (1 − {pct4(one)})³</>
                      : <>위 {wants.length}개 조건이 서로 다른 줄에 하나씩 모두 떠야 하므로 주입 1회에 다 맞을 확률</>}
                    {' '}= {pct4(plain)}, 평균 {(1 / plain).toFixed(1)}회에 한 번입니다.
                  </li>
                  <li>
                    변성은 빗나간 칸 하나만 다시 뽑습니다. 종류 칸을 다시 뽑으면 위의 종류 확률로, 등급 칸을 다시 뽑으면 위의 등급 확률로 맞습니다.
                    변성을 매번 가장 유리한 칸에 쓰면 주입 1회에 목표가 다 맞을 확률은
                    {goalCost.steps.slice(1).map((p, k) => ` ${k > 0 ? '→ ' : ''}변성 ${k + 1}회까지 ${pct4(p)} (평균 ${(1 / p).toFixed(1)}회)`).join('')} 입니다.
                  </li>
                </>
              );
            })()}
            <li>평균 주입 횟수 = 1 ÷ {pct4(goalCost.chance)} = {goalCost.tries.toFixed(1)}회. 목표는 어느 줄에 뜨든 인정하고, 고른 등급보다 높은 등급이 떠도 성공으로 칩니다.</li>
            <li>총 소모 골드 = 누르는 골드 + 마력핵 거래소 시세. 마력 제어기는 거래소에 없어 개수만 셉니다.</li>
            {goalCost.controller && (
              <li>
                마력 제어기 1개의 값 — 변성 없이 주입만 하면 평균 {goalCost.controller.plainTries.toFixed(1)}회, 변성을 쓰면 평균 {goalCost.tries.toFixed(1)}회가 듭니다.
                아낀 주입 횟수를 그동안 쓴 제어기 수로 나누면 제어기 1개가 주입 {goalCost.controller.mult.toFixed(2)}회분이고,
                지금 시세의 주입 1회 비용(누르는 골드 + 마력핵 {INFUSE_MAT_COUNT}개)으로는 {fmt(goalCost.controller.gold)}골드입니다. 목표를 어렵게 잡을수록 값이 커집니다.
              </li>
            )}
          </ul>
        </details>
      )}
    </>
  );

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
  // 결과 바로 아래 광고 — 데스크톱은 300×250, 모바일은 얇은 320×100(모바일에 큰 광고는 화면을 다 덮는다).
  // 데스크톱 300×250 은 재련 탭에만 둔다(연마 · 마력 주입 탭은 결과 아래를 비운다)
  const bottomAd = (
    <div className={styles.midAd}>
      {tab === 'refine' && <DesktopBannerAd />}
      <div className="d-block d-lg-none">
        <AdBanner index={1} />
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

        {/* 본판 — 왼쪽 8칸 | 작업 화면 | 오른쪽 8칸 */}
        {tab !== 'refine' && (
        <div className={styles.body} data-tab={tab}>
          <div className={`${styles.col} ${tab === 'infuse' ? styles.colOff : ''}`}>
            <div className={styles.colHead}><span>장비</span><em>슬롯 재련</em></div>
            <div className={styles.rows}>{LEFT.map(row)}</div>
          </div>

          {/* 가운데 — 고른 칸의 작업 화면 (직접 돌려 보기) */}
          <div className={`${styles.result} ${styles.game}`} data-tab={tab}>
            {stage()}
            {anyUsed && tab !== 'infuse' && (
              <div className={styles.used}>
                {usedItems.map(i => <span key={i.label}>{i.label}<b>{i.value}</b></span>)}
                <button type="button" className={styles.clear} onClick={() => setUsed(v => ({ ...v, [tab]: noUse() }))}>지우기</button>
              </div>
            )}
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

        {/* 판 아래 — 탭마다 다르다. 연마 = 목표 단계까지 / 마력 주입 = 옵션 목표 기댓값 */}
        {tab !== 'refine' && <div className={styles.plan}>{goalResult()}</div>}
        {tab === 'polish' && (
        <div className={styles.plan}>
          <div className={styles.resultHead}>
            <h2>연마 단계 목표까지 (전체 칸)</h2>
            {filled && (
              <div className={styles.chips}>
                {quick.map(n => <button key={n} type="button" className={styles.chip} onClick={() => setAllTargets(n)}>전체 {n}{unit}</button>)}
                <button type="button" className={styles.chip} onClick={() => setAllTargets(null)}>해제</button>
              </div>
            )}
          </div>

          {plan.rows.length === 0 ? (
              <p className={styles.planEmpty}>{filled ? '칸마다 목표를 고르면 필요한 재료와 골드가 나옵니다' : '캐릭터를 불러오거나 빈 칸을 눌러 장비를 놓으세요'}</p>
          ) : (
            <>
              <p className={styles.planNote}>
                {`연마 ${fmt(plan.tries)}회`}
                {tab === 'polish' && plan.levelAfter != null && avgLevel != null && ` · 아이템 레벨 ${fmt2(plan.levelAfter)} (+${(plan.levelAfter - avgLevel).toFixed(2)})`}
                {plan.unknown ? ' · 6~10단계 구간은 확률 미확인이라 제외' : ''}
              </p>
              <Row className="g-3 justify-content-center">
                {plan.mats.map(x => (
                  <Col key={x.name} xs={6} md={3} style={{ minWidth: 0 }}>
                    <MaterialCard icon={x.icon ? ICON(x.icon) : '장비'} name={x.name} amount={Math.round(x.count)} color="#818cf8" cost={x.gold > 0 ? x.gold : undefined} reserveCostSpace />
                  </Col>
                ))}
                {plan.silver > 0 && (
                  <Col xs={6} md={3} style={{ minWidth: 0 }}>
                    <MaterialCard icon="/shilling.webp" name="실링" amount={Math.round(plan.silver)} color="#9ca3af" reserveCostSpace />
                  </Col>
                )}
                <Col xs={6} md={3} style={{ minWidth: 0 }}>
                  <MaterialCard icon="/gold.webp" name="누르는 골드" amount={Math.round(plan.gold)} color="#f59e0b" reserveCostSpace />
                </Col>
                <Col xs={6} md={3} style={{ minWidth: 0 }}>
                  <MaterialCard icon="/gold.webp" name="총 소모 골드" amount={Math.round(plan.gold + plan.matGold)} color="#f59e0b" style={{ borderColor: '#f59e0b' }} reserveCostSpace />
                </Col>
              </Row>

              <details className={styles.fold}>
              <summary>칸별 내역</summary>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr><th>칸</th><th>구간</th><th>횟수</th>{plan.silver > 0 && <th>실링</th>}<th>골드</th></tr>
                  </thead>
                  <tbody>
                    {plan.rows.map(r => (
                      <tr key={r.slot.key}>
                        <td>{r.slot.label}</td>
                        <td>{r.from} → {r.to}</td>
                        <td>{r.tries}</td>
                        {plan.silver > 0 && <td>{fmt(r.silver)}</td>}
                        <td>{fmt(r.gold)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </details>
            </>
          )}
        </div>
        )}
        {/* 결과 바로 아래 광고 — 어느 탭이든 마지막 결과 칸(예상 소모 재료 · 목표 기댓값 · 연마 목표) 다음, 확률표 접힘 줄 앞 */}
        {bottomAd}

        {/* 확률 정보 — 공식 확률 공개 기준 */}
        {tab !== 'refine' && (
        <details className={`${styles.plan} ${styles.fold}`}>
          <summary>확률표 보기</summary>
          {probInfo()}
        </details>
        )}
        {/* 다른 탭의 확률표 — 화면에는 탭을 바꿔야 나오지만 HTML 에는 같이 싣는다. 탭 하나만 그리면
            검색 봇이 받는 본문에 나머지 두 탭(재련 · 연마 · 마력 주입)의 내용이 통째로 빠진다 */}
        {TABS.filter(({ key }) => key !== tab).map(({ key }) => (
          <div key={key} hidden>{probInfo(key)}</div>
        ))}
      </section>
    </div>
  );
}
