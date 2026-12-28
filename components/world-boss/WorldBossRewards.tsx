'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { calcEngravingExpectedValue } from '@/lib/hell-reward-calc';
import { gemGold, gemSize, gemUnit, mergeGems } from '@/lib/radiance-gem';
import { WORLD_BOSS_TIERS as TIERS, WORLD_BOSS_RANKS as RANKS } from '@/data/part2-weekly-rewards';
import g from '@/components/guardian-frontier/GuardianFrontier.module.css';
import styles from './WorldBoss.module.css';

// 월드보스 보상 계산 — 전투력 단계와 팀 순위를 고르면 내 보상 · 골드 가치 · 광휘의 보석 환산이 나온다.
// 시세는 서버(ISR)가 미리 읽은 값(initialPrices)으로 먼저 그리고, 브라우저에서 최신 값을 한 번 더 받아 바꿔 끼운다
// (지옥 보상 계산기와 같은 방식).

const DEFAULT_TIER = 7; // 전투력 9,600+

// 거래소 종목 — 값은 낱개 기준(지옥 보상 계산기와 같은 종목)
const PRICE_ID = { destruction: '66420011', guardian: '66420012', coreRelic: '66420003', coreAcc: '66420001' };
type Row = { key: string; name: string; icon: string; qty: number; unit: number; gold: number; sub: string };

function rowsOf(tier: number[], mult: number, prices: Record<string, number>): Row[] {
  const [, , gem, destruction, guardian, coreRelic, coreAcc] = tier;
  const gemInfo = gemUnit(prices);
  const mat = (key: string, name: string, icon: string, base: number, id: string): Row => {
    const unit = prices[id] || 0;
    return { key, name, icon, qty: base * mult, unit, gold: base * mult * unit, sub: '' };
  };
  const engraving = calcEngravingExpectedValue(prices);
  return [
    {
      key: 'gem', name: '1레벨 광휘의 보석', icon: '/gem-radiance-7.png', qty: gem * mult,
      unit: gemInfo.unit, gold: gemGold(gem * mult, prices), sub: `${gemInfo.level}레벨 시세 ÷ ${gemSize(gemInfo.level).toLocaleString('ko-KR')}`,
    },
    mat('destruction', '생명의 파괴석', '/growth/life_destruction.png', destruction, PRICE_ID.destruction),
    mat('guardian', '생명의 수호석', '/growth/life_guardian.png', guardian, PRICE_ID.guardian),
    mat('coreRelic', '보구 마력핵', '/growth/core_relic.png', coreRelic, PRICE_ID.coreRelic),
    mat('coreAcc', '장신구 마력핵', '/growth/core_acc.png', coreAcc, PRICE_ID.coreAcc),
    { key: 'engraving', name: '유물 각인서', icon: '/engraving2.webp', qty: mult, unit: engraving, gold: mult * engraving, sub: '43종 중 1종 · 평균 기댓값' },
  ];
}

const totalOf = (tier: number[], mult: number, prices: Record<string, number>) =>
  rowsOf(tier, mult, prices).reduce((sum, r) => sum + r.gold, 0);

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
const fmtUnit = (n: number) => (n >= 100 ? fmt(n) : n.toLocaleString('ko-KR', { maximumFractionDigits: 1 }));

function Gold({ value, ready, className = '' }: { value: number; ready: boolean; className?: string }) {
  return (
    <span className={`${styles.gold} ${className}`}>
      <Image src="/gold.webp" alt="" width={20} height={18} unoptimized />
      {ready ? fmt(value) : '—'}
    </span>
  );
}

export default function WorldBossRewards({ initialPrices }: { initialPrices?: Record<string, number> }) {
  const [tierNo, setTierNo] = useState(DEFAULT_TIER);
  const [mult, setMult] = useState(1);
  const [prices, setPrices] = useState<Record<string, number>>(initialPrices ?? {});

  useEffect(() => {
    fetchLatestPrices().then((latest) => setPrices(latest)).catch(() => {});
  }, []);

  const ready = Object.keys(prices).length > 0;
  const tier = TIERS.find((t) => t[0] === tierNo) ?? TIERS[DEFAULT_TIER - 1];
  const rows = rowsOf(tier, mult, prices);
  const total = rows.reduce((sum, r) => sum + r.gold, 0);
  // 4레벨 미만 자투리는 적지 않는다
  const gemParts = mergeGems(rows[0].qty).filter((p) => p.level >= 4);

  return (
    <>
      <section className={g.panel}>
        <div className={g.panelHead}>
          <h2>내 월드보스 보상</h2>
          <span>전투력 단계와 팀 순위를 고르세요</span>
        </div>

        {/* 전투력 단계 — 내 전투력이 들어가는 칸 하나를 고른다 */}
        <div className={styles.pickLabel}>내 전투력</div>
        <div className={styles.tiers} role="radiogroup" aria-label="전투력 단계">
          {TIERS.map(([no, power]) => (
            <button
              key={no}
              type="button"
              role="radio"
              aria-checked={no === tierNo}
              className={`${styles.tierBtn} ${no === tierNo ? styles.on : ''}`}
              onClick={() => setTierNo(no)}
            >
              <b>{fmt(power)}+</b>
              <span>{no}단계</span>
            </button>
          ))}
        </div>

        {/* 팀 순위 — 칸마다 배수와 그때의 골드 가치 합계가 같이 보여, 고르기 전에 세 경우를 견줄 수 있다 */}
        <div className={styles.pickLabel}>팀 순위</div>
        <div className={styles.ranks} role="radiogroup" aria-label="팀 순위">
          {RANKS.map((r) => (
            <button
              key={r.mult}
              type="button"
              role="radio"
              aria-checked={r.mult === mult}
              className={`${styles.rankBtn} ${r.mult === mult ? styles.on : ''}`}
              onClick={() => setMult(r.mult)}
            >
              <span className={styles.rankTop}>
                <span className={styles.rankName}>{r.label}</span>
                {r.mult > 1 && <b className={styles.mult}>×{r.mult}</b>}
              </span>
              <span className={styles.rankDesc}>{r.desc}</span>
              <Gold value={totalOf(tier, r.mult, prices)} ready={ready} className={styles.rankGold} />
            </button>
          ))}
        </div>

        {/* 고른 단계 · 순위의 보상 — 합계가 먼저, 그 아래 항목마다 수량과 골드 가치 */}
        <div className={styles.result}>
          <div className={styles.resultHead}>
            <div className={styles.resultTitle}>
              <b>{tier[0]}단계</b>
              <span>전투력 {fmt(tier[1])}+</span>
              {mult > 1 && <b className={styles.mult}>×{mult}</b>}
            </div>
            <div className={styles.resultTotal}>
              <span>합계</span>
              <Gold value={total} ready={ready} className={styles.totalGold} />
            </div>
          </div>

          {/* 목록 머리 — 아래 줄들과 같은 열 자리에 선다 */}
          <div className={`${styles.row} ${styles.rowsHead}`} aria-hidden="true">
            <span className={styles.headName}>보상</span>
            <span className={styles.rowQty}>수량</span>
            <span className={styles.rowGold}>골드 가치</span>
          </div>
          <ul className={styles.rows}>
            {rows.map((r) => (
              <li key={r.key} className={styles.row}>
                <Image className={styles.rowIcon} src={r.icon} alt="" width={44} height={44} />
                <div className={styles.rowText}>
                  <span className={styles.rowName}>{r.name}</span>
                  <span className={styles.rowSub}>
                    {ready ? `개당 ${fmtUnit(r.unit)} G` : '시세 불러오는 중'}{r.sub ? ` · ${r.sub}` : ''}
                  </span>
                </div>
                {/* 광휘의 보석 — 합쳤을 때 몇 레벨 몇 개인지, 수량 바로 왼쪽에 같은 줄로 */}
                {r.key === 'gem' && gemParts.length > 0 && (
                  <span className={styles.merge}>{gemParts.map((p) => `${p.level}레벨 ${p.count}개`).join(' · ')}</span>
                )}
                <b className={styles.rowQty}>{fmt(r.qty)}</b>
                <Gold value={r.gold} ready={ready} className={styles.rowGold} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 전체 표 — 고른 팀 순위의 배수로 모든 단계를 한 번에. 고른 단계 줄을 칠하고, 줄을 누르면 그 단계로 바뀐다 */}
      <section className={g.panel}>
        <div className={g.panelHead}>
          <h2>월드보스 전투력별 보상 전체</h2>
          <span>{RANKS.find((r) => r.mult === mult)?.label}{mult > 1 ? ` ×${mult}` : ''}</span>
        </div>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.tierCol}>전투력 단계</th>
                {rows.map((r) => (
                  <th key={r.key}>
                    <span className={styles.matHead}>
                      <Image src={r.icon} alt="" width={30} height={30} />
                      {r.name}
                    </span>
                  </th>
                ))}
                <th>골드 가치</th>
              </tr>
            </thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t[0]} className={t[0] === tierNo ? styles.rowOn : undefined} onClick={() => setTierNo(t[0])}>
                  <th scope="row" className={styles.tierCol}>
                    <span className={styles.tierNo}><b>{t[0]}</b>단계</span>
                    <span className={styles.power}>{fmt(t[1])}+</span>
                  </th>
                  {rowsOf(t, mult, prices).map((r) => (
                    <td key={r.key}>{fmt(r.qty)}</td>
                  ))}
                  <td><Gold value={totalOf(t, mult, prices)} ready={ready} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
