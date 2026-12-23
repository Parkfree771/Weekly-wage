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

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchHistory } from '@/lib/useSearchHistory';
import {
  ICON, GRADES, GRADE_COLORS, MAX_POLISH, itemLevelOf,
  POLISH_MAT_COUNT, CONVERT_MAT_COUNT, FLASH_CHANCE,
  POLISH_GOLD_ESTHER, polishGoldOf, convertGoldOf, TUNE_STONE, polishPoolOf, POLISH_VALUE_STEPS, POLISH_EFFECT_DEFAULTS, type PolishKind,
  REFINE_MIN, REFINE_MAX, refineBaseProb, JANGIN_ACCUMULATE_DIVIDER, refineCostOf,
  NEEDLE_BONUS_RATE,
  MAX_PHASE, INFUSE_LINES, TRANSMUTE_TRIES, INFUSE_MAT_COUNT,
  TRANSMUTE_MAT_COUNT, PHASE_STEPS, PHASE_BONUS,
  INFUSE_GRADES, INFUSE_GRADE_COLORS, INFUSE_GRADE_CHANCE, INFUSE_EFFECTS, INFUSE_MAT,
} from '@/components/growth/growthData';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { readGear, type ApiEquip, type ApiProfile, type CurrentGear } from './currentGear';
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
// 연마 비용 · 조율석이 갈리는 묶음 — 무기 · 완갑 / 방어구 / 장신구 / 보구
const kindOf = (s: SlotDef): PolishKind => (s.weaponSide ? 'weapon' : s.side === 'left' ? 'armor' : s.relic ? 'relic' : 'acc');

// ---------------------------------------------------------------------
// 상태
// ---------------------------------------------------------------------
interface PolishOpt { name: string; value: number; flash?: boolean; }
interface InfuseOpt { idx: number; grade: number; }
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
    b[s.key] = blank(s.key, {
      icon: g.icon, grade, gradeLabel: grade < 0 ? g.grade : undefined,
      base: g.level == null ? null : g.level - g.polish * 5,
      polish: Math.min(MAX_POLISH, g.polish), options, stage: g.refine,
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

const refineProb = (stage: number, boost: boolean) => {
  const b = refineBaseProb(stage);
  return Math.min(1, b + (boost ? b * NEEDLE_BONUS_RATE : 0));
};
// 한 단계를 올리는 데 드는 평균 시도 횟수.
// 실패하면 장인의 기운이 (성공률 / 2.15) 만큼 쌓이고, 100% 가 되면 다음 시도는 반드시 성공한다.
function expectedTries(stage: number, boost: boolean): number | null {
  const p = refineProb(stage, boost);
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

// 한 위상을 올리는 데 드는 평균 주입 횟수 (변성 없이 주입만 할 때).
// 주입마다 경험치가 정해진 만큼 차고, 일정 확률로 바로 다음 위상으로 넘어간다.
function expectedInfusions(phase: number, exp: number): number {
  const step = PHASE_STEPS[phase - 1];
  const n = Math.max(1, Math.ceil((step.need - exp) / step.infuseExp));
  const q = step.infuseJump;
  return (1 - Math.pow(1 - q, n)) / q;
}
// 주입 · 변성 1회의 위상 경험치 처리. 위상이 오르면 경험치는 0 으로 돌아간다
function gainPhase(phase: number, exp: number, transmute: boolean): { phase: number; exp: number; up: 'jump' | 'full' | null } {
  if (phase >= MAX_PHASE) return { phase, exp: 0, up: null };
  const step = PHASE_STEPS[phase - 1];
  if (Math.random() < (transmute ? step.transmuteJump : step.infuseJump)) return { phase: phase + 1, exp: 0, up: 'jump' };
  const next = exp + (transmute ? step.transmuteExp : step.infuseExp);
  return next >= step.need ? { phase: phase + 1, exp: 0, up: 'full' } : { phase, exp: next, up: null };
}

// 등장 확률(합 1)에 따라 하나를 뽑는다
function pickIndex(chances: number[]) {
  let r = Math.random();
  for (let i = 0; i < chances.length; i++) { if (r < chances[i]) return i; r -= chances[i]; }
  return chances.length - 1;
}
const INFUSE_EFFECT_CHANCE = INFUSE_EFFECTS.map(e => e.chance);
const rollKind = () => pickIndex(INFUSE_EFFECT_CHANCE);
const rollGrade = () => pickIndex(INFUSE_GRADE_CHANCE);
// 같은 효과가 여러 줄에 겹쳐 나올 수 있다 (12/23 공지 화면: 한 칸에 같은 효과 2줄)
const rollLine = (): InfuseOpt => ({ idx: rollKind(), grade: rollGrade() });
const phaseMul = (phase: number) => 1 + PHASE_BONUS * (phase - 1);
// %수치는 소수 셋째 자리에서, 그 밖은 소수 첫째 자리에서 버린다
const cut = (v: number, pct?: boolean) => (pct ? Math.floor(v * 100 + 1e-6) / 100 : Math.floor(v + 1e-6));
function infuseText(o: InfuseOpt, phase: number, relic: boolean) {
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
// 작은 조각
// ---------------------------------------------------------------------
function Gold({ value }: { value: number }) {
  return <span className={styles.gold}>{fmt(value)}<img src="/gold.webp" alt="골드" /></span>;
}
function Silver({ value }: { value: number }) {
  return <span className={styles.silver}>{fmt(value)}<img src="/shilling.webp" alt="실링" /></span>;
}
function Mat({ icon, name, count }: { icon: string; name: string; count: number }) {
  return (
    <div className={styles.mat}>
      <img src={ICON(icon)} alt="" />
      <div className={styles.matText}>
        <span className={styles.matName}>{name}</span>
        <span className={styles.matCount}>{fmt(count)}</span>
      </div>
    </div>
  );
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
interface CharInfo { name: string; className: string; image?: string; nowLevel: number; }
interface Used { gold: number; silver: number; stone: Record<string, number>; tries: number; }
const noUse = (): Used => ({ gold: 0, silver: 0, stone: {}, tries: 0 });

export default function GrowthBoard() {
  const [tab, setTab] = useState<TabKey>('refine');
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [char, setChar] = useState<CharInfo | null>(null);
  const [sel, setSel] = useState<Record<TabKey, string | null>>({ polish: null, refine: null, infuse: null });
  const [boost, setBoost] = useState(false);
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
        profile?: (ApiProfile & { CharacterImage?: string }) | null; equipment?: ApiEquip[] | null; message?: string;
      };
      if (res.status === 404) throw new Error('캐릭터를 찾을 수 없습니다.');
      if (!res.ok) throw new Error(data.message || '캐릭터 정보를 가져오는데 실패했습니다.');
      if (!data.profile || !data.equipment) throw new Error('장비 정보를 찾을 수 없습니다.');
      const next = boardFrom(readGear(data.equipment));
      setBoard(next);
      setChar({
        name: data.profile.CharacterName, className: data.profile.CharacterClassName, image: data.profile.CharacterImage || undefined,
        nowLevel: Number(String(data.profile.ItemAvgLevel).replace(/,/g, '')),
      });
      const first = (list: SlotDef[]) => list.find(s => next[s.key])?.key ?? null;
      setSel({ polish: first(ALL), refine: first(LEFT), infuse: first(RIGHT) });
      setUsed({ polish: noUse(), refine: noUse(), infuse: noUse() });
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
  const clear = () => {
    setBoard(emptyBoard());
    setChar(null);
    setName('');
    setError(null);
    setSel({ polish: null, refine: null, infuse: null });
    setUsed({ polish: noUse(), refine: noUse(), infuse: noUse() });
    setMsg(null);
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
    if (!st || !slot || !curKey || st.stage >= REFINE_MAX || st.stage < REFINE_MIN) return;
    // 성공하면 바로 멈추므로 한 번 돌리는 동안 단계(= 1회 비용)는 그대로다
    const cost = refineCostOf(!!slot.weaponSide, st.stage);
    let s = { stage: st.stage, jangin: st.jangin };
    let tries = 0, ok = false;
    for (let i = 0; i < times && s.stage < REFINE_MAX; i++) {
      tries++;
      const p = s.jangin >= 1 ? 1 : refineProb(s.stage, boost);
      if (Math.random() < p) { s = { stage: s.stage + 1, jangin: 0 }; ok = true; break; }
      s = { stage: s.stage, jangin: Math.min(1, s.jangin + p / JANGIN_ACCUMULATE_DIVIDER) };
    }
    patch(curKey, { ...s, target: st.target != null && st.target <= s.stage ? null : st.target });
    spend('refine', cost.gold * tries, {
      silver: cost.silver * tries, tries,
      stone: {
        [slot.weaponSide ? 'red' : 'blue']: cost.mat * tries,
        fusion: cost.fusion * tries,
        ...(boost ? { [slot.weaponSide ? 'ember' : 'needle']: cost.aux * tries } : {}),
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
      for (const s of LEFT) {
        const v = board[s.key];
        if (!v || v.target == null || v.target <= v.stage) continue;
        let tries = 0, gold = 0, silver = 0;
        for (let g = v.stage; g < v.target; g++) {
          const e = expectedTries(g, boost);
          if (e == null) { unknown = true; continue; }
          const c = refineCostOf(!!s.weaponSide, g);
          tries += e;
          gold += e * c.gold;
          silver += e * c.silver;
          fusion += e * c.fusion;
          if (s.weaponSide) { red += e * c.mat; if (boost) ember += e * c.aux; }
          else { blue += e * c.mat; if (boost) needle += e * c.aux; }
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
      rows, mats, levelAfter, unknown,
      matGold: mats.reduce((a, x) => a + x.gold, 0),
      tries: rows.reduce((a, r) => a + r.tries, 0),
      gold: rows.reduce((a, r) => a + r.gold, 0),
      silver: rows.reduce((a, r) => a + r.silver, 0),
    };
  }, [board, boost, tab, prices]);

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

  // ----- 마력 주입 -----
  const doInfuse = () => {
    if (!st || !curKey) return;
    const cand = Array.from({ length: INFUSE_LINES }, rollLine);
    const g = gainPhase(st.phase, st.saturation, false);
    patch(curKey, { cand, tries: TRANSMUTE_TRIES, phase: g.phase, saturation: g.exp, phaseTarget: st.phaseTarget != null && st.phaseTarget <= g.phase ? null : st.phaseTarget });
    spend('infuse', infuseGoldOf(curKey), { stone: { core: INFUSE_MAT_COUNT } });
    setMsg(g.up ? { ok: true, text: g.up === 'jump' ? `제 ${g.phase}위상으로 도약` : `제 ${g.phase}위상 도달` } : null);
  };
  // 변성 — 한 줄의 옵션 종류 또는 등급 하나만 다시 뽑는다(다른 쪽은 그대로). 주입과 같은 확률이고 같은 결과가 다시 나올 수 있다
  const doTransmute = (line: number, what: 'kind' | 'grade') => {
    if (!st || !curKey || !st.cand || st.tries <= 0) return;
    const g = gainPhase(st.phase, st.saturation, true);
    patch(curKey, {
      cand: st.cand.map((c, i) => (i !== line ? c : what === 'kind' ? { ...c, idx: rollKind() } : { ...c, grade: rollGrade() })),
      tries: st.tries - 1, phase: g.phase, saturation: g.exp,
      phaseTarget: st.phaseTarget != null && st.phaseTarget <= g.phase ? null : st.phaseTarget,
    });
    // 변성은 마력 제어기만 든다 (12/23 공지 화면에 골드 표시 없음)
    spend('infuse', 0, { stone: { controller: TRANSMUTE_MAT_COUNT }, tries: 0 });
    setMsg(g.up ? { ok: true, text: g.up === 'jump' ? `제 ${g.phase}위상으로 도약` : `제 ${g.phase}위상 도달` } : null);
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

  // ----- 가운데 작업 화면 -----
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
    const head = (
      <div className={styles.stageHead}>
        <span className={styles.stageIcon} style={{ ['--grade' as string]: gradeColor(st) }}>{st.icon ? <img src={st.icon} alt="" /> : <em>{slot.label}</em>}</span>
        <div className={styles.stageTitle}>
          <h2>{slot.label}</h2>
          <p><i style={{ background: gradeColor(st) }} />{gradeName(st)} · 연마 {st.polish}{lv != null ? ` · ${lv}` : ''}</p>
        </div>
        {msg && <span className={`${styles.msg} ${msg.ok ? styles.msgOk : styles.msgBad}`} role="status">{msg.text}</span>}
      </div>
    );

    if (tab === 'polish') {
      const max = st.polish >= MAX_POLISH;
      const blocked = st.base == null;
      const kind = kindOf(slot);
      return (
        <>
          {head}
          {!blocked && (
            <div className={styles.track}>
              <div className={styles.trackBase}><span>{gradeName(st)}</span><b>{st.base}</b></div>
              {Array.from({ length: MAX_POLISH }).map((_, i) => (
                <div key={i} className={`${styles.seg} ${i < st.polish ? styles.segDone : ''} ${i === st.polish ? styles.segNext : ''}`}>
                  <span>{i + 1}단계</span>
                  <b>{(st.base ?? 0) + (i + 1) * 5}</b>
                </div>
              ))}
            </div>
          )}
          <div className={styles.lines}>
            {Array.from({ length: MAX_POLISH }).map((_, i) => {
              const open = hasLines(st) && i < st.polish;
              const o = st.options[i];
              return (
                <div key={i} className={`${styles.line} ${!open ? styles.lineLocked : ''} ${open && o.flash ? styles.lineFlash : ''}`}>
                  <span className={styles.lineNo}>{i + 1}</span>
                  {open ? (
                    <>
                      <span className={styles.lineName}>{o.name}{o.flash && <em>번뜩임</em>}</span>
                      <span className={styles.meter} aria-hidden="true"><i style={{ width: `${polishRatio(o, kind, i) * 100}%` }} /></span>
                      <b className={styles.lineValue}>{polishText(o, kind, i)}</b>
                      <button type="button" className={styles.ghost} onClick={() => doConvert(i)}>변환</button>
                    </>
                  ) : (
                    <span className={styles.lineLock}>
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1zm2 0h6V8a3 3 0 0 0-6 0v2z" fill="currentColor" /></svg>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className={styles.dock}>
            <dl className={styles.costs}>
              <div><dt>연마</dt><dd><Gold value={polishGold(slot, st)} /><span>{isEsther(st) ? '에스더의 기운 12 · 로맨틱 재료 키트 3,700' : `같은 장비 ${POLISH_MAT_COUNT}`}</span></dd></div>
              <div><dt>효과 변환</dt><dd><Gold value={convertGoldOf(kindOf(slot))} /><span>{TUNE_STONE[kindOf(slot)].name} {CONVERT_MAT_COUNT}</span></dd></div>
            </dl>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled={max || blocked} onClick={doPolish}>{max ? '최대 단계' : '연마'}</button>
            </div>
          </div>
        </>
      );
    }

    if (tab === 'refine') {
      const max = st.stage >= REFINE_MAX;
      const unknown = st.stage < REFINE_MIN;
      const prob = st.jangin >= 1 ? 1 : refineProb(st.stage, boost);
      const cost = refineCostOf(!!slot.weaponSide, st.stage);
      return (
        <>
          {head}
          <div className={styles.rate}>
            <div className={styles.rateStage}>
              <span>{st.stage}</span>
              {!max && <><i aria-hidden="true" /><b>{st.stage + 1}</b></>}
              <em>단계</em>
            </div>
            <div className={styles.rateValue}>{max ? 'MAX' : unknown ? '-' : <>{(prob * 100).toFixed(2)}<small>%</small></>}</div>
            <div className={styles.rateLabel}>재련 성공률</div>
          </div>
          <div className={styles.gauge}>
            <div className={styles.gaugeHead}>
              <span>장인의 기운</span>
              <b>{(st.jangin * 100).toFixed(2)}%</b>
              {!max && !unknown && st.jangin < 1 && <small>+{(Math.min(1 - st.jangin, prob / JANGIN_ACCUMULATE_DIVIDER) * 100).toFixed(2)}%</small>}
            </div>
            <div className={styles.bar}><i style={{ width: `${Math.min(100, st.jangin * 100)}%` }} /></div>
          </div>
          <div className={styles.dock}>
            <div className={styles.mats}>
              <Mat icon={slot.weaponSide ? 'life_destruction' : 'life_guardian'} name={slot.weaponSide ? '생명의 파괴석' : '생명의 수호석'} count={cost.mat} />
              <Mat icon="fusion" name="루멘테르 융화 재료" count={cost.fusion} />
              <button
                type="button"
                aria-pressed={boost}
                className={`${styles.mat} ${styles.matToggle} ${boost ? styles.matToggleOn : ''}`}
                onClick={() => setBoost(v => !v)}
              >
                <img src={ICON(slot.weaponSide ? 'great_ember' : 'great_needle')} alt="" />
                <span className={styles.matText}>
                  <span className={styles.matName}>{slot.weaponSide ? '위대한 불씨' : '위대한 바늘'}</span>
                  <span className={styles.matCount}>{cost.aux}</span>
                </span>
              </button>
              <span className={styles.money}><Silver value={cost.silver} /><Gold value={cost.gold} /></span>
            </div>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled={max || unknown} onClick={() => attempt(1)}>슬롯 재련</button>
              <button type="button" className={styles.secondary} disabled={max || unknown} onClick={() => attempt(10)}>10회</button>
            </div>
          </div>
        </>
      );
    }

    const shown = st.cand ?? st.saved;
    const need = st.phase >= MAX_PHASE ? 0 : PHASE_STEPS[st.phase - 1].need;
    const satPct = st.phase >= MAX_PHASE ? 100 : (st.saturation / need) * 100;
    return (
      <>
        {head}
        <div className={styles.gauge}>
          <div className={styles.gaugeHead}>
            <span className={styles.phase}>제 {st.phase}위상</span>
            <b>{st.phase >= MAX_PHASE ? 'MAX' : `${fmt(st.saturation)} / ${fmt(need)}`}</b>
          </div>
          <div className={`${styles.bar} ${styles.barInfuse}`}><i style={{ width: `${satPct}%` }} /></div>
        </div>
        <div className={styles.linesHead}>
          <span>마력 효과</span>
          {st.cand && <small>변성 {st.tries} / {TRANSMUTE_TRIES}</small>}
        </div>
        <div className={styles.lines}>
          {Array.from({ length: INFUSE_LINES }).map((_, i) => {
            const o = shown?.[i];
            return (
              <div key={i} className={`${styles.line} ${!o ? styles.lineLocked : ''} ${o && st.cand ? styles.lineNew : ''}`}>
                <span className={styles.lineNo}>{i + 1}</span>
                {o ? (
                  <>
                    <span className={styles.lineName}>{INFUSE_EFFECTS[o.idx].name}</span>
                    <span className={styles.gradeTag} style={{ color: INFUSE_GRADE_COLORS[o.grade] }}>{INFUSE_GRADES[o.grade]}</span>
                    <b className={styles.lineValue}>{infuseText(o, st.phase, !!slot.relic)}</b>
                    <button type="button" className={styles.ghost} aria-label={`${i + 1}번째 줄 종류 변성`} disabled={!st.cand || st.tries <= 0} onClick={() => doTransmute(i, 'kind')}>종류</button>
                    <button type="button" className={styles.ghost} aria-label={`${i + 1}번째 줄 등급 변성`} disabled={!st.cand || st.tries <= 0} onClick={() => doTransmute(i, 'grade')}>등급</button>
                  </>
                ) : <span className={styles.lineLock} />}
              </div>
            );
          })}
        </div>
        <div className={styles.dock}>
          <div className={styles.mats}>
            <Mat icon={infuseMatOf(slot).icon} name={infuseMatOf(slot).name} count={INFUSE_MAT_COUNT} />
            <Mat icon={infuseMatOf(slot).controllerIcon} name={`변성 · ${infuseMatOf(slot).controllerName}`} count={TRANSMUTE_MAT_COUNT} />
            <span className={styles.money}><Gold value={infuseGoldOf(curKey)} /></span>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={doInfuse}>마력 주입</button>
            <button type="button" className={styles.secondary} disabled={!st.cand} onClick={doSave}>저장</button>
          </div>
        </div>
      </>
    );
  };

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

        {/* 캐릭터 줄 — 검색했을 때만 */}
        {char && (
          <div className={styles.char}>
            {char.image && <span className={styles.charImg}><img src={char.image} alt="" /></span>}
            <div className={styles.charName}>
              <b>{char.name}</b>
              <span>{char.className}</span>
            </div>
            <dl className={styles.charStats}>
              <div><dt>검색 시점</dt><dd>{fmt2(char.nowLevel)}</dd></div>
              {avgLevel != null && <div><dt>아이템 레벨</dt><dd className={styles.charNow}>{fmt2(avgLevel)}</dd></div>}
            </dl>
            <button type="button" className={styles.clear} onClick={clear}>비우기</button>
          </div>
        )}

        {/* 본판 — 왼쪽 8칸 | 작업 화면 | 오른쪽 8칸 */}
        <div className={styles.body} data-tab={tab}>
          <div className={`${styles.col} ${tab === 'infuse' ? styles.colOff : ''}`}>
            <div className={styles.colHead}><span>장비</span><em>슬롯 재련</em></div>
            <div className={styles.rows}>{LEFT.map(row)}</div>
          </div>

          <div className={styles.result}>
            <div className={styles.resultHead}>
              <h2>목표까지 평균</h2>
              {filled && (
                <div className={styles.chips}>
                  {quick.map(n => <button key={n} type="button" className={styles.chip} onClick={() => setAllTargets(n)}>전체 {n}{unit}</button>)}
                  <button type="button" className={styles.chip} onClick={() => setAllTargets(null)}>해제</button>
                </div>
              )}
            </div>

            {plan.rows.length === 0 ? (
              <div className={styles.idle}>
                <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <circle cx="12" cy="12" r="1" fill="currentColor" />
                </svg>
                <p>{filled ? '칸마다 목표를 고르면 필요한 재료와 골드가 나옵니다' : '캐릭터를 불러오거나 빈 칸을 눌러 장비를 놓으세요'}</p>
              </div>
            ) : (
              <>
                <div className={styles.hero}>
                  <div className={styles.heroMain}>
                    <span>필요 골드{plan.unknown ? ' · 0~10단계 구간은 확률 미확인이라 제외' : ''}</span>
                    <b><Gold value={plan.gold} /></b>
                  </div>
                  <dl className={styles.heroSide}>
                    {plan.matGold > 0 && <div><dt>재료값 (거래소 시세)</dt><dd>{fmt(plan.matGold)}<em>골드</em></dd></div>}
                    {plan.matGold > 0 && <div><dt>재료 포함</dt><dd>{fmt(plan.gold + plan.matGold)}<em>골드</em></dd></div>}
                    {plan.silver > 0 && <div><dt>실링</dt><dd><Silver value={plan.silver} /></dd></div>}
                    <div><dt>{tab === 'polish' ? '연마 횟수' : tab === 'refine' ? '평균 시도' : '평균 주입'}</dt><dd>{tab === 'polish' ? fmt(plan.tries) : plan.tries.toFixed(1)}<em>회</em></dd></div>
                    {tab === 'polish' && plan.levelAfter != null && avgLevel != null && (
                      <div><dt>아이템 레벨</dt><dd>{fmt2(plan.levelAfter)}<em>+{(plan.levelAfter - avgLevel).toFixed(2)}</em></dd></div>
                    )}
                  </dl>
                </div>

                <ul className={styles.matList}>
                  {plan.mats.map(x => (
                    <li key={x.name}>
                      {x.icon && <img src={ICON(x.icon)} alt="" />}
                      <span>{x.name}</span>
                      {x.gold > 0 && <i>{fmt(x.gold)} 골드</i>}
                      <b>{fmt(x.count)}</b>
                    </li>
                  ))}
                  {tab === 'refine' && (
                    <li className={styles.matSwitch}>
                      <img src={ICON('great_ember')} alt="" />
                      <span>보조 재료 사용<small>위대한 불씨 · 위대한 바늘</small></span>
                      <button type="button" role="switch" aria-checked={boost} aria-label="보조 재료 사용" className={`${styles.switch} ${boost ? styles.switchOn : ''}`} onClick={() => setBoost(v => !v)}><i /></button>
                    </li>
                  )}
                </ul>

                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr><th>칸</th><th>구간</th><th>{tab === 'polish' ? '횟수' : '평균 횟수'}</th>{plan.silver > 0 && <th>실링</th>}<th>골드</th></tr>
                    </thead>
                    <tbody>
                      {plan.rows.map(r => (
                        <tr key={r.slot.key}>
                          <td>{r.slot.label}</td>
                          <td>{r.from} → {r.to}</td>
                          <td>{tab === 'polish' ? r.tries : r.tries.toFixed(1)}</td>
                          {plan.silver > 0 && <td>{fmt(r.silver)}</td>}
                          <td>{fmt(r.gold)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <div className={`${styles.col} ${tab === 'refine' ? styles.colOff : ''}`}>
            <div className={styles.colHead}><span>장신구 · 보구</span><em>마력 주입</em></div>
            <div className={styles.rows}>{RIGHT.map(row)}</div>
          </div>
        </div>

        {/* 고른 칸 직접 돌려 보기 */}
        {st && slot && active(slot) && (
          <div className={styles.stage}>
            {stage()}
            {anyUsed && (
              <div className={styles.used}>
                {usedItems.map(i => <span key={i.label}>{i.label}<b>{i.value}</b></span>)}
                <button type="button" className={styles.clear} onClick={() => setUsed(v => ({ ...v, [tab]: noUse() }))}>지우기</button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
