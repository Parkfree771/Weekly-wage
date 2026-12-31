'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import Image from 'next/image';
import type { GearGrade, MaterialReward, RaidGear, RaidTableEntry } from '@/data/rewardTable';
import { ICON } from '@/components/growth/growthData';
import { PriceProvider, usePriceData } from '@/contexts/PriceContext';
import { GOLD_BY_DIFFICULTY, GOLD_RAID_SLOTS, POWER_BRACKETS, RAID_ENTRIES, RAID_GROUPS, pickByPower, raidGold, sumGold } from '@/lib/raid-gold';
// 모양은 성장 페이지(components/refining/GrowthBoard.module.css)와 같은 틀 — 회색 바탕 위 흰 판, 가는 구분선
import { GOLD_CHAR_MAX } from '@/lib/gold-chars';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import styles from './raid-gold.module.css';

// 재료 아이콘 (패키지 효율과 동일한 최신 아이콘 사용)
const MATERIAL_ICONS: Record<string, string> = {
  '생명의 파괴석': '/growth/life_destruction.png',
  '생명의 수호석': '/growth/life_guardian.png',
  '고대 무기 조율석': '/growth/tune_weapon.png',
  '고대 방어구 조율석': '/growth/tune_blue.png',
  '고대 보구 조율석': '/growth/tune_purple.png',
  '고대 장신구 조율석': '/growth/tune_acc.png',
  '운명의 파괴석': '/destruction-stone.webp',
  '운명의 수호석': '/guardian-stone.webp',
  '운명의 돌파석': '/breakthrough-stone.webp',
  '운명의 파편': '/fate-fragment.webp',
  '운명의 파괴석 결정': '/destruction-stone-crystal.webp',
  '운명의 수호석 결정': '/guardian-stone-crystal.webp',
  '위대한 운명의 돌파석': '/breakthrough-stone-crystal.webp',
  '은총의 파편': '/dmschddmlvkvus.webp',
  '코어': '/cores/cerka-core.webp',
  '고통의 가시': '/pulsating-thorn.webp',
  '사령의 잔영': '/wangap-promo-wraith-echo.webp',
  '죽음의 손': '/wangap-promo-hand-of-death.webp',
};

type CheckType = 'basic' | 'more';
type Mode = '파티' | '동료';
const MODES: Mode[] = ['파티', '동료'];

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
// 골드 캐릭터 6명 밖의 캐릭터 — 골드는 받지만 전부 귀속이다
type GoldSplit = { free: number; bound: number; total: number };
const allBound = (g: GoldSplit): GoldSplit => ({ free: 0, bound: g.total, total: g.total });
const signed = (n: number) => `${n >= 0 ? '+' : ''}${fmt(n)}`;
// 동료 모드 난이도('동료 마스터')는 같은 난이도로 묶고, 입장 모드는 따로 고른다
const baseDiff = (d: string) => d.replace(/^동료 /, '');
const modesOf = (entry: RaidTableEntry) => entry.mode.split('·') as Mode[];

// 난이도 색 — 사이트 공통(주간 레이드·익스트림: 노말 노랑 · 하드 주황 · 나메 보라)
const DIFF_COLORS: Record<string, string> = {
  '나이트메어': '#7e22ce',
  '마스터': '#dc2626',
  '하드': '#ea7a12',
  '노말': '#ca8a04',
};
const diffStyle = (diff: string) => ({ '--diff': DIFF_COLORS[diff] ?? 'var(--ink-2)' }) as CSSProperties;

// 난이도 배지 — 좁은 칸에 쓰는 짧은 이름. 뒤에 입장 모드(파티 · 동료)를 붙여 구분한다
const DIFF_SHORT: Record<string, string> = { '나이트메어': '나메', '마스터': '마스터', '하드': '하드', '노말': '노말' };
function RaidName({ entry, short = false }: { entry: RaidTableEntry; short?: boolean }) {
  const diff = baseDiff(entry.difficulty);
  return (
    <span className={styles.raidName}>
      <b>{short ? entry.group : entry.excelName}</b>
      <span className={styles.badge} style={diffStyle(diff)}>{DIFF_SHORT[diff] ?? diff}</span>
      <small className={entry.mode === '동료' ? styles.modeBuddy : ''}>{entry.mode}</small>
    </span>
  );
}

// 레이드에서 나오는 장비 — 종류마다 그림을 따로 쓴다(성장 페이지의 슬롯 그림). 장비 = 무기 · 방어구, 악세 = 목걸이 · 귀걸이 · 반지
const GEAR_ICONS: Record<RaidGear, { icon: string; name: string }[]> = {
  '장비': [{ icon: 'weapon', name: '무기' }, { icon: 'chest', name: '방어구' }],
  '악세': [{ icon: 'necklace', name: '목걸이' }, { icon: 'earring', name: '귀걸이' }, { icon: 'ring', name: '반지' }],
};
// 등급 색 — 글자(등급 이름)와 그림 칸 바탕. 바탕은 인게임 아이템 칸의 등급 바탕색(어두운 쪽 → 등급 색)
const GRADE_TEXT: Record<GearGrade, string> = { '희귀': '#2f8fe6', '영웅': '#a04ee6', '전설': '#e89a0c', '유물': '#e2591c', '고대': '#b8974a' };
const GRADE_BG: Record<GearGrade, [string, string]> = {
  '희귀': ['#10283c', '#1b6fb0'],
  '영웅': ['#2a1338', '#7a2bb0'],
  '전설': ['#3a2203', '#b06c06'],
  '유물': ['#3a1a08', '#b5480a'],
  '고대': ['#3d3325', '#a38c58'],
};
// 장비 보상 — 등급마다 한 묶음: 장비 그림 하나하나가 그 등급 바탕의 칸에 들어가고, 옆에 등급 이름. 묶음 사이는 ~
function GearReward({ gear, grades }: { gear: RaidGear[]; grades: GearGrade[] }) {
  const icons = gear.flatMap((kind) => GEAR_ICONS[kind]);
  return (
    <span className={styles.gear} aria-label={`${gear.join(' + ')} · ${grades.join(' ~ ')}`}>
      {grades.map((grade, k) => (
        <span key={grade} className={styles.gearPart}>
          {k > 0 && <i>~</i>}
          {icons.map((g) => (
            <span key={g.icon} className={styles.gearTile} style={{ background: `linear-gradient(135deg, ${GRADE_BG[grade][0]}, ${GRADE_BG[grade][1]})` }} title={`${grade} ${g.name}`}>
              <Image src={ICON(g.icon)} alt={g.name} width={34} height={34} unoptimized />
            </span>
          ))}
          <b style={{ color: GRADE_TEXT[grade] }}>{grade}</b>
        </span>
      ))}
    </span>
  );
}

// 원정대 검색 결과 한 줄 (app/api/lostark?expeditionPower=1)
type PowerChar = { name: string; server: string; className: string; itemLevel: number; combatPower: number | null };

// 검색 전에 보여 주는 예시 원정대 — 직업 · 아이템 레벨 · 전투력은 운영자 원정대의 2026-12-31 실제 값, 이름만 예시로 바꿨다.
// 순서는 검색 결과와 같은 아이템 레벨 높은 순. 7번째부터는 전액 귀속으로 계산된다. 검색하면 그 사람 원정대로 바뀐다.
const SAMPLE_CHARS: PowerChar[] = [
  { name: '예시 캐릭터 1', server: '', className: '슬레이어', itemLevel: 1806.25, combatPower: 10405.8 },
  { name: '예시 캐릭터 2', server: '', className: '인파이터', itemLevel: 1757.19, combatPower: 4558.34 },
  { name: '예시 캐릭터 3', server: '', className: '슬레이어', itemLevel: 1755, combatPower: 5043.42 },
  { name: '예시 캐릭터 4', server: '', className: '가디언나이트', itemLevel: 1742.5, combatPower: 3999.62 },
  { name: '예시 캐릭터 5', server: '', className: '트레이서', itemLevel: 1739.69, combatPower: 4016.57 },
  { name: '예시 캐릭터 6', server: '', className: '소울이터', itemLevel: 1737.5, combatPower: 3889.14 },
  { name: '예시 캐릭터 7', server: '', className: '리퍼', itemLevel: 1735.31, combatPower: 3342.66 },
  { name: '예시 캐릭터 8', server: '', className: '발키리', itemLevel: 1730, combatPower: 3246.03 },
];

// 골드 코인 — 귀속은 주간 레이드와 같이 코인 색을 돌려 구분한다
function Gold({ children, bound = false, className = '' }: { children: ReactNode; bound?: boolean; className?: string }) {
  return (
    <span className={`${styles.gold} ${className}`}>
      <Image src="/gold.webp" alt="" width={20} height={18} className={bound ? styles.boundCoin : ''} unoptimized />
      {children}
    </span>
  );
}

// 합계 금액 앞에 붙는 골드 — 유통(노란 골드)과 귀속(귀속 골드 색)을 합친 값이라 두 골드를 겹쳐 보여 준다
function CoinPair() {
  return (
    <span className={styles.coinPair} aria-hidden="true">
      <Image src="/gold.webp" alt="" width={20} height={18} unoptimized />
      <Image src="/gold.webp" alt="" width={20} height={18} className={styles.boundCoin} unoptimized />
    </span>
  );
}

// 캐릭터 줄의 레이드 칸 — 누르면 아래로 목록이 열린다. 목록 줄마다 레이드 · 난이도 · 입장 모드와 총 골드
// extra = 닫힌 칸의 빈자리에 얹는 내용(더보기 스위치). 버튼 밖 요소라 눌러도 목록이 열리지 않는다
function PickMenu({ label, value, options, onChange, extra }: {
  label: string; value: string; options: RaidTableEntry[]; onChange: (name: string) => void; extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const entry = options.find((e) => e.name === value);
  const choose = (name: string) => { onChange(name); setOpen(false); };
  return (
    <div className={styles.pickBox} ref={box}>
      <button
        type="button"
        className={`${styles.pick} ${open ? styles.pickOpen : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
      >
        {entry ? <RaidName entry={entry} short /> : <span className={styles.pickNone}>선택 안 함</span>}
        {extra && <span className={styles.pickExtraGap} />}
        <i className={styles.pickCaret} />
      </button>
      {extra && <span className={styles.pickExtra}>{extra}</span>}
      {open && (
        <ul className={styles.menu} role="listbox">
          {options.map((e, k) => (
            <li key={e.name} className={k > 0 && options[k - 1].group !== e.group ? styles.menuSep : ''}>
              <button type="button" role="option" aria-selected={e.name === value} className={e.name === value ? styles.menuOn : ''} onClick={() => choose(e.name)}>
                <RaidName entry={e} short />
                <Gold>{fmt(raidGold(e).total)}</Gold>
              </button>
            </li>
          ))}
          <li className={styles.menuSep}>
            <button type="button" role="option" aria-selected={!entry} className={!entry ? styles.menuOn : ''} onClick={() => choose('')}>
              <span className={styles.pickNone}>선택 안 함</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

export default function RaidGoldPage() {
  return (
    <PriceProvider>
      <RaidGoldInner />
    </PriceProvider>
  );
}

function RaidGoldInner() {
  const { unitPrices, graceUnitPrice, thornUnitPrice, wraithEchoUnitPrice, handOfDeathUnitPrice, loading } = usePriceData();

  // 고른 레이드 · 난이도 · 입장 모드. 레이드를 바꿨을 때 그 레이드에 없는 난이도 · 모드면 아래에서 가까운 값으로 맞춘다
  const [groupName, setGroupName] = useState(RAID_GROUPS[0].group);
  const [diffPick, setDiffPick] = useState('');
  const [modePick, setModePick] = useState<Mode>('파티');
  // 재료 체크 상태: raid × 구분(기본/더보기) × 관문 × 재료명 단위 (itemId 0인 재료가 여럿이라 itemName으로 구분)
  const [materialChecks, setMaterialChecks] = useState<Record<string, boolean>>({});

  // 시세 기준일 — SSR/클라이언트 불일치 방지 위해 마운트 후 표시
  const [priceDate, setPriceDate] = useState('');
  useEffect(() => {
    const d = new Date();
    setPriceDate(`${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`);
  }, []);

  // 원정대 검색 — 캐릭터마다 전투력으로 갈 수 있는 추천 레이드 2개와 골드
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [chars, setChars] = useState<PowerChar[] | null>(null);
  const search = async (e: FormEvent) => {
    e.preventDefault();
    const name = query.trim();
    if (!name || searching) return;
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch(`/api/lostark?characterName=${encodeURIComponent(name)}&expeditionPower=1`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data?.characters) || data.characters.length === 0) {
        setChars(null);
        setPickEdits({});
        setSearchError(data?.message || '캐릭터를 찾을 수 없습니다.');
      } else {
        setChars(data.characters);
        setPickEdits({});
        setGoldEdits({});
      }
    } catch {
      setChars(null);
      setPickEdits({});
      setSearchError('캐릭터 정보를 가져오지 못했습니다.');
    } finally {
      setSearching(false);
    }
  };
  // 캐릭터마다 고른 레이드(칸 2개). 안 건드린 캐릭터는 전투력 추천 그대로, 바꾸면 여기 담긴다 ('' = 안 감)
  const [pickEdits, setPickEdits] = useState<Record<string, string[]>>({});
  // 검색창 옆 파티 · 동료 — 누르면 모든 캐릭터의 레이드를 그 입장 모드 추천으로 맞춘다
  const [allMode, setAllMode] = useState<Mode>('파티');
  const applyAllMode = (m: Mode) => { setAllMode(m); setPickEdits({}); };
  // 더보기 — 기본은 안 한다. 검색창 옆 버튼은 전체를 한 번에, 레이드 칸의 체크는 그 레이드만 바꾼다 (키 = 캐릭터::칸 번호)
  const [allMore, setAllMore] = useState(false);
  const [moreEdits, setMoreEdits] = useState<Record<string, boolean>>({});
  // 골드 캐릭터 지정 — 이름 옆 골드를 눌러 바꾼다. 기본은 전투력 높은 순 6명, 노란 골드(유통 골드를 받는 캐릭터)는 최대 6명
  const [goldEdits, setGoldEdits] = useState<Record<string, boolean>>({});
  const defaultGold = new Set(
    [...(chars ?? SAMPLE_CHARS)].sort((a, b) => (b.combatPower ?? -1) - (a.combatPower ?? -1)).slice(0, GOLD_CHAR_MAX).map((c) => c.name),
  );
  const isGoldChar = (name: string) => goldEdits[name] ?? defaultGold.has(name);
  const goldCharCount = (chars ?? SAMPLE_CHARS).filter((c) => isGoldChar(c.name)).length;
  const toggleGoldChar = (name: string, cur: boolean) => {
    if (!cur && goldCharCount >= GOLD_CHAR_MAX) return; // 6명이 찼으면 더 못 켠다
    setGoldEdits((prev) => ({ ...prev, [name]: !cur }));
  };
  const charRows = (chars ?? SAMPLE_CHARS).map((c) => {
    const power = c.combatPower ?? -1;
    // 이 전투력으로 갈 수 있는 줄 전부 (파티 · 동료 모두)
    const open = RAID_ENTRIES.map((r) => r.entry).filter((e) => power >= (e.power ?? 0));
    const auto = pickByPower(power, allMode).map((e) => e.name);
    const slots = Array.from({ length: GOLD_RAID_SLOTS }, (_, i) => (pickEdits[c.name] ?? auto)[i] ?? '');
    const picks = slots.flatMap((name) => open.find((e) => e.name === name) ?? []);
    // 칸마다 더보기 여부와 비용(그 레이드의 관문별 더보기 골드 합). 레이드를 안 고른 칸은 해당 없음
    const slotMore = slots.map((name, i) => {
      const e = open.find((x) => x.name === name);
      const on = !!e && (moreEdits[`${c.name}::${i}`] ?? allMore);
      return { picked: !!e, on, cost: on && e ? e.gates.reduce((t, g) => t + g.moreGold, 0) : 0 };
    });
    const moreCost = slotMore.reduce((s, m) => s + m.cost, 0);
    // 원정대 모든 캐릭터가 골드를 받는다. 다만 골드 캐릭터 6명 밖은 전액 귀속
    const boundOnly = !isGoldChar(c.name);
    const gold = boundOnly ? allBound(sumGold(picks)) : sumGold(picks);
    return { ...c, open, slots, picks, gold, boundOnly, slotMore, moreCost };
  });
  const pickedMore = charRows.flatMap((r) => r.slotMore.filter((m) => m.picked));
  const everyMore = pickedMore.length > 0 && pickedMore.every((m) => m.on);
  const toggleAllMore = () => { setAllMore(!everyMore); setMoreEdits({}); };
  const toggleMore = (char: string, i: number, cur: boolean) => setMoreEdits((prev) => ({ ...prev, [`${char}::${i}`]: !cur }));
  const charMoreCost = charRows.reduce((t, r) => t + r.moreCost, 0);
  const setPick = (char: string, slots: string[], i: number, name: string) =>
    setPickEdits((prev) => ({ ...prev, [char]: slots.map((cur, k) => (k === i ? name : cur)) }));
  const charTotal = charRows.reduce(
    (t, r) => ({ free: t.free + r.gold.free, bound: t.bound + r.gold.bound, total: t.total + r.gold.total }),
    { free: 0, bound: 0, total: 0 },
  );

  const group = RAID_GROUPS.find((g) => g.group === groupName) ?? RAID_GROUPS[0];
  // 난이도는 낮은 것부터 (entries 는 입장 레벨 내림차순). 기본은 가장 높은 난이도
  const diffs = [...new Set(group.entries.map((e) => baseDiff(e.difficulty)))].reverse();
  const diff = diffs.includes(diffPick) ? diffPick : diffs[diffs.length - 1];
  const candidates = group.entries.filter((e) => baseDiff(e.difficulty) === diff);
  const modes = MODES.filter((m) => candidates.some((e) => modesOf(e).includes(m)));
  const mode = modes.includes(modePick) ? modePick : modes[0];
  const entry = candidates.find((e) => modesOf(e).includes(mode)) ?? candidates[0];

  // 은총의 파편·고통의 가시·사령의 잔영·죽음의 손은 거래소 미상장이지만 교환 상자
  // 구성품 시세로 환산한 값이 있다. 코어는 환산 기준이 없어 0으로 둔다.
  const convertedUnitPrices: Record<string, number> = {
    '은총의 파편': graceUnitPrice,
    '고통의 가시': thornUnitPrice,
    '사령의 잔영': wraithEchoUnitPrice,
    '죽음의 손': handOfDeathUnitPrice,
  };
  const unitPriceOf = (m: MaterialReward): number =>
    convertedUnitPrices[m.itemName] ?? (m.itemId !== 0 ? unitPrices[m.itemId] || 0 : 0);
  const isPriced = (m: MaterialReward) =>
    m.itemId !== 0 || convertedUnitPrices[m.itemName] !== undefined;

  const checkKey = (type: CheckType, gate: number, itemName: string) => `${entry.name}::${type}::${gate}::${itemName}`;
  const isMatChecked = (type: CheckType, gate: number, itemName: string) => materialChecks[checkKey(type, gate, itemName)] ?? true;
  const toggleMatCheck = (type: CheckType, gate: number, itemName: string) => {
    const key = checkKey(type, gate, itemName);
    setMaterialChecks((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  };
  // 재료 가치는 은총·가시·잔영·손 환산값 포함, 표에서 체크 해제한 재료 제외
  const checkedValue = (materials: MaterialReward[], type: CheckType, gate: number): number =>
    materials.reduce((sum, m) => (isMatChecked(type, gate, m.itemName) ? sum + unitPriceOf(m) * m.amount : sum), 0);

  const gold = raidGold(entry);
  const moreCost = entry.gates.reduce((s, g) => s + g.moreGold, 0);
  const moreValue = entry.gates.reduce((s, g) => s + checkedValue(g.more, 'more', g.gate), 0);
  const clearValue = entry.gates.reduce((s, g) => s + checkedValue(g.clear, 'basic', g.gate), 0);
  const moreProfit = moreValue - moreCost;
  const profitWord = (n: number) => (loading ? '손익' : n >= 0 ? '이득' : '손해');

  // 재료 표 (체크박스 + 단가/총가치 표)
  const renderMaterialTable = (materials: MaterialReward[], type: CheckType, gate: number) => (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>재료</th>
            <th>수량</th>
            <th className={styles.unitCol}>단가</th>
            <th>총가치</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((m) => {
            const untradable = !isPriced(m);
            const checked = isMatChecked(type, gate, m.itemName);
            const unitPrice = untradable ? 0 : unitPriceOf(m);
            const icon = MATERIAL_ICONS[m.itemName];
            return (
              <tr key={m.itemName} className={checked ? '' : styles.rowOff}>
                <td>
                  <label className={styles.mat}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={untradable}
                      onChange={() => toggleMatCheck(type, gate, m.itemName)}
                    />
                    {icon && <Image src={icon} alt="" width={24} height={24} unoptimized />}
                    <span>{m.itemName}</span>
                  </label>
                </td>
                <td>{fmt(m.amount)}</td>
                <td className={styles.unitCol}>{untradable ? '-' : loading ? '—' : unitPrice >= 1 ? unitPrice.toFixed(2) : unitPrice.toFixed(4)}</td>
                <td>{untradable ? '-' : loading ? '—' : fmt(unitPrice * m.amount)}</td>
              </tr>
            );
          })}
          {/* 장비 보상 — 이 레이드 · 난이도에서 나오는 장비 종류와 등급(값은 매기지 않는다) */}
          <tr className={styles.gearRow}>
            <td colSpan={4}>
              <span className={styles.gearLine}>
                <span className={styles.gearLabel}>장비 보상</span>
                <GearReward gear={entry.gear} grades={entry.gearGrade} />
              </span>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>재료 가치</td>
            <td className={styles.unitCol} />
            <td>{loading ? '—' : fmt(checkedValue(materials, type, gate))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>레이드 클골 정리</h1>

      {/* 원정대 검색 — 전투력으로 받는 주간 골드 */}
      <div className={styles.board}>
        <form className={styles.search} onSubmit={search}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="캐릭터명"
            aria-label="캐릭터명"
            maxLength={12}
          />
          <button type="submit" disabled={searching || !query.trim()}>{searching ? '검색 중' : '검색'}</button>
          <div className={styles.seg} role="group" aria-label="입장 모드 일괄 적용">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                className={`${styles.segBtn} ${m === allMode ? styles.segOn : ''}`}
                onClick={() => applyAllMode(m)}
                aria-pressed={m === allMode}
              >
                {m}
              </button>
            ))}
          </div>
          <div className={styles.seg}>
            <button
              type="button"
              className={`${styles.segBtn} ${everyMore ? styles.segOn : ''}`}
              onClick={toggleAllMore}
              aria-pressed={everyMore}
              aria-label="더보기 일괄 적용"
            >
              더보기
            </button>
          </div>
        </form>
        {searchError && <p className={styles.searchError}>{searchError}</p>}
        {/* 검색 전에는 예시 원정대, 검색하면 그 사람 원정대 */}
        {(
          <section className={`${styles.panel} ${styles.charsPanel}`}>
            <div className={styles.chars}>
              <div className={`${styles.charRow} ${styles.charHead}`}>
                <span>캐릭터</span>
                <span>레이드 1</span>
                <span>레이드 2</span>
                <span>합계</span>
              </div>
              {charRows.map((r) => (
                <div key={r.name} className={styles.charRow}>
                  {/* 캐릭터 칸 — 레이드 칸과 같은 줄 구성: 맨 위 골드(골드 캐릭터 지정) · 이름 · 직업 / 아래 줄 아이템 레벨 · 전투력 */}
                  <span className={styles.charCell}>
                    <span className={styles.charTop}>
                      <button
                        type="button"
                        className={styles.coinBtn}
                        onClick={() => toggleGoldChar(r.name, !r.boundOnly)}
                        disabled={r.boundOnly && goldCharCount >= GOLD_CHAR_MAX}
                        aria-pressed={!r.boundOnly}
                        aria-label={`${r.name} ${r.boundOnly ? '귀속 골드 캐릭터' : '골드 캐릭터'}`}
                      >
                        <Image src="/gold.webp" alt="" width={24} height={22} className={r.boundOnly ? styles.boundCoin : ''} unoptimized />
                      </button>
                      <span className={styles.charName}>
                        <b>{r.name}</b>
                        <small>{r.className}</small>
                      </span>
                    </span>
                    <span className={`${styles.raidGold} ${styles.charStats}`}>
                      <span><small>아이템 레벨</small><b>{r.itemLevel.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></span>
                      <span><small>전투력</small><b>{r.combatPower == null ? '-' : r.combatPower.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}</b></span>
                    </span>
                  </span>
                  {/* 레이드 칸 2개 — 고른 레이드와 그 레이드에서 받는 유통 · 귀속 골드 */}
                  {r.slots.map((name, i) => {
                      if (r.open.length === 0) return <span key={i} className={styles.charRaid}>{i === 0 && <small>갈 수 있는 레이드 없음</small>}</span>;
                      const entry = r.open.find((e) => e.name === name);
                      // 같은 레이드를 두 칸에 넣을 수 없다 — 다른 칸이 고른 레이드는 목록에서 뺀다
                      const taken = r.open.find((e) => e.name === r.slots[1 - i])?.group;
                      const g = entry ? (r.boundOnly ? allBound(raidGold(entry)) : raidGold(entry)) : null;
                      return (
                        <span key={i} className={styles.charRaid}>
                        <PickMenu
                          label={`${r.name} 레이드 ${i + 1}`}
                          value={name}
                          options={r.open.filter((e) => e.group !== taken)}
                          onChange={(next) => setPick(r.name, r.slots, i, next)}
                          extra={entry && (
                            <label className={styles.moreLine}>
                              <input type="checkbox" checked={r.slotMore[i].on} onChange={() => toggleMore(r.name, i, r.slotMore[i].on)} />
                              <i className={styles.switch} />
                              <small>더보기</small>
                            </label>
                          )}
                        />
                        {g && (
                          <span className={styles.raidGold}>
                            <span><small>유통</small><Gold>{fmt(g.free)}</Gold></span>
                            <span><small>귀속</small><Gold bound className={styles.bound}>{fmt(g.bound)}</Gold></span>
                            {/* 데스크톱 — 더보기를 켠 레이드만 비용 줄이 나온다 (스위치는 고르는 칸 안) */}
                            {r.slotMore[i].on && <span className={styles.moreCost}><small>더보기</small><Gold className={styles.loss}>-{fmt(r.slotMore[i].cost)}</Gold></span>}
                            {/* 모바일 — 귀속 아래 한 줄: 왼쪽 스위치, 오른쪽에 꺼짐 = '더보기' / 켜짐 = 비용 */}
                            <label className={`${styles.moreLine} ${styles.moreRow}`}>
                              <input type="checkbox" checked={r.slotMore[i].on} onChange={() => toggleMore(r.name, i, r.slotMore[i].on)} />
                              <i className={styles.switch} />
                              {r.slotMore[i].on ? <b className={styles.moreNum}>-{fmt(r.slotMore[i].cost)}</b> : <small>더보기</small>}
                            </label>
                          </span>
                        )}
                        </span>
                      );
                  })}
                  {/* 합계 칸 — 맨 위 합계는 레이드 고르는 칸과 같은 높이, 아래 줄은 레이드 칸의 유통 · 귀속 · 더보기 줄과 나란하다 */}
                  <span className={styles.charTotal}>
                    <span className={styles.charTotalSum}><small>합계</small><span className={styles.sumValue}><CoinPair /><b>{fmt(r.gold.total - r.moreCost)}</b></span></span>
                    <span className={styles.raidGold}>
                      <span><small>유통</small><Gold>{fmt(r.gold.free)}</Gold></span>
                      <span><small>귀속</small><Gold bound className={styles.bound}>{fmt(r.gold.bound)}</Gold></span>
                      {r.moreCost > 0 && <span><small>더보기</small><Gold className={styles.loss}>-{fmt(r.moreCost)}</Gold></span>}
                    </span>
                  </span>
                </div>
              ))}
              <div className={`${styles.charRow} ${styles.charSum}`}>
                <span className={styles.charName}><b>원정대 합계</b></span>
                <span />
                <span />
                <span className={styles.charTotal}>
                  <span className={styles.charTotalSum}><small>합계</small><span className={styles.sumValue}><CoinPair /><b>{fmt(charTotal.total - charMoreCost)}</b></span></span>
                  <span className={styles.raidGold}>
                    <span><small>유통</small><Gold>{fmt(charTotal.free)}</Gold></span>
                    <span><small>귀속</small><Gold bound className={styles.bound}>{fmt(charTotal.bound)}</Gold></span>
                    {charMoreCost > 0 && <span><small>더보기</small><Gold className={styles.loss}>-{fmt(charMoreCost)}</Gold></span>}
                  </span>
                </span>
              </div>
            </div>
          </section>
        )}

        {/* 두 표 — 전투력별 추천 레이드 | 난이도별 클리어 골드. 접어 둔다 */}
        <details className={styles.fold}>
        <summary>전투력별 추천 레이드 · 레이드 클리어 골드 표</summary>
        <div className={styles.tables}>
          <section className={styles.panel}>
            <h2 className={styles.blockTitle}>전투력별 추천 레이드 2개</h2>
            <p className={styles.blockSub}>거래가능 골드 우선, 같으면 총액 순</p>
            <div className={styles.recos}>
              {POWER_BRACKETS.map((b) => {
                const sum = sumGold(b.picks);
                return (
                  <div key={b.min} className={styles.reco}>
                    <b className={styles.recoPower}>{b.max == null ? `${fmt(b.min)} 이상` : `${fmt(b.min)}~${fmt(b.max)}`}</b>
                    {[0, 1].map((i) => {
                      const e = b.picks[i];
                      if (!e) return <span key={i} className={styles.recoPick} />;
                      const g = raidGold(e);
                      return (
                        <span key={i} className={styles.recoPick}>
                          <RaidName entry={e} short />
                          <small>총 {fmt(g.total)} (거래 {fmt(g.free)})</small>
                        </span>
                      );
                    })}
                    <span className={styles.recoSum}>
                      <small>총액 {fmt(sum.total)}</small>
                      <Gold>{fmt(sum.free)}</Gold>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className={styles.panel}>
            <h2 className={styles.blockTitle}>레이드 클리어 골드</h2>
            <p className={styles.blockSub}>전투력 높은 순 · 파티 모드 + 노말</p>
            {GOLD_BY_DIFFICULTY.map((sec) => (
              <div key={sec.difficulty} className={styles.tableWrap}>
                <table className={`${styles.table} ${styles.goldTable}`}>
                  <thead>
                    <tr>
                      <th style={diffStyle(sec.difficulty)}><b className={styles.diffHead}>{DIFF_SHORT[sec.difficulty]}</b></th>
                      <th>전투력</th>
                      <th>총액</th>
                      <th>거래가능</th>
                      <th>귀속</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sec.rows.map((e) => {
                      const g = raidGold(e);
                      return (
                        <tr key={e.name}>
                          <td><RaidName entry={e} /></td>
                          <td>{fmt(e.power ?? 0)}</td>
                          <td>{fmt(g.total)}</td>
                          <td><Gold>{fmt(g.free)}</Gold></td>
                          <td><Gold bound className={styles.bound}>{fmt(g.bound)}</Gold></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </section>
        </div>
        </details>
      </div>

      {/* 원정대 판과 레이드 상세 판 사이 얇은 띠 광고 — 데스크톱 728×90 · 모바일 320×100 (성장 페이지 midAd 와 같은 구성) */}
      <div className={styles.midAd}>
        <DesktopBannerAd wide />
        <div className="d-block d-lg-none">
          <AdBanner index={0} />
        </div>
      </div>

      <div className={styles.board}>
        {/* 고르는 줄 — 레이드 · 난이도 · 입장 모드 */}
        <div className={styles.top}>
          <div className={styles.seg}>
            {RAID_GROUPS.map((g) => (
              <button
                key={g.group}
                type="button"
                className={`${styles.segBtn} ${g.group === group.group ? styles.segOn : ''}`}
                onClick={() => setGroupName(g.group)}
                aria-pressed={g.group === group.group}
              >
                {g.entries[0].excelName}
              </button>
            ))}
          </div>
          <div className={styles.seg}>
            {diffs.map((d) => (
              <button
                key={d}
                type="button"
                className={`${styles.segBtn} ${d === diff ? styles.segOn : ''}`}
                style={diffStyle(d)}
                onClick={() => setDiffPick(d)}
                aria-pressed={d === diff}
              >
                <i className={styles.dot} />
                {d}
              </button>
            ))}
          </div>
          <div className={styles.seg}>
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                className={`${styles.segBtn} ${m === mode ? styles.segOn : ''}`}
                disabled={!modes.includes(m)}
                onClick={() => setModePick(m)}
                aria-pressed={m === mode}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.body}>
          {/* 왼쪽 — 고른 레이드 카드와 합계 */}
          <aside className={styles.card}>
            <div className={styles.cardImg}>
              <Image src={group.image} alt={entry.excelName} fill sizes="360px" className={styles.cardPhoto} unoptimized />
              <span className={styles.cardShade} />
              <span className={styles.cardTitle}>
                <b>{entry.excelName}</b>
                <span>{diff} · {mode} · 전투력 {fmt(entry.power ?? 0)}</span>
              </span>
            </div>
            <dl className={styles.sum}>
              <div>
                <dt>유통 골드</dt>
                <dd><Gold>{fmt(gold.free)}</Gold></dd>
              </div>
              <div>
                <dt>귀속 골드</dt>
                <dd><Gold bound className={styles.bound}>{fmt(gold.bound)}</Gold></dd>
              </div>
              <div>
                <dt>기본 재료 가치</dt>
                <dd>{loading ? '—' : `+${fmt(clearValue)}`}</dd>
              </div>
              <div>
                <dt>더보기 {profitWord(moreProfit)}</dt>
                <dd className={moreProfit >= 0 ? styles.profit : styles.loss}>{loading ? '—' : signed(moreProfit)}</dd>
              </div>
              <div className={styles.sumTotal}>
                <dt>총 가치</dt>
                <dd><Gold>{loading ? '—' : fmt(gold.total + clearValue + moreProfit)}</Gold></dd>
              </div>
            </dl>
          </aside>

          {/* 오른쪽 — 관문별 보상 표 */}
          <section className={`${styles.panel} ${styles.gatePanel}`}>
            {/* 관문마다 한 줄 — 왼쪽 기본 클리어 | 오른쪽 더보기 */}
            <div className={styles.gatesHead}>
              <h2 className={styles.blockTitle}>기본 클리어 보상</h2>
              <h2 className={styles.blockTitle}>더보기 보상</h2>
            </div>
            <div className={styles.gates}>
              {entry.gates.flatMap((g) => {
                const profit = checkedValue(g.more, 'more', g.gate) - g.moreGold;
                return [
                  <div key={`basic-${g.gate}`} className={styles.gate}>
                    <div className={styles.gateHead}>
                      <b>{g.gate}관문</b>
                      <span className={styles.gateMoney}>
                        <span>유통</span><Gold>{fmt(g.gold - g.boundGold)}</Gold>
                        <span>귀속</span><Gold bound className={styles.bound}>{fmt(g.boundGold)}</Gold>
                      </span>
                    </div>
                    {renderMaterialTable(g.clear, 'basic', g.gate)}
                  </div>,
                  <div key={`more-${g.gate}`} className={styles.gate}>
                    <div className={styles.gateHead}>
                      <b>{g.gate}관문 더보기</b>
                      <span className={styles.gateMoney}>
                        <span>비용</span><Gold className={styles.loss}>-{fmt(g.moreGold)}</Gold>
                      </span>
                    </div>
                    {renderMaterialTable(g.more, 'more', g.gate)}
                    <div className={styles.gateFoot}>
                      <span>더보기 {profitWord(profit)}</span>
                      <Gold className={profit >= 0 ? styles.profit : styles.loss}>{loading ? '…' : signed(profit)}</Gold>
                    </div>
                  </div>,
                ];
              })}
            </div>
          </section>
        </div>
      </div>

      <p className={styles.note}>
        {priceDate && `${priceDate} 평균 거래가 | `}조율석은 시세가 없어 재료 가치에서 뺍니다
      </p>
    </div>
  );
}
