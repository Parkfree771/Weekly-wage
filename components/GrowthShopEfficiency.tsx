'use client';
/* eslint-disable @next/next/no-img-element */

// 성장 이관 상점 교환 효율 — 홈 맨 아래.
// 같은 주화로 무엇을 바꾸는 게 가장 이득인지: (교환 수량 × 거래소 시세) ÷ 교환 비용 = 주화 1개당 골드.
// 품목 · 수량 · 비용은 2026-12-23 인게임 "성장 이관 상점 > 일반 교환" 화면 값.
// 시세는 추적 종목의 최신가(latest_prices.json, 전부 1개 단위) — 홈 서버가 넘긴 값으로 먼저 그리고 최신가로 한 번 더 맞춘다.
// 고대의 백금화는 실링으로 바뀌는 아이템이라 골드 값을 매기지 않는다(실링 그림으로 표시). 같은 화면의 "운명의 성장 주화 I"(다른 재화 2개로 교환)은 비교 대상이 아니라 뺐다.

import { useEffect, useMemo, useState } from 'react';
import { fetchLatestPrices } from '@/lib/price-history-client';
import type { ItemQuote } from './ItemSelector';
import styles from './GrowthShopEfficiency.module.css';

const COIN_ICON = '/destiny-growth-coin.png';
// id = 거래소 아이템 id (없으면 시세 없음)
const SHOP: { name: string; icon: string; id: string | null; amount: number; cost: number }[] = [
  { name: '생명의 파괴석', icon: '/growth/life_destruction.png', id: '66420011', amount: 3, cost: 10 },
  { name: '생명의 수호석', icon: '/growth/life_guardian.png', id: '66420012', amount: 30, cost: 10 },
  { name: '루멘테르 융화 재료', icon: '/growth/fusion.png', id: '66420015', amount: 1, cost: 20 },
  { name: '실링 (고대의 백금화)', icon: '/shilling.webp', id: null, amount: 1, cost: 20 },
  { name: '장신구 마력핵', icon: '/growth/core_acc.png', id: '66420001', amount: 1, cost: 125 },
  { name: '보구 마력핵', icon: '/growth/core_relic.png', id: '66420003', amount: 1, cost: 375 },
];

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');

export default function GrowthShopEfficiency({ initialQuotes }: { initialQuotes?: Record<string, ItemQuote> }) {
  const [prices, setPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(Object.entries(initialQuotes ?? {}).map(([id, q]) => [id, q.current])));
  useEffect(() => { fetchLatestPrices().then(p => setPrices(prev => ({ ...prev, ...p }))).catch(() => {}); }, []);

  const rows = useMemo(() => {
    const list = SHOP.map(it => {
      const price = it.id ? prices[it.id] ?? 0 : 0;
      const value = price * it.amount;                 // 한 번 교환해서 받는 물건의 거래소 값
      return { ...it, price, value, perCoin: value > 0 ? value / it.cost : 0 };
    });
    return list.sort((a, b) => b.perCoin - a.perCoin);
  }, [prices]);
  const best = rows[0]?.perCoin ?? 0;
  return (
    <section className={styles.card}>
      <div className={styles.head}>
        <h2>성장 이관 상점 교환 효율</h2>
        <span><img src={COIN_ICON} alt="" />주화 1개 = <img src="/gold.webp" alt="" />골드 얼마 · 거래소 시세 기준</span>
      </div>
      <ol className={styles.grid}>
        {rows.map((r, i) => {
          const top = i === 0 && r.perCoin > 0;
          return (
            <li key={r.name} className={`${styles.item} ${top ? styles.itemBest : ''}`}>
              <span className={`${styles.rank} ${r.perCoin > 0 && i < 3 ? styles[`rank${i + 1}`] : ''}`}>{r.perCoin > 0 ? `${i + 1}위` : '-'}</span>
              <img className={styles.icon} src={r.icon} alt="" />
              <b className={styles.name}>{r.name}</b>
              <span className={styles.amount}>× {fmt(r.amount)}</span>
              {/* 효율 — 주화 1개 = 골드 얼마. 그림을 크게 놓아 식처럼 읽히게 한다 */}
              <span className={styles.eff}>
                <img className={styles.coin} src={COIN_ICON} alt="주화" />
                <i>1개 =</i>
                {r.perCoin > 0 ? <><img className={styles.gold} src="/gold.webp" alt="골드" /><b>{r.perCoin.toFixed(1)}</b></> : <em>시세 없음</em>}
              </span>
              {r.perCoin > 0 && <span className={styles.rel}>{top ? '가장 높음' : `1위의 ${Math.round((r.perCoin / best) * 100)}%`}</span>}
              <span className={styles.cost}><img src={COIN_ICON} alt="주화" />{fmt(r.cost)}{r.value > 0 && <> → <img src="/gold.webp" alt="골드" />{fmt(r.value)}</>}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
