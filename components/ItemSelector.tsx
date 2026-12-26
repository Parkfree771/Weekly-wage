'use client';

import { ItemCategory, TrackedItem, TRACKED_ITEMS, getItemsByCategory, RefineAdditionalSubCategory, REFINE_ADDITIONAL_SUBCATEGORIES, getItemsBySubCategory } from '@/lib/items-to-track';
import React, { Fragment, useMemo, useState, useContext, useEffect } from 'react';
import { useTheme } from './ThemeProvider';
import { Offcanvas } from 'react-bootstrap';
import { PriceContext, PeriodOption } from './PriceComparisonStats';
import TrendArrow from './TrendArrow';
import { formatShortPrice, smallIcon } from '@/lib/format-price';
import { PRICE_ITEMS } from '@/data/priceItems';
import chipStyles from './ItemChip.module.css';
import mStyles from './ItemSelector.module.css';

// 버튼 아이콘 — 시세 표시 목록(PRICE_ITEMS)에 있는 종목은 그쪽 아이콘의 88px 사본을 쓴다(사본이 있는 게 확인된 목록).
// 나머지는 원본을 그대로 쓴다. 서버 HTML 에 실리는 img 라 onError 로 갈아끼우는 방식은 하이드레이션 전에
// 에러가 나면 안 먹는다 — 그래서 없는 사본을 시도하지 않는 쪽으로 고른다.
const PRICE_ITEM_ICON = new Map(PRICE_ITEMS.map((p) => [p.id, smallIcon(p.icon)]));
// 각인서 · 젬 — 배경이 구워진 그림(/engraving2*.webp, /gem-order-* · /gem-chaos-*) 대신 배경 없는 그림을 쓰고,
// 칸 바탕에 같은 등급 색을 깐다. 구운 배경은 칸 안쪽 여백에서 끊기지만 칸 바탕은 끝까지 찬다.
// 색은 원래 그림의 위 · 아래 끝 색 그대로다(각인서 = 유물 주황, 젬 = 어두운 보라, 성휘의 보석 = 베이지).
// 성휘의 보석은 /gem-plain/seonghwi-{레벨}.png — 가운데 보석이 작은 쪽이 11레벨, 틀을 꽉 채우는 쪽이 12레벨이다.
// 젬 그림은 문양으로 짝을 맞췄다 — public/gem-plain/{order|chaos}-{이름}.png 가 /gem-{order|chaos}-{이름}.webp 와 같은 문양이다.
const ENGRAVING_BOOK = '/engraving-book.png';
const ENGRAVING_BG = 'linear-gradient(180deg, #240f02, #af4502)';
const GEM_PLAIN_DIR = '/gem-plain/';
const GEM_BG = 'linear-gradient(180deg, #2c133e, #411755)';
const SEONGHWI_PLAIN = `${GEM_PLAIN_DIR}seonghwi-`;
// 보석 칸 바탕 — 등급 색. 고대 = 10레벨 광휘 · 11 · 12레벨 성휘, 유물 = 8 · 9레벨 광휘, 전설 = 7레벨 광휘.
// 색은 게임 보석 칸 캡쳐(2026-12-25, 7 · 8 · 9 · 10레벨 광휘)의 바탕에서 땄다 — 왼쪽 위 어두운 색 → 오른쪽 아래 밝은 색.
const JEWEL_BG = {
  ancient: 'linear-gradient(135deg, #41392b, #d3c49a)',
  relic: 'linear-gradient(135deg, #462510, #94451b)',
  legendary: 'linear-gradient(135deg, #442e0f, #926020)',
};
const RADIANCE_GRADE: Record<string, keyof typeof JEWEL_BG> = { '7': 'legendary', '8': 'relic', '9': 'relic', '10': 'ancient' };
export const chipIcon = (item: TrackedItem) => {
  const icon = PRICE_ITEM_ICON.get(item.id) ?? item.icon;
  if (!icon) return icon;
  if (/^\/engraving2/.test(icon)) return ENGRAVING_BOOK;
  const seonghwi = icon.match(/^\/gem-seonghwi-(\d+)/);
  if (seonghwi) return `${SEONGHWI_PLAIN}${seonghwi[1]}.png`;
  const gem = icon.match(/^\/gem-(order|chaos)-([a-z]+)/);
  return gem ? `${GEM_PLAIN_DIR}${gem[1]}-${gem[2]}.png` : icon;
};
// 아이콘 칸(또는 img)에 깔 바탕 — 각인서 · 젬 · 보석만 등급 색, 나머지는 칸 기본 바탕 그대로
export const iconBgStyle = (icon?: string): React.CSSProperties | undefined =>
  icon === ENGRAVING_BOOK ? { background: ENGRAVING_BG }
    : icon?.startsWith(SEONGHWI_PLAIN) ? { background: JEWEL_BG.ancient }
    : icon?.startsWith('/growth/tune_') ? { background: JEWEL_BG.ancient } // 고대 조율석
    : icon?.startsWith(GEM_PLAIN_DIR) ? { background: GEM_BG }
    : radianceBg(icon);
const radianceBg = (icon?: string): React.CSSProperties | undefined => {
  const grade = RADIANCE_GRADE[icon?.match(/^\/gem-radiance-(\d+)/)?.[1] ?? ''];
  return grade ? { background: JEWEL_BG[grade] } : undefined;
};

// 모바일 즐겨찾기 시세 카드 이름 — 시세 표시 목록의 줄임말(파결·상비도스·10겁화·목걸이 상상·용숨 …),
// 젬은 콜론 뒤(안정·견고 …), 줄임말이 없는 것만 원래 이름(카드에서 두 줄까지)
const PRICE_ITEM_SHORT = new Map(PRICE_ITEMS.map((p) => [p.id, p.shortName]));
export const tickerNameOf = (item: TrackedItem): string => {
  const gem = item.name.match(/^(?:질서|혼돈)의 젬\s*:\s*(.+)$/);
  if (gem) return gem[1];
  return PRICE_ITEM_SHORT.get(item.id) ?? item.name;
};

export const CATEGORY_STYLES: Record<ItemCategory, { label: string; color: string; darkColor: string; lightBg: string; darkThemeColor: string; darkBg: string; }> = {
  // 재련 재료 = 사이트 기본색 계열(2026-12-24 부터 검정 · 어두운 테마는 흰색). 다른 카테고리는 아이템 정체성 색이라 그대로 둔다.
  refine: { label: '성장 재료', color: '#1d1d1f', darkColor: '#1d1d1f', lightBg: '#e4e4ec', darkThemeColor: '#f5f5f7', darkBg: '#48484a' },
  gem: { label: '젬', color: '#8A2BE2', darkColor: '#4B0082', lightBg: '#F5EEFF', darkThemeColor: '#c084fc', darkBg: '#3c2a4a' },
  refine_additional: { label: '재련 추가 재료', color: '#34d399', darkColor: '#059669', lightBg: '#d1fae5', darkThemeColor: '#34d399', darkBg: '#064e3b' },
  engraving: { label: '각인서', color: '#ff9b7a', darkColor: '#E11D48', lightBg: '#fff1f2', darkThemeColor: '#f87171', darkBg: '#4d222a' },
  jewel: { label: '보석', color: '#FF69B4', darkColor: '#C71585', lightBg: '#FFF0F5', darkThemeColor: '#f472b6', darkBg: '#4a2239' },
  // 1부 기록 — 지난 시세라 무채색
  archive: { label: '1부 시세', color: '#8b93a7', darkColor: '#4b5563', lightBg: '#f1f3f7', darkThemeColor: '#a8b0c2', darkBg: '#2a3040' }
};

// 카테고리 표시 순서 정의
const CATEGORY_ORDER: ItemCategory[] = ['refine', 'gem', 'engraving', 'jewel', 'archive'];

// 카테고리 대표 이미지 — 추적 종목 아이콘을 빌려 쓴다(데스크톱 사이드바·모바일 탭 공용). 그 카테고리 종목이 아니어도 된다
const CATEGORY_ICON_ITEM: Record<ItemCategory, string> = {
  refine: '66420015',                         // 루멘테르 융화 재료
  gem: '67400003',                            // 질서의 젬 : 안정
  refine_additional: '66420014',              // 위대한 바늘
  engraving: '65203905',                      // 아드레날린 각인서
  jewel: '65043100',                           // 10레벨 광휘의 보석
  archive: '66102007',                        // 운명의 파괴석 결정
};
export const CATEGORY_ICON = Object.fromEntries(
  (Object.keys(CATEGORY_ICON_ITEM) as ItemCategory[]).map((cat) => {
    const item = TRACKED_ITEMS.find((i) => i.id === CATEGORY_ICON_ITEM[cat]);
    return [cat, item ? chipIcon(item) : undefined];
  }),
) as Record<ItemCategory, string | undefined>;

// 카테고리 그림 칸에 깔 바탕. 1부 시세는 그림(운명의 파괴석 결정)에 구워진 짙은 회색 바탕을 칸에도 깔아
// 그림이 칸을 꽉 채운 것처럼 보이게 한다(색은 그 그림의 왼쪽 위 · 오른쪽 아래 끝 색). 아이템 목록의 같은 그림은 건드리지 않는다.
const ARCHIVE_CATEGORY_BG = 'linear-gradient(135deg, #343434, #525552)';
export const categoryBgStyle = (cat: ItemCategory): React.CSSProperties | undefined =>
  cat === 'archive' ? { background: ARCHIVE_CATEGORY_BG } : iconBgStyle(CATEGORY_ICON[cat]);

// ── 즐겨찾기 ──
// 차트 카테고리 = 실제 아이템 카테고리 + 즐겨찾기(사용자가 고른 아이템 묶음, lib/favorite-items.ts).
export type ChartCategory = ItemCategory | 'favorite';

// 성장 재료 카테고리 버튼 그림 — 대표 재료 셋을 살짝 겹쳐 놓는다(뒤 왼쪽 파괴석 · 뒤 오른쪽 수호석 · 앞 가운데 융화 재료).
// 칸(바탕 · 크기)은 부르는 쪽이 잡고, 여기서는 그 칸을 꽉 채우는 그림 묶음만 준다. 다른 카테고리는 null.
const REFINE_STACK = ['/growth/life_destruction.png', '/growth/life_guardian.png', '/growth/fusion.png'];
export const categoryStack = (cat: ChartCategory) =>
  cat === 'refine' ? (
    <span className={mStyles.stack}>
      {REFINE_STACK.map((src) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} className={mStyles.stackImg} src={src} alt="" decoding="async" />
      ))}
    </span>
  ) : null;
type CategoryStyle = typeof CATEGORY_STYLES[ItemCategory];
// 즐겨찾기 버튼·시트 색 — 별의 금색
export const FAVORITE_STYLE: CategoryStyle = {
  label: '즐겨찾기', color: '#e5b400', darkColor: '#9a7300', lightBg: '#fff8db', darkThemeColor: '#facc15', darkBg: '#3a3113',
};
export const styleOf = (cat: ChartCategory): CategoryStyle => (cat === 'favorite' ? FAVORITE_STYLE : CATEGORY_STYLES[cat]);

export function StarIcon({ filled = true, size = 16 }: { filled?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
      <path
        d="M12 2.8l2.75 5.58 6.15.9-4.45 4.34 1.05 6.13L12 16.86l-5.5 2.89 1.05-6.13L3.1 9.28l6.15-.9L12 2.8z"
        fill={filled ? '#facc15' : 'none'}
        stroke={filled ? '#e5b400' : 'currentColor'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ColoredItemName({ name }: { name: string }) {
  const regex = /(\d+\.?\d*%)\s*(\(상\))|(\d+\.?\d*%)\s*(\(중\))|(\(상\))|(\(중\))|(\d+\+)/g;
  const parts: React.JSX.Element[] = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(name)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<span key={`text-${lastIndex}`}>{name.substring(lastIndex, match.index)}</span>);
    }

    if (match[2] === '(상)') {
      parts.push(
        <span key={`match-${match.index}`} style={{ color: '#FFB800', fontWeight: '700' }}>
          {match[1]} {match[2]}
        </span>
      );
    } else if (match[4] === '(중)') {
      parts.push(
        <span key={`match-${match.index}`} style={{ color: '#A020F0', fontWeight: '700' }}>
          {match[3]} {match[4]}
        </span>
      );
    } else if (match[5] === '(상)') {
      parts.push(
        <span key={`match-${match.index}`} style={{ color: '#FFB800', fontWeight: '700' }}>
          {match[5]}
        </span>
      );
    } else if (match[6] === '(중)') {
      parts.push(
        <span key={`match-${match.index}`} style={{ color: '#A020F0', fontWeight: '700' }}>
          {match[6]}
        </span>
      );
    } else if (match[7]) {
      // 팔찌 숫자 (100+ 등) 보라색
      parts.push(
        <span key={`match-${match.index}`} style={{ color: '#A020F0', fontWeight: '700' }}>
          {match[7]}
        </span>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < name.length) {
    parts.push(<span key={`text-${lastIndex}`}>{name.substring(lastIndex)}</span>);
  }

  return <>{parts}</>;
}

export type ItemQuote = { current: number; change: number };

// 버튼에 붙일 현재가·전일 대비 등락률 — 마지막 두 날짜 종가 비교(서버 스냅샷 lib/home-price-snapshot 과 같은 계산).
// 시세는 차트가 이미 받아 둔 price-history-client 캐시에서 꺼내므로 요청이 더 나가지 않는다.
// initial: 홈 서버(ISR)가 미리 계산해 넘긴 값. 있으면 첫 HTML 부터 시세가 찍혀 나간다(검색 봇도 읽는다).
export function useItemQuotes(items: TrackedItem[], initial?: Record<string, ItemQuote>): Record<string, ItemQuote> {
  const [quotes, setQuotes] = useState<Record<string, ItemQuote>>(initial ?? {});
  const key = items.map((i) => i.id).join(',');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { getMultipleItemPriceHistory } = await import('@/lib/price-history-client');
        const all = await getMultipleItemPriceHistory(items.map((i) => i.id), 2);
        const next: Record<string, ItemQuote> = {};
        for (const item of items) {
          const h = all[item.id] || [];
          if (h.length === 0) continue;
          const current = h[h.length - 1].price;
          const previous = h.length >= 2 ? h[h.length - 2].price : current;
          next[item.id] = { current, change: previous > 0 ? ((current - previous) / previous) * 100 : 0 };
        }
        if (!cancelled) setQuotes((prev) => ({ ...prev, ...next }));
      } catch {
        // 시세를 못 받으면 이름만 보여 준다 — 버튼 자체는 그대로 동작해야 한다
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return quotes;
}

// 현재가 높은 순 — 각인서 목록에 쓴다. 시세를 아직 못 받은 종목은 원래 순서대로 뒤에 둔다
export function sortByPriceDesc(items: TrackedItem[], quotes: Record<string, ItemQuote>): TrackedItem[] {
  return [...items].sort((a, b) => (quotes[b.id]?.current ?? -1) - (quotes[a.id]?.current ?? -1));
}

// 아이템 버튼 내용 — 아이콘 | 이름 / 현재가·등락 배지. label 을 주면 이름 자리를 그걸로 그린다(악세 옵션 색칠 등).
export function ItemChipBody({ item, quote, label, small }: { item: TrackedItem; quote?: ItemQuote; label?: React.ReactNode; small?: boolean }) {
  const dir = !quote ? null : quote.change > 0.1 ? 'up' : quote.change < -0.1 ? 'down' : 'flat';
  const icon = chipIcon(item);
  return (
    <span className={`${chipStyles.body} ${small ? chipStyles.small : ''}`}>
      {icon && (
        <span className={chipStyles.iconTile} style={iconBgStyle(icon)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} alt="" width={30} height={30} loading="lazy" decoding="async" />
        </span>
      )}
      <span className={chipStyles.text}>
        <span className={chipStyles.name}>{label ?? <ColoredItemName name={item.name} />}</span>
        <span className={chipStyles.quote}>
          {quote && dir ? (
            <>
              <span className={`font-numeric ${chipStyles.price}`}>{formatShortPrice(quote.current)}</span>
              <span className={`font-numeric ${chipStyles.chg} ${chipStyles[dir]}`}>
                {dir === 'flat' ? '─' : <TrendArrow up={dir === 'up'} size={13} />}
                {Math.abs(quote.change).toFixed(1)}%
              </span>
            </>
          ) : item.pending ? (
            <span className={chipStyles.pending}>12/23 수집 시작</span>
          ) : (
            <span className={chipStyles.skeleton} aria-hidden="true" />
          )}
        </span>
      </span>
    </span>
  );
}

type ItemSelectorProps = {
  selectedCategory: ChartCategory;
  selectedItem: TrackedItem | null;
  onSelectCategory: (category: ChartCategory) => void;
  onSelectItem: (item: TrackedItem) => void;
  selectedSubCategory: RefineAdditionalSubCategory | null;
  onSelectSubCategory: (subCategory: RefineAdditionalSubCategory | null) => void;
  /** 즐겨찾기 아이템(순서대로) */
  favoriteItems: TrackedItem[];
  /** 즐겨찾기 편집 창 열기 */
  onOpenFavoritePicker: () => void;
  /** 현재가 — 각인서를 가격 높은 순으로 늘어놓는 데 쓴다 */
  itemQuotes: Record<string, ItemQuote>;
};

/**
 * 모바일 차트 아이템 고르기 — 카테고리 탭 줄 + 아래에서 올라오는 시트.
 * (데스크톱 사이드바·아이템 줄은 PriceChartContainer 가 직접 그린다. 이 컴포넌트는 d-md-none 안에서만 쓰인다)
 */
export default function ItemSelector({
  selectedCategory,
  selectedItem,
  onSelectCategory,
  onSelectItem,
  onSelectSubCategory,
  favoriteItems,
  onOpenFavoritePicker,
  itemQuotes,
}: ItemSelectorProps) {
  const { theme } = useTheme();
  const { isGridView, onToggleGridView, selectedPeriod, setSelectedPeriod, eventRangeActive, tuneExchange, tuneIndex, tuneMode, selectTune } = useContext(PriceContext);
  const catVars = (cat: ChartCategory) => {
    const cs = styleOf(cat);
    return {
      '--cat': theme === 'dark' ? cs.darkThemeColor : cs.color,
      '--cat-fg': theme === 'dark' ? cs.darkThemeColor : cs.darkColor,
      '--cat-bg': theme === 'dark' ? cs.darkBg : cs.lightBg,
    } as React.CSSProperties;
  };

  const periodLabels: Record<PeriodOption, string> = {
    '7d': '7일', '1m': '1개월', '2m': '2개월', '3m': '3개월', '6m': '6개월', '1y': '1년', 'all': '전체',
  };
  const [showBottomSheet, setShowBottomSheet] = useState(false);
  const [bottomSheetCategory, setBottomSheetCategory] = useState<ChartCategory>(selectedCategory);
  const [bottomSheetSubCategory, setBottomSheetSubCategory] = useState<RefineAdditionalSubCategory | null>(null);

  const bottomSheetItems = useMemo(() => {
    if (bottomSheetCategory === 'favorite') return favoriteItems;
    // 재련 추가 재료 카테고리이고 서브카테고리가 선택된 경우
    if (bottomSheetCategory === 'refine_additional' && bottomSheetSubCategory) {
      return getItemsBySubCategory(bottomSheetSubCategory);
    }
    if (bottomSheetCategory === 'engraving') return sortByPriceDesc(getItemsByCategory('engraving'), itemQuotes);
    return getItemsByCategory(bottomSheetCategory);
  }, [bottomSheetCategory, bottomSheetSubCategory, favoriteItems, itemQuotes]);

  // 카테고리 탭 → 시트 열기
  const handleMobileCategoryClick = (cat: ChartCategory) => {
    onSelectCategory(cat); // 선택된 카테고리 업데이트 (테두리 색 변경)
    setBottomSheetCategory(cat);
    // 재련 추가 재료가 아닌 경우 서브카테고리 초기화
    if (cat !== 'refine_additional') {
      setBottomSheetSubCategory(null);
      onSelectSubCategory(null);
    }
    setShowBottomSheet(true);
  };

  const handleMobileSubCategoryClick = (subCat: RefineAdditionalSubCategory) => {
    setBottomSheetSubCategory(subCat);
    onSelectSubCategory(subCat);
  };

  // 시트에서 아이템 선택 — 시트는 열어 둔 채로(위 차트를 보며 바꿔 본다)
  const handleBottomSheetItemSelect = (item: TrackedItem) => {
    if (selectedCategory !== bottomSheetCategory) onSelectCategory(bottomSheetCategory);
    onSelectItem(item);
  };

  if (!selectedItem) {
    return null;
  }

  const TAB_ORDER: ChartCategory[] = CATEGORY_ORDER;
  const sheetIcon = (cat: ChartCategory) =>
    cat === 'favorite' ? <StarIcon size={24} /> : CATEGORY_ICON[cat] ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={CATEGORY_ICON[cat]} style={categoryBgStyle(cat)} alt="" decoding="async" />
    ) : null;

  return (
    <div>
      {/* 카테고리 탭 - 모바일 — 대표 이미지(즐겨찾기는 별) + 이름 알약. 누르면 아래에서 아이템 시트가 올라온다 */}
      <div className={mStyles.tabs}>
        {TAB_ORDER.map((cat) => {
          const active = selectedCategory === cat;
          const tab = (
            <button
              key={cat}
              type="button"
              className={`${mStyles.tab} ${active ? mStyles.tabActive : ''}`}
              style={catVars(cat)}
              onClick={() => handleMobileCategoryClick(cat)}
              aria-pressed={active}
            >
              {cat === 'favorite' ? (
                <span className={mStyles.tabStar}><StarIcon size={18} /></span>
              ) : categoryStack(cat) ? (
                <span className={`${mStyles.tabIcon} ${mStyles.stackBox}`}>{categoryStack(cat)}</span>
              ) : CATEGORY_ICON[cat] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className={mStyles.tabIcon} src={CATEGORY_ICON[cat]} style={categoryBgStyle(cat)} alt="" decoding="async" />
              )}
              {styleOf(cat).label}
              {cat === 'favorite' && <span className={mStyles.tabCount}>{favoriteItems.length}</span>}
            </button>
          );
          if (cat !== 'favorite') return tab;
          // 즐겨찾기 탭 — 오른쪽에 붙은 편집(연필) 버튼
          return (
            <span key={cat} className={mStyles.tabGroup}>
              {tab}
              <button type="button" className={mStyles.tabEdit} onClick={onOpenFavoritePicker} aria-label="즐겨찾기 편집">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></svg>
              </button>
            </span>
          );
        })}
      </div>

      {/* 바텀시트 - 모바일 아이템 선택.
          1줄: 손잡이 · 카테고리 · 닫기 / 2줄: 기간 · 단일/4분할 / 본문: 2줄 가로 넘김 아이템(아이콘 + 이름).
          점 표시·비교선·처음 볼 아이템은 차트 아래 막대(표시 설정)로 옮겼다 — 여기 톱니는 없앴다.
          배경을 막지 않는다(backdrop 없음) — 시트를 연 채로 아이템을 바꿔 가며 위 차트를 본다. */}
      <Offcanvas
        show={showBottomSheet}
        onHide={() => setShowBottomSheet(false)}
        placement="bottom"
        backdrop={false}
        scroll={true}
        className={mStyles.sheet}
        style={{
          ...catVars(bottomSheetCategory),
          height: 'auto',
          // 낮게 — 시트를 연 채로 위 차트를 보며 아이템을 바꾼다(아이템은 2줄 가로 넘김)
          maxHeight: '42vh',
          // 하단 앵커 광고가 떠 있으면 그만큼 위로 올려 버튼이 안 가리게 함 (AdLayout이 변수 설정)
          bottom: 'var(--mobile-anchor-h, 0px)',
        }}
      >
        <div className={mStyles.handle} aria-hidden="true" />
        <div className={mStyles.sheetHead}>
          <span className={mStyles.sheetTitle}>
            {sheetIcon(bottomSheetCategory)}
            {styleOf(bottomSheetCategory).label}
          </span>
          {bottomSheetCategory === 'favorite' && (
            <button type="button" className={mStyles.sheetEdit} onClick={onOpenFavoritePicker}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" /></svg>
              편집
            </button>
          )}
          <button type="button" className={mStyles.closeBtn} onClick={() => setShowBottomSheet(false)} aria-label="닫기">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>
        <div className={mStyles.controls}>
          <div className={`${mStyles.seg} ${mStyles.segGrow}`} role="group" aria-label="기간">
            {(['1m', '2m', '3m', 'all'] as PeriodOption[]).map((period) => {
              const on = !eventRangeActive && selectedPeriod === period;
              return (
                <button
                  key={period}
                  type="button"
                  className={`${mStyles.segBtn} ${on ? mStyles.segBtnActive : ''}`}
                  onClick={() => setSelectedPeriod(period)}
                  aria-pressed={on}
                >
                  {periodLabels[period]}
                </button>
              );
            })}
          </div>
          <div className={mStyles.seg} role="group" aria-label="보기">
            <button
              type="button"
              className={`${mStyles.segBtn} ${!isGridView ? mStyles.segBtnActive : ''}`}
              onClick={() => isGridView && onToggleGridView()}
              aria-pressed={!isGridView}
            >
              단일
            </button>
            <button
              type="button"
              className={`${mStyles.segBtn} ${isGridView ? mStyles.segBtnActive : ''}`}
              onClick={() => !isGridView && onToggleGridView()}
              aria-pressed={isGridView}
            >
              4분할
            </button>
          </div>
        </div>
        <Offcanvas.Body className={mStyles.body}>
          {/* 서브카테고리 선택 - 모바일 (재련 추가 재료만) */}
          {bottomSheetCategory === 'refine_additional' && (
            <div className={mStyles.subTabs} role="group" aria-label="보조 재료 종류">
              {(Object.keys(REFINE_ADDITIONAL_SUBCATEGORIES) as RefineAdditionalSubCategory[]).map((subCat) => {
                const on = bottomSheetSubCategory === subCat;
                return (
                  <button
                    key={subCat}
                    type="button"
                    className={`${mStyles.segBtn} ${on ? mStyles.segBtnActive : ''}`}
                    onClick={() => handleMobileSubCategoryClick(subCat)}
                    aria-pressed={on}
                  >
                    {REFINE_ADDITIONAL_SUBCATEGORIES[subCat].label}
                  </button>
                );
              })}
            </div>
          )}

          {/* 아이템 목록 (재련 추가 재료일 경우 서브카테고리 선택 후 표시). 즐겨찾기는 끝에 "+ 추가" */}
          {(bottomSheetCategory !== 'refine_additional' || bottomSheetSubCategory) && (
            <div className={mStyles.grid}>
              {bottomSheetItems.map((item) => {
                const isCurrent = selectedItem.id === item.id && selectedCategory === bottomSheetCategory;
                const isSelected = isCurrent && !tuneMode;
                // 파괴석 · 수호석을 고르면 바로 뒤에 바꿀 수 있는 조율석 2개가 따라 나온다 (교환 비율로 매긴 값)
                const subExchange = isCurrent && !isGridView ? tuneExchange : null;
                return (
                  <Fragment key={item.id}>
                  <button
                    type="button"
                    className={`${mStyles.item} ${isSelected ? mStyles.itemActive : ''}`}
                    onClick={() => { selectTune(null); handleBottomSheetItemSelect(item); }}
                    aria-pressed={isSelected}
                  >
                    {/* 모바일은 좁아 가격·등락까지 넣으면 잘린다 — 아이콘 + 이름만. 시세는 위 차트 머리에 나온다 */}
                    {chipIcon(item) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className={mStyles.itemIcon} src={chipIcon(item)} alt="" loading="lazy" decoding="async" />
                    )}
                    <ColoredItemName name={item.name} />
                  </button>
                  {subExchange && subExchange.stones.map((stone, i) => (
                    <button
                      key={stone}
                      type="button"
                      className={`${mStyles.item} ${tuneIndex === i ? mStyles.itemActive : ''}`}
                      onClick={() => selectTune(i)}
                      aria-pressed={tuneIndex === i}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className={mStyles.itemIcon} src={subExchange.images[i]} alt="" loading="lazy" decoding="async" style={iconBgStyle(subExchange.images[i])} />
                      {stone}
                    </button>
                  ))}
                  </Fragment>
                );
              })}
              {bottomSheetCategory === 'favorite' && (
                <button type="button" className={`${mStyles.item} ${mStyles.addItem}`} onClick={onOpenFavoritePicker}>
                  <span className={mStyles.addPlus} aria-hidden="true">+</span>
                  {favoriteItems.length === 0 ? '즐겨찾기에 아이템 추가' : '아이템 추가'}
                </button>
              )}
            </div>
          )}
        </Offcanvas.Body>
      </Offcanvas>
    </div>
  );
}
