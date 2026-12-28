'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { gemGold, gemSize, gemUnit, mergeGems } from '@/lib/radiance-gem';
import { getHeroGemMaxPrice } from '@/lib/hell-reward-calc';
import { tuneStoneValue } from '@/lib/tune-stone-value';
import {
  FRONTIER_WEEKLY as WEEKLY, FRONTIER_FIRST as STAGES, type Part2Grade as Grade, type FrontierFirstReward as Reward,
  DESTRUCTION, GUARDIAN, TUNE_WEAPON, TUNE_ARMOR, TUNE_RELIC, TUNE_ACC, CORE_RELIC, CORE_ACC,
} from '@/data/part2-weekly-rewards';
import w from '@/components/world-boss/WorldBoss.module.css';
import styles from './GuardianFrontier.module.css';

// 가디언 프론티어 단계별 보상 — 주간 보상 | 최초 완료 보상.
// 주간 보상은 월드보스와 같은 틀: 완료한 단계와 재료 택1을 고르면 내 보상 · 골드 가치 · 광휘의 보석 환산이 나온다
// (고르는 칸 · 목록 줄 · 골드 모양은 월드보스 모듈 w 를 그대로 쓴다).
// 시세는 서버(ISR)가 미리 읽은 값(initialPrices)으로 먼저 그리고, 브라우저에서 최신 값을 한 번 더 받아 바꿔 끼운다.

// ─── 최초 완료 보상 ─── 표는 data/part2-weekly-rewards.ts(숙제 체크와 같은 원본)

// 가디언 1종 합계 — 골드 · 실링 · 재련 재료 · 조율석 · 마력핵 · 동료 재료 · 각인 · 젬 순
const TOTAL_ORDER = [
  '귀속 골드', '실링', '생명의 파괴석', '생명의 수호석', '루멘테르 융화 재료',
  '고대 무기 조율석', '고대 방어구 조율석', '보구 마력핵', '장신구 마력핵',
  '성장의 비약', '영웅 각성의 비약', '전설 각성의 비약', '각인 비법서',
  '영웅 젬 선택 상자', '고정형 영웅 젬 선택 상자',
];
const orderOf = (name: string) => { const i = TOTAL_ORDER.indexOf(name); return i < 0 ? TOTAL_ORDER.length : i; };
// 1 ~ upTo 단계의 재료별 합계
function totalsUpTo(upTo: number): Reward[] {
  const totals: Reward[] = [];
  for (const s of STAGES) {
    if (s.stage > upTo) break;
    for (const r of s.rewards) {
      const hit = totals.find((t) => t.name === r.name);
      if (hit) hit.qty += r.qty;
      else totals.push({ ...r });
    }
  }
  return totals.sort((a, b) => orderOf(a.name) - orderOf(b.name));
}

// 최초 완료 보상의 개당 값 — 값을 매길 근거가 있는 것만. 없으면 null(골드 자리에 – 로 적는다)
//   귀속 골드 = 액면 / 파괴석 · 수호석 · 마력핵 · 융화 재료 = 거래소 시세 / 조율석 = 교환 환산가 / 영웅 젬 선택 상자 = 가장 비싼 영웅 젬 시세
//   실링 · 비약 · 각인 비법서 · 고정형 영웅 젬 선택 상자는 매기지 않는다
const FIRST_PRICE_ID: Record<string, string> = {
  '생명의 파괴석': '66420011', '생명의 수호석': '66420012', '보구 마력핵': '66420003', '장신구 마력핵': '66420001', '루멘테르 융화 재료': '66420015',
};
function firstUnit(name: string, prices: Record<string, number>): number | null {
  if (name === '귀속 골드') return 1;
  if (FIRST_PRICE_ID[name]) return prices[FIRST_PRICE_ID[name]] || 0;
  if (name.endsWith('조율석')) return tuneStoneValue(name, prices);
  if (name === '영웅 젬 선택 상자') return getHeroGemMaxPrice(prices);
  return null;
}
const firstGold = (rewards: Reward[], prices: Record<string, number>) =>
  rewards.reduce((sum, r) => sum + r.qty * (firstUnit(r.name, prices) ?? 0), 0);

// ─── 주간 보상 ─── 표는 data/part2-weekly-rewards.ts(숙제 체크와 같은 원본)
const DEFAULT_STAGE = 10;

// 등급 색 — 글자(등급 이름)와 장비 그림 칸 바탕. 바탕은 인게임 아이템 칸의 등급 바탕색(어두운 쪽 → 등급 색). 레이드 클골 정리와 같은 값
const GRADE_TEXT: Record<Grade, string> = { '희귀': '#2f8fe6', '영웅': '#a04ee6', '전설': '#e89a0c', '유물': '#e2591c', '고대': '#b8974a' };
const GRADE_BG: Record<Grade, [string, string]> = {
  '희귀': ['#10283c', '#1b6fb0'],
  '영웅': ['#2a1338', '#7a2bb0'],
  '전설': ['#3a2203', '#b06c06'],
  '유물': ['#3a1a08', '#b5480a'],
  '고대': ['#3d3325', '#a38c58'],
};
// 장비 · 장신구 중 1개 — 나올 수 있는 종류를 그림으로 늘어놓는다(성장 페이지의 슬롯 그림)
const GEAR_PIECES = [
  { icon: '/growth/weapon.png', name: '무기' },
  { icon: '/growth/chest.png', name: '방어구' },
  { icon: '/growth/necklace.png', name: '목걸이' },
  { icon: '/growth/earring.png', name: '귀걸이' },
  { icon: '/growth/ring.png', name: '반지' },
];

// 재료 택1 — 묶음 둘 중 하나. 거래소 종목은 낱개 값, 조율석은 거래소에 없어 교환 환산가(파괴석 · 수호석 1,000개 값)
type Mat = { name: string; icon: string; priceId?: string; tune?: boolean };
const PICKS: { key: 'gear' | 'acc'; label: string; desc: string; from: number; mats: Mat[] }[] = [
  {
    key: 'gear', label: '장비 재료', desc: '파괴석 · 수호석 · 무기 · 방어구 조율석', from: 4,
    mats: [{ ...DESTRUCTION, priceId: '66420011' }, { ...GUARDIAN, priceId: '66420012' }, { ...TUNE_WEAPON, tune: true }, { ...TUNE_ARMOR, tune: true }],
  },
  {
    key: 'acc', label: '장신구 재료', desc: '마력핵 · 보구 · 장신구 조율석', from: 8,
    mats: [{ ...CORE_RELIC, priceId: '66420003' }, { ...CORE_ACC, priceId: '66420001' }, { ...TUNE_RELIC, tune: true }, { ...TUNE_ACC, tune: true }],
  },
];

type Row = { key: string; name: string; icon: string; qty: number; unit: number; gold: number; sub: string };

function pickRows(row: (typeof WEEKLY)[number], pick: (typeof PICKS)[number], prices: Record<string, number>): Row[] {
  return pick.mats
    .map((m, i): Row => {
      const qty = row[pick.from + i] as number;
      const unit = m.tune ? tuneStoneValue(m.name, prices) : prices[m.priceId ?? ''] || 0;
      return { key: m.name, name: m.name, icon: m.icon, qty, unit, gold: qty * unit, sub: m.tune ? '교환 환산가' : '' };
    })
    .filter((r) => r.qty > 0);
}
const sumGold = (rows: Row[]) => rows.reduce((sum, r) => sum + r.gold, 0);

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
const fmtUnit = (n: number) => (n >= 100 ? fmt(n) : n.toLocaleString('ko-KR', { maximumFractionDigits: 1 }));

function Gold({ value, ready, className = '' }: { value: number; ready: boolean; className?: string }) {
  return (
    <span className={`${w.gold} ${className}`}>
      <Image src="/gold.webp" alt="" width={20} height={18} unoptimized />
      {ready ? fmt(value) : '—'}
    </span>
  );
}

export default function GuardianFrontierRewards({ initialPrices }: { initialPrices?: Record<string, number> }) {
  const [tab, setTab] = useState<'weekly' | 'first'>('weekly');
  const [stageNo, setStageNo] = useState(DEFAULT_STAGE);
  // 재료 택1 — 고르기 전에는 값이 더 큰 묶음을 보여 준다
  const [pickKey, setPickKey] = useState<'gear' | 'acc' | null>(null);
  // 최초 완료 보상 — 어디까지 완료했는지(합계 기준). 기본은 끝까지
  const [firstNo, setFirstNo] = useState(STAGES.length);
  const [prices, setPrices] = useState<Record<string, number>>(initialPrices ?? {});

  useEffect(() => {
    fetchLatestPrices().then((latest) => setPrices(latest)).catch(() => {});
  }, []);

  const ready = Object.keys(prices).length > 0;
  const row = WEEKLY.find((r) => r[0] === stageNo) ?? WEEKLY[DEFAULT_STAGE - 1];
  const [, gem, grade, level] = row;
  const pickGold = PICKS.map((p) => sumGold(pickRows(row, p, prices)));
  const bestKey = pickGold[1] > pickGold[0] ? 'acc' : 'gear';
  const pick = PICKS.find((p) => p.key === (pickKey ?? bestKey)) ?? PICKS[0];
  const matRows = pickRows(row, pick, prices);
  const gemInfo = gemUnit(prices);
  const gemValue = gemGold(gem, prices);
  const gemParts = mergeGems(gem).filter((p) => p.level >= 4); // 4레벨 미만 자투리는 적지 않는다
  const total = gemValue + sumGold(matRows);
  const firstTotals = totalsUpTo(firstNo);
  const gradeBg = { background: `linear-gradient(135deg, ${GRADE_BG[grade][0]}, ${GRADE_BG[grade][1]})` } as CSSProperties;

  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <h2>가디언 프론티어 단계별 보상</h2>
        <span>1 ~ {WEEKLY.length}단계</span>
      </div>
      <div className={styles.tabs} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'weekly'} className={`${styles.tab} ${tab === 'weekly' ? styles.tabOn : ''}`} onClick={() => setTab('weekly')}>주간 보상</button>
        <button type="button" role="tab" aria-selected={tab === 'first'} className={`${styles.tab} ${tab === 'first' ? styles.tabOn : ''}`} onClick={() => setTab('first')}>최초 완료 보상</button>
      </div>

      {/* 주간 보상 — 완료한 단계와 재료 택1을 고르면 내 보상이 나온다 */}
      <div hidden={tab !== 'weekly'}>
        <p className={styles.paneNote}>이번 주 완료한 가장 높은 단계 하나, 정기 점검 때 우편 지급</p>

        <div className={w.pickLabel}>완료한 단계</div>
        <div className={styles.stagePick} role="radiogroup" aria-label="완료한 단계">
          {WEEKLY.map(([no]) => (
            <button
              key={no}
              type="button"
              role="radio"
              aria-checked={no === stageNo}
              className={`${w.tierBtn} ${no === stageNo ? w.on : ''}`}
              onClick={() => setStageNo(no)}
            >
              <b>{no}</b>
              <span>단계</span>
            </button>
          ))}
        </div>

        {/* 재료 택1 — 칸마다 그 묶음의 골드 가치가 같이 보여, 고르기 전에 둘을 견줄 수 있다 */}
        <div className={w.pickLabel}>재료 택1</div>
        <div className={styles.picks} role="radiogroup" aria-label="재료 택1">
          {PICKS.map((p, i) => (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={p.key === pick.key}
              className={`${w.rankBtn} ${p.key === pick.key ? w.on : ''}`}
              onClick={() => setPickKey(p.key)}
            >
              <span className={w.rankName}>{p.label}</span>
              <span className={w.rankDesc}>{p.desc}</span>
              <Gold value={pickGold[i]} ready={ready} className={w.rankGold} />
            </button>
          ))}
        </div>

        <div className={w.result}>
          <div className={w.resultHead}>
            <div className={w.resultTitle}>
              <b>{stageNo}단계</b>
              <span>주간 보상</span>
            </div>
            <div className={w.resultTotal}>
              <span>합계</span>
              <Gold value={total} ready={ready} className={w.totalGold} />
            </div>
          </div>

          {/* 목록 머리 — 아래 줄들과 같은 열 자리에 선다 */}
          <div className={`${w.row} ${w.rowsHead}`} aria-hidden="true">
            <span className={w.headName}>보상</span>
            <span className={w.rowQty}>수량</span>
            <span className={w.rowGold}>골드 가치</span>
          </div>
          <ul className={w.rows}>
            {/* 광휘의 보석 — 합쳤을 때 몇 레벨 몇 개인지 수량 왼쪽에 */}
            <li className={w.row}>
              <Image className={w.rowIcon} src="/gem-radiance-7.png" alt="" width={44} height={44} />
              <div className={w.rowText}>
                <span className={w.rowName}>1레벨 광휘의 보석</span>
                <span className={w.rowSub}>
                  {ready ? `개당 ${fmtUnit(gemInfo.unit)} G · ${gemInfo.level}레벨 시세 ÷ ${gemSize(gemInfo.level).toLocaleString('ko-KR')}` : '시세 불러오는 중'}
                </span>
              </div>
              {gemParts.length > 0 && (
                <span className={w.merge}>{gemParts.map((p) => `${p.level}레벨 ${p.count}개`).join(' · ')}</span>
              )}
              <b className={w.rowQty}>{fmt(gem)}</b>
              <Gold value={gemValue} ready={ready} className={w.rowGold} />
            </li>

            {/* 장비 · 장신구 중 1개 — 그림 칸 바탕이 그 단계의 등급 색. 값은 매기지 않는다 */}
            <li className={w.row}>
              <div className={styles.gearCell}>
                <span className={styles.gearTiles}>
                  {GEAR_PIECES.map((p) => (
                    <span key={p.name} className={styles.gearTile} style={gradeBg} title={`${grade} ${p.name}`}>
                      <Image src={p.icon} alt={p.name} width={34} height={34} />
                    </span>
                  ))}
                </span>
                <div className={w.rowText}>
                  <span className={w.rowName}>장비 · 장신구 중 1개</span>
                  <span className={w.rowSub}>
                    <b style={{ color: GRADE_TEXT[grade] }}>{grade}</b> · 아이템 레벨 {level}
                  </span>
                </div>
              </div>
              <b className={w.rowQty}>1</b>
              <span className={`${w.rowGold} ${styles.noGold}`}>–</span>
            </li>

            {matRows.map((r) => (
              <li key={r.key} className={w.row}>
                <Image className={w.rowIcon} src={r.icon} alt="" width={44} height={44} />
                <div className={w.rowText}>
                  <span className={w.rowName}>{r.name}</span>
                  <span className={w.rowSub}>
                    {ready ? `개당 ${fmtUnit(r.unit)} G` : '시세 불러오는 중'}{r.sub ? ` · ${r.sub}` : ''}
                  </span>
                </div>
                <b className={w.rowQty}>{fmt(r.qty)}</b>
                <Gold value={r.gold} ready={ready} className={w.rowGold} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 최초 완료 보상 — 위: 단계마다 한 줄(보상 · 골드 가치) / 아래: 고른 단계까지의 합계 */}
      <div hidden={tab !== 'first'}>
        <p className={styles.paneNote}>가디언마다 단계별로 한 번, 건너뛴 단계 포함</p>
        <div className={`${styles.firstRow} ${styles.firstHead}`} aria-hidden="true">
          <span>단계</span>
          <span>보상</span>
          <span>골드 가치</span>
        </div>
        <ol className={styles.firstList}>
          {STAGES.map((s) => (
            <li key={s.stage} className={styles.firstRow}>
              <div className={styles.firstNo}><b>{s.stage}</b>단계</div>
              <div className={styles.firstItems}>
                {s.rewards.map((r) => (
                  <span key={r.name} className={styles.firstItem}>
                    <Image src={r.icon} alt="" width={30} height={30} />
                    <span>{r.name}</span>
                    <b>{fmt(r.qty)}{r.unit}</b>
                  </span>
                ))}
              </div>
              {s.rewards.some((r) => firstUnit(r.name, prices) !== null)
                ? <Gold value={firstGold(s.rewards, prices)} ready={ready} className={styles.firstGold} />
                : <span className={`${styles.firstGold} ${styles.noGold}`}>–</span>}
            </li>
          ))}
        </ol>

        {/* 합계 — 완료한 단계를 고르면 1단계부터 거기까지 받은 것을 재료별로 모아 준다 */}
        <div className={styles.firstSum}>
          <div className={w.pickLabel}>완료한 단계</div>
          <div className={styles.stagePick} role="radiogroup" aria-label="완료한 단계">
            {STAGES.map(({ stage }) => (
              <button
                key={stage}
                type="button"
                role="radio"
                aria-checked={stage === firstNo}
                className={`${w.tierBtn} ${stage === firstNo ? w.on : ''}`}
                onClick={() => setFirstNo(stage)}
              >
                <b>{stage}</b>
                <span>단계</span>
              </button>
            ))}
          </div>
          <div className={w.result}>
            <div className={w.resultHead}>
              <div className={w.resultTitle}>
                <b>{firstNo === 1 ? '1단계' : `1 ~ ${firstNo}단계`} 합계</b>
                <span>가디언 1종</span>
              </div>
              <div className={w.resultTotal}>
                <span>합계</span>
                <Gold value={firstGold(firstTotals, prices)} ready={ready} className={w.totalGold} />
              </div>
            </div>
            <div className={`${w.row} ${w.rowsHead}`} aria-hidden="true">
              <span className={w.headName}>보상</span>
              <span className={w.rowQty}>수량</span>
              <span className={w.rowGold}>골드 가치</span>
            </div>
            <ul className={w.rows}>
              {firstTotals.map((t) => {
                const unit = firstUnit(t.name, prices);
                return (
                  <li key={t.name} className={w.row}>
                    <Image className={w.rowIcon} src={t.icon} alt="" width={44} height={44} />
                    <div className={w.rowText}>
                      <span className={w.rowName}>{t.name}</span>
                      {unit !== null && t.name !== '귀속 골드' && (
                        <span className={w.rowSub}>
                          {ready ? `개당 ${fmtUnit(unit)} G` : '시세 불러오는 중'}
                          {t.name.endsWith('조율석') ? ' · 교환 환산가' : t.name === '영웅 젬 선택 상자' ? ' · 가장 비싼 영웅 젬 시세' : ''}
                        </span>
                      )}
                    </div>
                    <b className={w.rowQty}>{fmt(t.qty)}{t.unit}</b>
                    {unit !== null
                      ? <Gold value={t.qty * unit} ready={ready} className={w.rowGold} />
                      : <span className={`${w.rowGold} ${styles.noGold}`}>–</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
