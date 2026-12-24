'use client';
/* eslint-disable @next/next/no-img-element */

// 성장 이관 상점 교환 효율 — 홈 맨 아래.
// 주화를 거래소 값에 사서 상점에서 바꾸면 얼마나 남는지: (받는 물건 값 ÷ 낸 주화 값 − 1) × 100 = 효율(%).
//   낸 주화 값 = 교환 비용(주화 개수) × 주화 거래소 시세 / 받는 물건 값 = 교환 수량 × 물건 거래소 시세
// 품목 · 수량 · 비용은 2026-12-23 인게임 "성장 이관 상점 > 일반 교환" 화면 값.
// 시세는 추적 종목의 최신가(latest_prices.json, 전부 1개 단위) — 홈 서버가 넘긴 값으로 먼저 그리고 최신가로 한 번 더 맞춘다.
// 고대의 백금화는 실링으로 바뀌는 아이템이라 골드 값을 매기지 않는다(실링 그림으로 표시).

import { useContext, useEffect, useMemo, useState } from 'react';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { PriceContext } from './PriceComparisonStats';
import type { ItemQuote } from './ItemSelector';
import { GROWTH_SHOP } from '@/lib/growth-shop';
import styles from './GrowthShopEfficiency.module.css';

const COIN_ICON = '/destiny-growth-coin.png';
// 운명의 성장 주화 I — 2026-12-24 부터 거래소 시세를 추적한다(lib/items-to-track.ts)
const COIN_ID = '66112802';
// 품목 목록은 lib/growth-shop.ts — 레이드 클골 정리의 주화 가치도 같은 목록을 쓴다
const SHOP = GROWTH_SHOP;

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');

export default function GrowthShopEfficiency({ initialQuotes }: { initialQuotes?: Record<string, ItemQuote> }) {
  const [prices, setPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(Object.entries(initialQuotes ?? {}).map(([id, q]) => [id, q.current])));
  useEffect(() => { fetchLatestPrices().then(p => setPrices(prev => ({ ...prev, ...p }))).catch(() => {}); }, []);

  const { selectItemById } = useContext(PriceContext);
  const showCoinChart = () => {
    selectItemById(COIN_ID);
    document.querySelector('.price-chart-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const coinPrice = prices[COIN_ID] ?? 0;
  const rows = useMemo(() => {
    const list = SHOP.map(it => {
      const price = it.id ? prices[it.id] ?? 0 : 0;
      const value = price * it.amount;        // 받는 물건의 거래소 값
      const paid = it.cost * coinPrice;       // 낸 주화의 거래소 값
      // 효율 — 시세가 하나라도 없으면 매기지 않는다
      const benefit = value > 0 && paid > 0 ? (value / paid - 1) * 100 : null;
      return { ...it, value, paid, benefit };
    });
    return list.sort((a, b) => (b.benefit ?? -Infinity) - (a.benefit ?? -Infinity));
  }, [prices, coinPrice]);
  return (
    <section className={styles.card}>
      <div className={styles.head}>
        <div className={styles.title}>
          <h2>성장 이관 상점 교환 효율</h2>
          <p>주화를 거래소에서 사서 바꿨을 때 남는 비율 · 거래소 시세 기준</p>
        </div>
        {/* 기준이 되는 주화 값 — 모든 카드의 "주화 N개 = 골드" 가 이 값에서 나온다.
            누르면 위 시세 차트가 주화로 바뀌고 차트로 올라간다. 초록 불은 매시 갱신되는 시세라는 표시 */}
        <button type="button" className={styles.coinPrice} onClick={showCoinChart} aria-label="운명의 성장 주화 시세 차트 보기">
          <img className={styles.coinImg} src={COIN_ICON} alt="" />
          <span className={styles.coinName}>
            운명의 성장 주화
            <small><i className={styles.liveDot} aria-hidden="true" />실시간 거래소 가격 · 1개</small>
          </span>
          <span className={styles.coinGold}>
            <img src="/gold.webp" alt="골드" />
            {coinPrice > 0 ? <b>{coinPrice.toFixed(1)}</b> : <em>시세 없음</em>}
          </span>
          <span className={styles.coinGo}>차트 보기 ↑</span>
        </button>
      </div>
      <ol className={styles.grid}>
        {rows.map((r, i) => {
          const ranked = r.benefit !== null;
          const top = i === 0 && ranked;
          return (
            <li key={r.name} className={`${styles.item} ${top ? styles.itemBest : ''}`}>
              {/* 위 — 받는 물건 (패키지 카드의 구성품 칸과 같은 옅은 판) */}
              <div className={styles.goods}>
                <span className={`${styles.rank} ${ranked && i < 3 ? styles[`rank${i + 1}`] : ''}`}>{ranked ? `${i + 1}위` : '-'}</span>
                <img className={styles.icon} src={r.icon} alt="" />
                <b className={styles.name}>{r.name}</b>
                <span className={styles.amount}>× {fmt(r.amount)}</span>
              </div>
              {/* 아래 — 계산. 패키지 카드 결과 줄과 같은 배열(왼쪽 이름 · 오른쪽 값, 맨 아래 줄이 답) */}
              <div className={styles.result}>
                <div className={styles.row}>
                  <span className={styles.label}><img src={COIN_ICON} alt="주화" />× {fmt(r.cost)}</span>
                  <span className={styles.gold}>{r.paid > 0 ? <>= <img src="/gold.webp" alt="골드" />{fmt(r.paid)}</> : '-'}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}><img src={r.icon} alt={r.name} />× {fmt(r.amount)}</span>
                  <span className={styles.gold}>{r.value > 0 ? <>= <img src="/gold.webp" alt="골드" />{fmt(r.value)}</> : '-'}</span>
                </div>
                <div className={`${styles.row} ${styles.rowKey}`}>
                  <span className={styles.label}>효율</span>
                  {r.benefit !== null ? (
                    <b className={`${styles.benefit} ${r.benefit >= 0 ? styles.benefitUp : styles.benefitDown}`}>
                      {r.benefit >= 0 ? '+' : ''}{r.benefit.toFixed(1)}%
                    </b>
                  ) : <em className={styles.none}>골드 값 없음</em>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
