'use client';

import Link from 'next/link';
import type { PackagePost, PackageItem } from '@/types/package';
import { boxDisplayIcon, calculatePostEfficiency, formatNumber, getDisplayOrder } from '@/lib/package-shared';
import { isSaleEnded } from '@/lib/package-sale';
import styles from './ParadisePackageCard.module.css';

// 보상 목록 끝 칸에 서는 낙원 패키지 카드 — 구성품 · 가격 · 이득률만. 누르면 패키지 상세로 간다.
// 보상 타일(가운데 정렬 · 그림 한 장 · 골드)과 섞여 보이지 않게, 채운 머리 띠 + 라벨·값 줄 배열로 따로 짠다.
// 숫자는 패키지 갤러리 카드와 같은 기준이다: 글의 등록 환율 · 페온 제거 · 티켓은 지옥 보상 기댓값 연동.

const MAX_ICONS = 4;

function itemIcon(item: PackageItem): string | null {
  const icon = item.icon || item.bundleItems?.[0]?.icon;
  return icon ? boxDisplayIcon(icon) : null;
}

export default function ParadisePackageCard({ post, prices }: { post: PackagePost; prices: Record<string, number> }) {
  // 서버 스냅샷은 1시간 묵는다 — 그 사이 판매가 끝났으면 칸째 뺀다
  if (isSaleEnded(post)) return null;

  const goldPerWon = post.goldPerWon || 0;
  const pricesReady = Object.keys(prices).length > 0;
  const efficiency = pricesReady ? calculatePostEfficiency(post, prices, undefined, true) : 0;   // 골드/원
  const valueGold = efficiency * post.royalCrystalPrice;
  const benefit = goldPerWon > 0 ? (efficiency / goldPerWon - 1) * 100 : null;

  const order = getDisplayOrder(post.items);
  const shown = order.slice(0, MAX_ICONS);
  const rest = post.items.length - shown.length;
  const isBlue = post.priceCurrency === 'blueCrystal' && !!post.blueCrystalPrice;

  return (
    <Link href={`/package/${post.id}`} prefetch={false} className={styles.card}>
      {/* 머리 띠 — 보상 타일에는 없는 채운 띠라 한눈에 '패키지'로 갈린다 */}
      <span className={styles.head}>
        <span className={styles.title}>{post.title}</span>
        <span className={styles.headArrow} aria-hidden="true">›</span>
      </span>

      <span className={styles.body}>
        <span className={styles.items}>
          {shown.map((idx) => {
            const item = post.items[idx];
            const icon = itemIcon(item);
            return (
              <span key={idx} className={styles.item} title={`${item.name} ${item.quantity}개`}>
                {icon ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img loading="lazy" decoding="async" src={icon} alt={item.name} className={styles.itemImg} />
                ) : (
                  <span className={styles.itemText}>{item.shortName || item.name}</span>
                )}
                <span className={styles.itemQty}>×{formatNumber(item.quantity)}</span>
              </span>
            );
          })}
          {rest > 0 && <span className={styles.itemMore}>+{rest}</span>}
        </span>

        {/* 계산 줄 — 패키지 갤러리 카드와 같은 라벨 · 값 배열 */}
        <span className={styles.rows}>
          <span className={styles.row}>
            <span className={styles.rowLabel}>패키지 가격</span>
            <span className={styles.rowValue}>
              {isBlue ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/blue.webp" alt="블루 크리스탈" className={styles.rowIcon} />
                  {formatNumber(post.blueCrystalPrice || 0)}
                </>
              ) : (
                <>{formatNumber(post.royalCrystalPrice)}원</>
              )}
            </span>
          </span>
          <span className={styles.row}>
            <span className={styles.rowLabel}>구성품 가치</span>
            <span className={`${styles.rowValue} ${styles.rowGold}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/gold.webp" alt="골드" className={styles.rowIcon} />
              {pricesReady ? formatNumber(valueGold) : '…'}
            </span>
          </span>
          {benefit !== null && (
            <span className={`${styles.row} ${styles.rowKey}`}>
              <span className={styles.rowLabel}>이득률</span>
              {pricesReady ? (
                <span className={`${styles.benefit} ${benefit >= 0 ? styles.benefitUp : styles.benefitDown}`}>
                  {benefit >= 0 ? '+' : ''}{benefit.toFixed(1)}%
                </span>
              ) : (
                <span className={styles.benefit} style={{ opacity: 0.45 }}>…</span>
              )}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
