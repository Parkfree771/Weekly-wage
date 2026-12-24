'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import type { MaterialReward, RaidTableEntry } from '@/data/rewardTable';
import { PriceProvider, usePriceData } from '@/contexts/PriceContext';
import { RAID_GROUPS, raidGold } from '@/lib/raid-gold';
// 모양은 성장 페이지(components/refining/GrowthBoard.module.css)와 같은 틀 — 회색 바탕 위 흰 판, 가는 구분선
import styles from './raid-gold.module.css';

// 재료 아이콘 (패키지 효율과 동일한 최신 아이콘 사용)
const MATERIAL_ICONS: Record<string, string> = {
  '생명의 파괴석': '/growth/life_destruction.png',
  '생명의 수호석': '/growth/life_guardian.png',
  '운명의 성장 주화': '/destiny-growth-coin.png',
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

// 골드 코인 — 귀속은 주간 레이드와 같이 코인 색을 돌려 구분한다
function Gold({ children, bound = false, className = '' }: { children: ReactNode; bound?: boolean; className?: string }) {
  return (
    <span className={`${styles.gold} ${className}`}>
      <Image src="/gold.webp" alt="" width={20} height={18} className={bound ? styles.boundCoin : ''} unoptimized />
      {children}
    </span>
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
            <th>단가</th>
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
                <td>{untradable ? '-' : loading ? '—' : unitPrice >= 1 ? unitPrice.toFixed(2) : unitPrice.toFixed(4)}</td>
                <td>{untradable ? '-' : loading ? '—' : fmt(unitPrice * m.amount)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>재료 가치</td>
            <td>{loading ? '—' : fmt(checkedValue(materials, type, gate))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>레이드 클골 정리</h1>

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
                <span>{diff} · {mode} · Lv. {entry.level}</span>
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
          <section className={styles.panel}>
            <h2 className={styles.blockTitle}>기본 클리어 보상</h2>
            <div className={styles.gates}>
              {entry.gates.map((g) => (
                <div key={`basic-${g.gate}`} className={styles.gate}>
                  <div className={styles.gateHead}>
                    <b>{g.gate}관문</b>
                    <span className={styles.gateMoney}>
                      <span>유통</span><Gold>{fmt(g.gold - g.boundGold)}</Gold>
                      <span>귀속</span><Gold bound className={styles.bound}>{fmt(g.boundGold)}</Gold>
                    </span>
                  </div>
                  {renderMaterialTable(g.clear, 'basic', g.gate)}
                </div>
              ))}
            </div>

            <h2 className={styles.blockTitle}>더보기 보상</h2>
            <div className={styles.gates}>
              {entry.gates.map((g) => {
                const profit = checkedValue(g.more, 'more', g.gate) - g.moreGold;
                return (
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
                  </div>
                );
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
