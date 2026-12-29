'use client';
/* eslint-disable @next/next/no-img-element */

import { Fragment, useState, useEffect } from 'react';
import AdBanner from '@/components/ads/AdBanner';
import useIsMobileViewport from '@/components/ads/useIsMobileViewport';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { PRICE_BUNDLE_SIZE } from '@/data/priceItems';
import styles from './LifeCraftCalculator.module.css';

// 제작법 (2부) - 생명의 결정 + 제작 비용 -> 결과물 10개. 게임 제작 창에서 확인한 값(docs/season3-patchnote-2026-12-23/img/38).
// goldCost 는 비용 감소가 없을 때의 값이다. 게임 화면은 17% 감소 상태(431 · 1,494 · 498골드)였고
// 520 · 1,800 · 600 에 0.83 을 곱해 내림하면 그 값이 나온다.
// 화면도 그 창의 순서를 따른다: 위에 결과물, 그 아래 한 줄에 생명의 결정과 제작 비용이 나란히,
// 맨 아래 결과 칸에 총 제작 개수 · 총 판매 금액 · 순익.
interface Recipe { id: string; name: string; icon: string; crystal: number; goldCost: number; output: number; }
const RECIPES: Recipe[] = [
  { id: '66420015', name: '루멘테르 융화 재료', icon: '/growth/fusion.png', crystal: 120, goldCost: 520, output: 10 },
  { id: '66420003', name: '보구 마력핵', icon: '/growth/core_relic.png', crystal: 900, goldCost: 1800, output: 10 },
  { id: '66420001', name: '장신구 마력핵', icon: '/growth/core_acc.png', crystal: 300, goldCost: 600, output: 10 },
];

// 재료 정보 - 시세는 묶음(PRICE_BUNDLE_SIZE) 기준 가격
const CRYSTAL = { id: '6899001', name: '생명의 결정', icon: '/life-crystal.png' };
const CRYSTAL_BUNDLE = PRICE_BUNDLE_SIZE[CRYSTAL.id];

const SALE_FEE_PERCENT = 5;

// 시세는 거래소의 현재 최저가를 쓴다 — 들어올 때 한 번 받고, 시세 갱신 버튼으로 다시 받는다(5분에 한 번).
// 수집 시세(latest, 당일 거래 평균가)는 가격이 급하게 움직이는 날 실제와 수십 % 벌어져서 손익 계산에 맞지 않는다.
// 최저가를 못 받았을 때만 수집 시세로 대신한다.
// 서버 라우트(/api/market/life-prices)도 5분 캐시라 더 자주 눌러도 같은 값이 온다.
const REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
const REFRESH_KEY = 'lifeCraftRefreshedAt';

const fmt = (n: number) => Math.round(n).toLocaleString();

// 금액 - 들어오는 돈은 +, 나가는 돈은 -
function Amount({ value }: { value: number }) {
  const v = Math.round(value);
  return (
    <span className={`${styles.amount} ${v > 0 ? styles.up : v < 0 ? styles.down : ''}`}>
      {v > 0 ? '+' : ''}{v.toLocaleString()}<img src="/gold.webp" alt="골드" />
    </span>
  );
}

// 제작 창 하나. 비용 감소 %는 캐릭터에 붙는 값이라 세 창이 같이 쓴다
function CraftWindow({ recipe, price, crystalPrice, loaded, feeReduction, onFeeReduction }: {
  recipe: Recipe; price: number; crystalPrice: number; loaded: boolean;
  feeReduction: number; onFeeReduction: (v: number) => void;
}) {
  // 가진 생명의 결정 개수. 비워 두면 결정을 사서 1회 제작하는 기준이다
  const [ownedCrystal, setOwnedCrystal] = useState<number>(0);

  // 가진 결정으로 만들 수 있는 만큼 만든다. 한 번도 못 채우면 모자란 만큼 사서 1회
  const crafts = Math.max(1, Math.floor(ownedCrystal / recipe.crystal));
  const needCrystal = crafts * recipe.crystal;
  const buyCrystal = Math.max(0, needCrystal - ownedCrystal);
  const leftCrystal = Math.max(0, ownedCrystal - needCrystal);
  const output = crafts * recipe.output;

  const sale = output * price * (1 - SALE_FEE_PERCENT / 100);
  const crystalCost = buyCrystal * (crystalPrice / CRYSTAL_BUNDLE);
  // 제작 1회 골드 - 감소 적용 후 내림
  const craftGoldEach = Math.floor(recipe.goldCost * (100 - feeReduction) / 100);
  const craftGold = craftGoldEach * crafts;
  const profit = Math.round(sale) - Math.round(crystalCost) - craftGold;

  return (
    <section className={styles.window}>
      {/* 결과물 - 제작 1회에 나오는 것 */}
      <header className={styles.head}>
        <span className={styles.headIcon}><img src={recipe.icon} alt="" /></span>
        <h2>{recipe.name} <b>X{recipe.output}</b></h2>
        <p className={styles.headPrice}>개당 <b>{price.toLocaleString()}</b>골드</p>
      </header>

      {/* 드는 것 두 가지 - 생명의 결정 | 제작 비용 */}
      <div className={styles.costs}>
        <div className={styles.cost}>
          <span className={styles.costIcon}><img src={CRYSTAL.icon} alt="" /></span>
          <strong>{CRYSTAL.name} {fmt(needCrystal)}개</strong>
          <p className={styles.unit}>
            개당 <b>{(crystalPrice / CRYSTAL_BUNDLE).toFixed(2)}</b>골드
            <small>거래소 {CRYSTAL_BUNDLE}개 묶음 {crystalPrice.toLocaleString()}골드</small>
          </p>
          <label className={styles.field}>
            <span>보유</span>
            <input
              type="number"
              value={ownedCrystal || ''}
              onChange={(e) => setOwnedCrystal(Math.max(0, parseInt(e.target.value) || 0))}
              placeholder="0"
              aria-label={`${recipe.name} 제작에 쓸 보유 ${CRYSTAL.name}`}
            />
            <span>개</span>
          </label>
          <Amount value={-crystalCost} />
          <small>
            {buyCrystal > 0
              ? `${fmt(buyCrystal)}개 구매`
              : `가진 것으로 제작 · 남는 결정 ${fmt(leftCrystal)}개`}
          </small>
        </div>

        <div className={styles.cost}>
          <span className={styles.costIcon}><img src="/gold.webp" alt="" /></span>
          <strong>제작 비용</strong>
          <p className={styles.unit}>
            1회 <b>{fmt(craftGoldEach)}</b>골드
            <small>감소 전 {fmt(recipe.goldCost)}골드</small>
          </p>
          <label className={styles.field}>
            <span>감소</span>
            <input
              type="number"
              value={feeReduction || ''}
              onChange={(e) => onFeeReduction(Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
              placeholder="0"
              aria-label="제작 비용 감소"
            />
            <span>%</span>
          </label>
          <Amount value={-craftGold} />
          <small>{fmt(crafts)}회 제작</small>
        </div>
      </div>

      {/* 결과 - 총 몇 개가 나오고, 팔면 얼마이고, 그래서 얼마가 남는지 */}
      <div className={styles.result}>
        <dl className={styles.totals}>
          <div>
            <dt>총 제작</dt>
            <dd>{fmt(output)}<em>개</em><small>{fmt(crafts)}회</small></dd>
          </div>
          <div>
            <dt>총 판매 금액</dt>
            <dd>{fmt(sale)}<img src="/gold.webp" alt="골드" /><small>개당 {price.toLocaleString()}골드 · 수수료 {SALE_FEE_PERCENT}% 제외</small></dd>
          </div>
        </dl>
        <div className={styles.profit}>
          <span>순익</span>
          <b className={!loaded ? '' : profit > 0 ? styles.up : profit < 0 ? styles.down : ''}>
            {loaded ? <>{profit > 0 ? '+' : ''}{fmt(profit)}</> : '-'}
            <img src="/gold.webp" alt="골드" />
          </b>
        </div>
      </div>
    </section>
  );
}

export default function LifeCraftCalculator() {
  const [feeReduction, setFeeReduction] = useState<number>(0);
  // 창이 한 줄에 하나씩 서는 폭(CSS 의 600px 기준과 같다)
  const isPhone = useIsMobileViewport(600);

  // 최신 시세 (생명의 결정은 묶음당, 결과물은 개당)
  const [prices, setPrices] = useState<Record<string, number>>({});
  // 시세가 도착했는지 - 그 전에는 가격이 0이라 순익이 제작 비용만큼 손해로 찍힌다
  const [loaded, setLoaded] = useState(false);

  // 거래소 현재 최저가 — 값이 온 종목만 돌려준다 (매물이 없으면 빠진다)
  const fetchMinPrices = async (): Promise<Record<string, number>> => {
    const res = await fetch('/api/market/life-prices');
    if (!res.ok) throw new Error('life-prices failed');
    const fresh = ((await res.json()) as { prices?: Record<string, number> }).prices ?? {};
    if (Object.keys(fresh).length === 0) throw new Error('empty');
    return fresh;
  };

  // 페이지 방문 시 최저가 로드. 실패하면 수집 시세(평균가)로 대신한다
  useEffect(() => {
    fetchMinPrices()
      .then((fresh) => {
        setPrices((prev) => ({ ...prev, ...fresh }));
        setMinPrice(true);
      })
      .catch(() => fetchLatestPrices().then((latest) => setPrices((prev) => ({ ...latest, ...prev }))).catch(() => {}))
      .finally(() => setLoaded(true));
  }, []);

  // 시세 갱신 — 마지막으로 누른 시각을 브라우저에 남겨 새로고침해도 쿨다운이 이어진다
  const [refreshedAt, setRefreshedAt] = useState<number>(0);
  const [now, setNow] = useState<number>(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  // 지금 보이는 값이 거래소 최저가인지 (못 받아서 수집 평균가로 대신했으면 false)
  const [minPrice, setMinPrice] = useState(false);
  const remainMs = Math.max(0, refreshedAt + REFRESH_COOLDOWN_MS - now);

  useEffect(() => {
    try {
      setRefreshedAt(Number(localStorage.getItem(REFRESH_KEY)) || 0);
    } catch {
      // 저장이 막힌 브라우저 — 이번 방문 동안만 쿨다운을 센다
    }
  }, []);

  // 쿨다운이 도는 동안만 1초마다 남은 시간을 다시 그린다
  useEffect(() => {
    if (remainMs <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [remainMs > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = async () => {
    if (refreshing || remainMs > 0) return;
    setRefreshing(true);
    setRefreshFailed(false);
    try {
      // 값이 온 것만 덮는다 — 매물이 없어 빠진 종목은 보던 값을 그대로 둔다
      const fresh = await fetchMinPrices();
      setMinPrice(true);
      setPrices((prev) => ({ ...prev, ...fresh }));
      const at = Date.now();
      setRefreshedAt(at);
      setNow(at);
      try {
        localStorage.setItem(REFRESH_KEY, String(at));
      } catch {
        // 위와 같다
      }
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  };
  const remainText = `${Math.floor(remainMs / 60000)}:${String(Math.floor((remainMs % 60000) / 1000)).padStart(2, '0')}`;

  return (
    <div className={styles.page}>
      {/* 머리줄 — 왼쪽 제목, 오른쪽 시세 기준 · 갱신 */}
      <div className={styles.refresh}>
        <div className={styles.title}>
          <h1>생활 제작</h1>
          <p>루멘테르 융화 재료 제작 손익 계산</p>
        </div>
        {refreshFailed
          ? <span role="alert">시세를 가져오지 못했습니다</span>
          : <span className={styles.basis}>{minPrice ? '거래소 현재 최저가 기준' : '오늘 거래 평균가 기준'}</span>}
        <button type="button" onClick={refresh} disabled={refreshing || remainMs > 0}>
          {refreshing ? '갱신 중' : remainMs > 0 ? `시세 갱신 ${remainText}` : '시세 갱신'}
        </button>
      </div>

      <div className={styles.windows}>
        {RECIPES.map((recipe, i) => (
          <Fragment key={recipe.id}>
            <CraftWindow
              recipe={recipe}
              price={prices[recipe.id] || 0}
              crystalPrice={prices[CRYSTAL.id] || 0}
              loaded={loaded}
              feeReduction={feeReduction}
              onFeeReduction={setFeeReduction}
            />
            {/* 모바일(한 줄에 창 하나)에서만 — 창 하나마다 그 아래 얇은 띠 320×100 (2026-12-29: 첫 창 아래 한 자리에서 창마다로 늘림).
                마지막 창 아래는 맨 아래 큰 사각 광고가 맡는다. 창이 세로로 길게 이어져 맨 아래 광고까지 한참이다.
                넓은 화면은 창이 한 줄에 나란히라 이 칸을 그리지 않는다(그리면 격자 한 칸을 먹는다).
                index 는 자리마다 다른 광고 단위를 꺼낸다 — 같은 단위를 한 페이지에 두 번 쓰면 첫 자리만 채워진다 */}
            {i < RECIPES.length - 1 && isPhone === true && (
              <div className={styles.midAd}>
                <AdBanner index={i} />
              </div>
            )}
          </Fragment>
        ))}
      </div>

      {/* 모바일 맨 아래 광고 — 큰 사각(2026-12-29 얇은 띠에서 바꿨다. 첫 창 아래 자리는 계속 얇은 띠) */}
      <div className="d-block d-lg-none my-3">
        <AdBanner />
      </div>
    </div>
  );
}
