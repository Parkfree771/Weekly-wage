'use client';

import { revalidatePackage } from '@/lib/revalidate-client';
import { ICON_TINTS } from '@/lib/package-icon-tints';
import SharePie from '@/components/package/SharePie';
import { publishStats, fetchStats, seedStatsFromPosts, subscribeStats, wasViewedRecently, markViewed } from '@/lib/package-stats-client';
import { useState, useEffect, useRef, useMemo, useCallback, type ReactNode } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Container } from 'react-bootstrap';
import { useAuth } from '@/contexts/AuthContext';
import { isAdmin } from '@/lib/admin';
// package-service(firestore ~250KB)는 작성자 전용 수정/삭제에서만 쓴다 —
// 정적 import 하면 모든 익명 방문자가 상세 첫 로드에 firestore 를 내려받는다 → 핸들러 안 동적 import
import { isSaleEnded, formatSaleEndShort, formatSalePeriodDateOnly } from '@/lib/package-sale';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { fetchLivePrices, getActiveLivePrices, setLiveOn, liveErrorMessage } from '@/lib/live-prices-client';
import type { PackagePost, PackageType, PackageItem } from '@/types/package';
import {
  calcTicketAverage,
  calcTicketUnitByItemId,
  isTicketItemId,
  DEFAULT_TICKET_TIERS,
  TICKET_TIER_LABELS,
  TICKET_GRADE,
  HELL_GRADES,
  isHellGrade,
  type HellGrade,
  type TicketTiers,
} from '@/lib/hell-reward-calc';
import {
  formatNumber,
  getDisplayOrder,
  CRYSTAL_PER_UNIT_FALLBACK,
  getItemUnitPrice,
  getFixedGemSelectUnitPrice,
  getFixedGemSelectBestUnitPrice,
  getFixedGemSelectBreakdown,
  FIXED_GEM_SELECT_ICON,
  PROCESSED_GEM_BOX_GEM,
  PROCESSED_GEM_BOX_EXTRA_GOLD,
  PROCESSED_GEM_BOX_INFO,
  getProcessedGemBoxUnitPrice,
  getChoiceBoxGold,
  getChoiceBoxBestGold,
  getChoiceBestValue,
  getExpectedBoxBreakdown,
  getExpectedBoxUnitPrice,
  getProbBoxCandidateUnit,
  getProbBoxExpectedGold,
  pickTopNCandidateIds,
  calculateGachaItemGold,
  groupMultiResults,
  isRiftRunId,
  getControllerValueNote,
  CONTROLLER_BASES,
  CONTROLLER_INFUSE_MULT,
  CONTROLLER_MULT_KEY,
  getRiftRunLevel,
  getRiftRunBreakdown,
  peonGoldPerUnit,
  crystalUnitGold,
  packageItemHasPeon,
  type ProbBoxCandidate,
  boxDisplayIcon,
} from '@/lib/package-shared';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import PeonBadge from '@/components/package/PeonBadge';
import { useNoPeon } from '@/components/package/useNoPeon';
import PeonBasisButton from '@/components/package/PeonBasisButton';
import SideSquareAd from '@/components/package/SideSquareAd';
import TicketTierPicker from '@/components/package/TicketTierPicker';
import dynamic from 'next/dynamic';
import styles from '../package.module.css';
import type { PackageComment } from '@/types/package';

/**
 * 확률 상자 후보의 표시 이름.
 * 선택 상자 후보는 등록자가 지정한 선택지를, 묶음 주머니 후보는 내부 구성을 같이 보여준다
 * (표시된 골드가 그 구성 기준이라 뭘로 계산했는지 보이게).
 */
function probBoxCandLabel(cand: ProbBoxCandidate): string {
  if (cand.choiceOptions && cand.choiceOptions.length > 0) {
    const picked = cand.choiceOptions.find((o) => o.itemId === cand.itemId) || cand.choiceOptions[0];
    if (picked.name !== cand.name) return `${cand.name} — ${picked.name}`;
  }
  if (cand.bundleItems && cand.bundleItems.length > 0) {
    const inner = cand.bundleItems.filter((b) => b.quantity > 0).map((b) => `${b.name} ${b.quantity}개`).join(' + ');
    if (inner) return `${cand.name} (${inner})`;
  }
  return cand.name;
}

// 댓글은 firestore 를 정적으로 물고 있다 — dynamic 으로 별도 청크로 밀어내
// 상세 첫 로드 JS 에서 firestore 를 완전히 뺀다 (댓글 자체도 접힌 하단 콘텐츠)
const CommentSection = dynamic(() => import('@/components/package/CommentSection'), {
  ssr: false,
  loading: () => (
    <div style={{ padding: '1rem 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
      댓글 불러오는 중...
    </div>
  ),
});

const ITEM_SHORT_NAMES: Record<string, string> = {
  '운명의 파괴석 결정': '운파결',
  '운명의 수호석 결정': '운수결',
  '운명의 파괴석': '운파',
  '운명의 수호석': '운수',
  '운명의 돌파석': '운돌',
  '위대한 운명의 돌파석': '위대한 운돌',
  '운명의 파편': '운명의 파편',
  '용암의 숨결': '용숨',
  '빙하의 숨결': '빙숨',
  '아비도스 융화 재료': '아비도스',
  '장인의 야금술 : 3단계': '야금술3',
  '장인의 야금술 : 4단계': '야금술4',
  '장인의 재봉술 : 3단계': '재봉술3',
  '장인의 재봉술 : 4단계': '재봉술4',
  '어빌리티스톤 키트': '어빌리티스톤 키트',
  '영웅/희귀 젬 상자': '젬 상자',
  '영웅·희귀 젬 랜덤 상자': '젬 상자',
  '영웅 젬 랜덤 상자': '젬 랜덤',
  '상급 아비도스 융화 재료': '상비도스',
  '천상 도전권': '천상권',
  '나락 전설 티켓': '나락 전설 티켓',
  '지옥 전설 티켓': '지옥 전설 티켓',
  // 이름을 정리하기 전에 올라온 글(저장된 name 은 등록 당시 그대로)과 정리 후 이름을 둘 다 받는다
  '파결+수결 묶음 주머니': '파결+수결',
  '파괴석·수호석 결정 묶음': '파결+수결',
  '파결·수결 묶음': '파결+수결',
  '파괴/수호 결정 선택': '파결/수결',
  '파괴석·수호석 결정 선택': '파결/수결',
  '파결·수결 선택': '파결/수결',
  '파괴석/수호석 선택 주머니': '운파/운수',
  '파괴석·수호석 선택': '운파/운수',
  '용숨/빙숨 선택 상자': '용숨/빙숨',
  '용암·빙하 숨결 선택': '용숨/빙숨',
};

function shortenItemName(name: string): string {
  return ITEM_SHORT_NAMES[name] || name;
}

// 젬 선택지 효과 축약. 긴 쪽부터 치환해야 "아군 피해 강화" 가 "피해" 규칙에 먼저 걸리지 않는다.
const GEM_EFFECT_SHORT: [string, string][] = [
  ['아군 공격 강화', '아공강'],
  ['아군 피해 강화', '아피강'],
  ['보스 피해', '보피'],
  ['추가 피해', '추피'],
  ['낙인력', '낙인'],
];

/**
 * 젬 선택지 이름 축약 — "공격형 질서의 젬 : 불변 (보스 피해/추가 피해)" → "불변 (보피/추피)".
 * 선택지가 12개라 드롭다운으로 렌더되는데, 원문은 폭에 못 들어가 등급(불변/견고…)조차 잘린다.
 * 이름은 게시물 문서에 저장된 값이라 원본 목록을 고쳐도 기존 글에는 반영되지 않으므로 여기서 줄인다.
 */
function shortenGemChoiceName(name: string): string {
  const matched = name.match(/젬\s*:\s*(.+)$/);
  if (!matched) return name;
  let rest = matched[1];
  for (const [long, short] of GEM_EFFECT_SHORT) {
    rest = rest.split(long).join(short);
  }
  return rest;
}


function getTypeBadgeClass(type: PackageType): string {
  if (type === '3+1') return styles.typeBadge31;
  if (type === '2+1') return styles.typeBadge21;
  if (type === '3+보너스') return styles.typeBadge31;
  if (type === '핫딜샵') return styles.typeBadge31;
  if (type === '가챠') return styles.typeBadgeGacha;
  return styles.typeBadgeNormal;
}

/** 패키지 가격 — 블크 결제 패키지는 블크로 표기 (갤러리 카드·앱 상세와 동일) */
function PriceValue({ post }: { post: PackagePost }) {
  if (post.priceCurrency === 'blueCrystal' && post.blueCrystalPrice) {
    return (
      <span className={styles.resultRowValue}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading="lazy" decoding="async" src="/blue.webp" alt="블루 크리스탈" className={styles.goldIconInline} />
        {formatNumber(post.blueCrystalPrice)}
      </span>
    );
  }
  return (
    <span className={styles.resultRowValue}>{formatNumber(post.royalCrystalPrice)}원</span>
  );
}

/** 골드 값 — 갤러리 카드와 같은 형식 ("= [골드아이콘] 42,000") */
function GoldValue({ v }: { v: number }) {
  return (
    <span className={styles.resultRowValueGold}>
      ={' '}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.goldIconInline} />
      {formatNumber(v)}
    </span>
  );
}

/** 이득률 — 갤러리 카드(BenefitPct)와 같은 형태. 상자 없이 색·크기·입체감만으로 세운다 */
function BenefitBadge({ v }: { v: number }) {
  return (
    <span className={`${styles.resultBenefitBadge} ${v >= 0 ? styles.resultBenefitUp : styles.resultBenefitDown}`}>
      {v >= 0 ? '+' : ''}{v.toFixed(1)}%
    </span>
  );
}

// 티켓 층 선택 — 글에 해당 티켓이 있을 때만 그 항목을 그린다. 큐브 티켓은 영웅 층을 따른다.
const TICKET_TIERS_LS_KEY = 'pkgTicketTiers';
type TicketTierKey = 'hellLegendary' | 'hellHeroic' | 'narakLegendary';
const TICKET_TIER_KEY: Record<string, TicketTierKey> = {
  'fixed_hell-legendary-ticket': 'hellLegendary',
  'fixed_hell-heroic-ticket': 'hellHeroic',
  'fixed_cube-ticket': 'hellHeroic',
  'fixed_naraka-legendary-ticket': 'narakLegendary',
};
// 전투력 구간 라벨 — 그 구간의 전투력 하한 (지옥 보상 페이지 버튼과 같은 숫자)
const HELL_GRADE_LABELS = HELL_GRADES.map(({ powerMin }) => powerMin.toLocaleString('ko-KR'));
const isValidTier = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < TICKET_TIER_LABELS.length;
function readTicketTiers(): TicketTiers {
  try {
    const raw = localStorage.getItem(TICKET_TIERS_LS_KEY);
    if (!raw) return DEFAULT_TICKET_TIERS;
    const o = JSON.parse(raw);
    return {
      hellLegendary: isValidTier(o?.hellLegendary) ? o.hellLegendary : DEFAULT_TICKET_TIERS.hellLegendary,
      hellHeroic: isValidTier(o?.hellHeroic) ? o.hellHeroic : DEFAULT_TICKET_TIERS.hellHeroic,
      narakLegendary: isValidTier(o?.narakLegendary) ? o.narakLegendary : DEFAULT_TICKET_TIERS.narakLegendary,
      // 전투력 구간 — 저장값이 없으면(예전 설정) 기본 구간
      grade: isHellGrade(o?.grade) ? o.grade : TICKET_GRADE,
    };
  } catch {
    return DEFAULT_TICKET_TIERS;
  }
}

/** 보너스/일반 구성품 공용 골드 가치 계산 (choiceBox·crystal·goldOverride·시세 아이템 지원) */
function getPackageItemGold(
  item: PackageItem,
  prices: Record<string, number>,
  goldPerWon: number,
  bcRate: number,
  selectedChoiceItemId?: string,
  selectedChoiceBoxIds?: string[],
  tiers: TicketTiers = DEFAULT_TICKET_TIERS,
  noPeon: boolean = false,
): number {
  const peonGold = peonGoldPerUnit(goldPerWon, noPeon);
  if (item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0) {
    const selected = selectedChoiceBoxIds ?? item.choiceBoxSelectedIds;
    return getChoiceBoxGold(item.choiceBoxCandidates, selected, prices, peonGold) * item.quantity;
  }
  if (item.probBoxCandidates && item.probBoxCandidates.length > 0) {
    return getProbBoxExpectedGold(item.probBoxCandidates, prices, bcRate, tiers, goldPerWon, noPeon) * item.quantity;
  }
  if (isTicketItemId(item.itemId))
    return (bcRate > 0 ? (calcTicketUnitByItemId(item.itemId, prices, bcRate, tiers, noPeon) ?? 0) : (item.goldOverride || 0)) * item.quantity;
  if (PROCESSED_GEM_BOX_GEM[item.itemId])
    return (Object.keys(prices).length > 0 ? getProcessedGemBoxUnitPrice(item.itemId, prices, peonGold) : (item.goldOverride || 0)) * item.quantity;
  if (item.crystalPerUnit && item.crystalPerUnit > 0 && goldPerWon > 0) {
    return crystalUnitGold(item.itemId, item.crystalPerUnit, goldPerWon, noPeon) * item.quantity;
  }
  if (!item.crystalPerUnit && item.itemId.startsWith('crystal_') && goldPerWon > 0) {
    const fallback = CRYSTAL_PER_UNIT_FALLBACK[item.itemId];
    if (fallback) return crystalUnitGold(item.itemId, fallback, goldPerWon, noPeon) * item.quantity;
  }
  if (item.bundleItems && item.bundleItems.length > 0) {
    const perBundleValue = item.bundleItems.reduce((sum, bi) => sum + getItemUnitPrice(bi.itemId, prices, peonGold) * bi.quantity, 0);
    return perBundleValue * item.quantity;
  }
  // 확률표 상자(expected_): 현재 시세 기준 기댓값 재계산 (goldOverride 는 등록 시점 박제값)
  const expectedUnit = getExpectedBoxUnitPrice(item.itemId, prices, peonGold);
  if (expectedUnit !== null) return expectedUnit * item.quantity;
  if (item.goldOverride != null) return item.goldOverride * item.quantity;
  if (item.choiceOptions && item.choiceOptions.length > 0) {
    // 선택된 선택지가 없으면 등록 시 저장된 기본(최고가) 선택지 사용
    const effectiveId = selectedChoiceItemId || item.itemId;
    const qty = item.quantity * (item.choiceOptions.find((c) => c.itemId === effectiveId)?.quantity ?? 1);
    const unit = item.icon === FIXED_GEM_SELECT_ICON
      ? getFixedGemSelectUnitPrice(effectiveId, prices, goldPerWon, noPeon)
      : getItemUnitPrice(effectiveId, prices, peonGold);
    return unit * qty;
  }
  return getItemUnitPrice(item.itemId, prices, peonGold) * item.quantity;
}

/**
 * choiceOptions가 있는 아이템의 "현재 선택된 선택지" 개수.
 * item.quantity = 박스 개수, choiceOptions[i].quantity = 그 선택지의 박스당 개수(미지정 시 1배).
 * 최종 개수 = 박스 개수 × 박스당 개수 — 다른 선택지를 고르면 그 선택지 배수로 재계산된다.
 */
function getEffectiveQty(item: PackageItem, selectedChoiceItemId: string | undefined): number {
  if (!item.choiceOptions || item.choiceOptions.length === 0) return item.quantity;
  const effectiveId = selectedChoiceItemId || item.itemId;
  const perBoxQty = item.choiceOptions.find((c) => c.itemId === effectiveId)?.quantity ?? 1;
  return item.quantity * perBoxQty;
}

type Props = {
  /** 서버에서 이미 읽어온 게시물. 클라이언트에서 같은 문서를 다시 읽지 않는다. */
  initialPost: PackagePost | null;
  /** 서버(ISR)가 같이 읽은 댓글. null 이면 CommentSection 이 직접 읽는다 */
  initialComments?: PackageComment[] | null;
};

export default function PackageDetailPage({ initialPost, initialComments = null }: Props) {
  const params = useParams();
  const router = useRouter();
  const postId = params.postId as string;
  const { user } = useAuth();

  const [post, setPost] = useState<PackagePost | null>(initialPost);
  // 1시간 거래 평균가 — 기본 시세
  const [avgPrices, setAvgPrices] = useState<Record<string, number>>({});
  // 실시간 최저가 — 갤러리와 모듈 캐시(lib/live-prices-client)를 공유해,
  // 갤러리에서 최저가를 켠 채 들어오면 그대로 켜진 상태로 시작한다.
  const [livePrices, setLivePrices] = useState<Record<string, number> | null>(getActiveLivePrices());
  const [liveLoading, setLiveLoading] = useState(false);
  // 현재가 조회 실패 안내 — 몇 초 보여주고 사라진다 (점검 중이면 점검이라고 알린다)
  const [liveError, setLiveError] = useState<string | null>(null);
  // 마력 제어기 가치 기준 — 1개를 마력 주입 몇 회분으로 볼지(CONTROLLER_BASES 중 하나). 시세 표에 실어 계산 전부에 흘려보낸다
  const [controllerMult, setControllerMult] = useState<number>(CONTROLLER_INFUSE_MULT);
  // 이 화면의 모든 계산이 쓰는 시세 — 최저가가 켜져 있으면 평균가 위에 덮는다
  const latestPrices = useMemo(
    () => ({ ...avgPrices, ...(livePrices ?? {}), [CONTROLLER_MULT_KEY]: controllerMult }),
    [avgPrices, livePrices, controllerMult],
  );
  const [choiceSelections, setChoiceSelections] = useState<Record<number, string>>({});
  const [choiceBoxSelections, setChoiceBoxSelections] = useState<Record<number, string[]>>({});
  const [bonusChoiceSelections, setBonusChoiceSelections] = useState<Record<number, string>>({});
  const [bonusChoiceBoxSelections, setBonusChoiceBoxSelections] = useState<Record<number, string[]>>({});
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  // '3+보너스' 보너스 택N: 뷰어가 고른 보너스 구성품 (bonusSelectableCount > 0 일 때만 사용)
  const [bonusCheckedItems, setBonusCheckedItems] = useState<Record<number, boolean>>({});
  // 환율 입력은 문자열로 든다 — number state 면 "16." 같은 타이핑 중간 상태가 지워져 소수(16.5) 입력이 안 된다
  const [detailRateText, setDetailRateText] = useState<string>('');
  // 블크 시세(100블크당 골드) — 환율과 양방향 동기화 (100블크 = 2750원 고정이라 한쪽이 정해지면 다른 쪽도 정해진다)
  const [detailBcText, setDetailBcText] = useState<string>('');
  const detailWonPer100Gold = parseFloat(detailRateText) || 0;
  // 티켓 층 — 기본은 갤러리와 같은 값. 서버 렌더와 첫 화면을 맞추려고 저장값은 마운트 뒤에 읽는다
  const [ticketTiers, setTicketTiers] = useState<TicketTiers>(DEFAULT_TICKET_TIERS);
  useEffect(() => { setTicketTiers(readTicketTiers()); }, []);
  // 페온 가치 제거 — 갤러리 카드와 같은 뷰어 설정(localStorage). 젬·티켓·페온·어빌리티스톤 키트의 페온 몫이 0이 된다
  const [noPeon, setNoPeon] = useNoPeon();
  const updateTicketTier = (key: 'hellLegendary' | 'hellHeroic' | 'narakLegendary', tier: number) => {
    setTicketTiers((prev) => {
      const next = { ...prev, [key]: tier };
      try { localStorage.setItem(TICKET_TIERS_LS_KEY, JSON.stringify(next)); } catch { /* 사생활 모드 */ }
      return next;
    });
  };
  // 전투력 구간 — 티켓 종류와 무관하게 하나만 둔다(내 캐릭터의 구간이라 티켓마다 다를 수 없다)
  const ticketGrade: HellGrade = ticketTiers.grade ?? TICKET_GRADE;
  const updateTicketGrade = (grade: HellGrade) => {
    setTicketTiers((prev) => {
      const next = { ...prev, grade };
      try { localStorage.setItem(TICKET_TIERS_LS_KEY, JSON.stringify(next)); } catch { /* 사생활 모드 */ }
      return next;
    });
  };

  const handleRateInput = (v: string) => {
    setDetailRateText(v);
    const w = parseFloat(v) || 0;
    setDetailBcText(w > 0 ? String(Math.round(275000 / w)) : '');
  };
  const handleBcInput = (v: string) => {
    setDetailBcText(v);
    const b = parseFloat(v) || 0;
    setDetailRateText(b > 0 ? String(Math.round(2750000 / b) / 10) : '');
  };

  // 가챠 state
  const [gachaPhase, setGachaPhase] = useState<'idle' | 'spinning' | 'result'>('idle');
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [winnerIdx, setWinnerIdx] = useState(-1);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [gachaMode, setGachaMode] = useState<'single' | 'multi'>('single');
  const [multiResults, setMultiResults] = useState<number[]>([]);
  const [multiRevealCount, setMultiRevealCount] = useState(0);
  const [multiHighlights, setMultiHighlights] = useState<number[]>([]);
  // 가챠 제외 아이템 (제외 시 골드 0으로 계산, 확률은 유지)
  const [gachaExcluded, setGachaExcluded] = useState<Record<number, boolean>>({});

  const isOwner = user && post && (user.uid === post.authorUid || isAdmin(user.email));

  useEffect(() => {
    // fetchLatestPrices 는 모듈 메모리 캐시가 있어 갤러리 ↔ 상세 왕복 시 재요청이 없다
    fetchLatestPrices()
      .then((data) => setAvgPrices(data))
      .catch((err) => console.error('가격 데이터 로딩 실패:', err));
  }, []);

  // 최저가 버튼 — 갤러리와 같은 동작. 쿨다운 안이면 fetchLivePrices 가 캐시를 곧바로 돌려준다
  const applyLivePrices = useCallback(async () => {
    if (liveLoading) return;
    // 켜져 있으면 끈다(평균가로 복귀). 캐시는 그대로 남아 다시 켤 때 10분 안이면 조회하지 않는다
    if (livePrices) {
      setLiveOn(false);
      setLivePrices(null);
      return;
    }
    setLiveLoading(true);
    try {
      const prices = await fetchLivePrices();
      if (prices) {
        setLiveOn(true);
        setLivePrices(prices);
      }
    } catch (err) {
      console.error('현재가 조회 실패:', err);
      setLiveError(liveErrorMessage(err));
      setTimeout(() => setLiveError(null), 5000);
    } finally {
      setLiveLoading(false);
    }
  }, [liveLoading, livePrices]);

  // 헤더 오른쪽 위 계산 기준 버튼 묶음 — 최저가 + 페온 제거.
  // 가챠·일반 상세 두 헤더가 같이 쓰고, 생김새는 갤러리 컨트롤 바와 같다.
  const renderLiveBtn = () => (
    <div className={styles.basisGroup}>
    <button
      type="button"
      className={`${styles.liveBtn} ${styles.detailLiveBtn} ${livePrices ? styles.liveBtnOn : ''} ${liveLoading ? styles.liveSpinning : ''}`}
      onClick={applyLivePrices}
      disabled={liveLoading}
      aria-label={livePrices ? '현재가(거래소 최저 매물가)로 계산 중 — 누르면 1시간 평균가로 돌아갑니다' : '현재가(거래소 최저 매물가)로 계산'}
    >
      <svg
        className={styles.liveIcon}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.5 12a8.5 8.5 0 0 0-14.6-5.9L3 9" />
        <path d="M3 3.5V9h5.5" />
        <path d="M3.5 12a8.5 8.5 0 0 0 14.6 5.9L21 15" />
        <path d="M21 20.5V15h-5.5" />
      </svg>
      <span className={styles.liveLabel}>{livePrices ? '10분 현재가' : '1시간 평균가'}</span>
      <i className={styles.liveDot} />
      <span className={styles.basisTip} aria-hidden="true">
        <strong className={styles.basisTipHead}>
          {livePrices ? '10분 현재가' : '1시간 평균가'}
        </strong>
        {livePrices ? '거래소 최저 매물가 · 10분마다 갱신 · 누르면 1시간 평균가로 돌아갑니다' : '1시간 거래 평균가 · 누르면 현재가로 계산합니다'}
      </span>
    </button>
    <PeonBasisButton active={noPeon} onChange={setNoPeon} className={styles.detailLiveBtn} />
    </div>
  );

  // 마력 제어기 가치 기준 고르기 — 구성품 목록의 제어기 칸 안에 버튼 세 개(선택형 구성품의 선택지 버튼과 같은 모양).
  // 고르면 이 화면의 모든 제어기 값이 그 배수로 다시 계산된다. 계산 근거는 버튼과 칸에 마우스를 올리면 나온다
  const controllerBasis = CONTROLLER_BASES.find((b) => b.mult === controllerMult);
  const isControllerItem = (itemId?: string) => !!itemId && itemId.startsWith('calc-controller');
  const controllerPicker = (itemId?: string) => (isControllerItem(itemId) ? (
    <>
      <div className={styles.itemCardChoices} role="group" aria-label="마력 제어기 1개를 마력 주입 몇 회분으로 볼지">
        {CONTROLLER_BASES.map((b) => (
          <button
            key={b.mult}
            type="button"
            className={`${styles.itemCardChoiceBtn} ${b.mult === controllerMult ? styles.itemCardChoiceBtnActive : ''}`}
            aria-pressed={b.mult === controllerMult}
            title={`${b.goal}${String.fromCharCode(10)}${b.reason}`}
            onClick={(e) => { e.stopPropagation(); setControllerMult(b.mult); }}
          >
            주입 {b.mult}회
          </button>
        ))}
      </div>
      {controllerBasis && <div className={styles.itemCardNameNote}>{controllerBasis.label} · {controllerBasis.goal}</div>}
    </>
  ) : null);

  // 참조를 고정해 환율 타이핑 등 부모 리렌더마다 CommentSection(memo)이 다시 그려지지 않게 한다
  const handleCommentCountChange = useCallback((delta: number) => {
    setPost((prev) =>
      prev ? { ...prev, commentCount: (prev.commentCount || 0) + delta } : null,
    );
  }, []);

  // 조회수 중복 전송 방지 — postId 기준 (같은 컴포넌트 인스턴스로 다른 글에 진입해도 각각 집계)
  const viewCountedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!postId) return;
    const load = async () => {
      try {
        const data = initialPost;
        if (data) {
          // 서버(ISR)가 내려준 집계를 먼저 심는다 — 낡은 응답이 숫자를 뒤로 돌리지 못하게
          seedStatsFromPosts([data]);
          // 클라이언트 내비게이션으로 다른 글에 진입한 경우 post 상태 동기화
          // (useState 초기값은 최초 마운트에만 반영되므로 여기서 반드시 갱신)
          setPost(data);
          const initial: Record<number, string> = {};
          const initialChecked: Record<number, boolean> = {};
          const initialChoiceBox: Record<number, string[]> = {};
          data.items.forEach((item, idx) => {
            if (item.choiceOptions && item.choiceOptions.length > 0) {
              initial[idx] = item.itemId;
            }
            if (item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0) {
              initialChoiceBox[idx] = item.choiceBoxSelectedIds && item.choiceBoxSelectedIds.length > 0
                ? item.choiceBoxSelectedIds
                : item.choiceBoxCandidates.slice(0, item.choiceBoxPickCount || 1).map((c) => c.id);
            }
            initialChecked[idx] = true;
          });
          const bonusInitial: Record<number, string> = {};
          const bonusInitialChoiceBox: Record<number, string[]> = {};
          const bonusInitialChecked: Record<number, boolean> = {};
          // 보너스 택N: 시세 로드 후 재계산 effect가 최고가 N개를 확정한다 (메인 N선택과 동일한 원칙)
          const bonusSelectable = !!(data.bonusSelectableCount && data.bonusSelectableCount > 0);
          (data.bonusItems || []).forEach((item, idx) => {
            if (item.choiceOptions && item.choiceOptions.length > 0) {
              bonusInitial[idx] = item.itemId;
            }
            if (item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0) {
              bonusInitialChoiceBox[idx] = item.choiceBoxSelectedIds && item.choiceBoxSelectedIds.length > 0
                ? item.choiceBoxSelectedIds
                : item.choiceBoxCandidates.slice(0, item.choiceBoxPickCount || 1).map((c) => c.id);
            }
            bonusInitialChecked[idx] = !bonusSelectable;
          });
          // N선택: 시세 로드 후 재계산 effect가 최고가 N개를 확정 (시세 없는 시점의 goldOverride 기반 오선택 방지)
          if (data.selectableCount && data.selectableCount > 0) {
            data.items.forEach((_, idx) => {
              initialChecked[idx] = false;
            });
          }
          setChoiceSelections(initial);
          setChoiceBoxSelections(initialChoiceBox);
          setBonusChoiceSelections(bonusInitial);
          setBonusChoiceBoxSelections(bonusInitialChoiceBox);
          setCheckedItems(initialChecked);
          setBonusCheckedItems(bonusInitialChecked);
          if (data.goldPerWon && data.goldPerWon > 0) {
            const won = Math.round(1000 / data.goldPerWon) / 10;
            setDetailRateText(String(won));
            setDetailBcText(won > 0 ? String(Math.round(275000 / won)) : '');
          }
          if (viewCountedFor.current !== postId && wasViewedRecently(postId)) {
            // 24시간 내 재방문 — 조회 POST 는 생략한다(서버가 어차피 안 세는 요청이다).
            // 대신 집계는 반드시 따로 받아온다. 예전엔 이 경우 최신값을 받을 길이 아예 없어서
            // 재방문자는 ISR 스냅샷 숫자에 갇혔다(따봉을 눌러도 반영이 안 되는 것처럼 보인 원인).
            viewCountedFor.current = postId;
            fetchStats([postId]);
          } else if (viewCountedFor.current !== postId) {
            viewCountedFor.current = postId;
            // 응답 stats = 이 글의 최신 조회·따봉·흠. ISR 스냅샷 숫자를 덮어쓴다 — 추가 조회 없음
            fetch('/api/package/view', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ postId }),
            })
              .then((res) => (res.ok ? res.json() : null))
              .then((json) => {
                if (!json?.ok) return;
                // 서버 쿠키와 같은 사실을 localStorage 에도 남긴다 — 다음 24시간 재방문의 POST 생략용
                markViewed(postId);
                const st = json.stats;
                if (!st) return;
                // 세션 캐시에도 올린다 — 뒤로 가서 목록으로 돌아갔을 때 숫자가 되돌아가지 않게(요청 0)
                publishStats(postId, st);
                setPost((prev) =>
                  prev && prev.id === postId
                    ? { ...prev, viewCount: st.viewCount, likeCount: st.likeCount, sosoCount: st.sosoCount }
                    : prev,
                );
              })
              .catch(() => {});
          }
        }
      } catch (err) {
        console.error('게시물 로딩 실패:', err);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, initialPost]);

  // 집계가 갱신되면(내 표·조회 응답·재방문 조회) 화면의 조회수·반응 숫자도 같이 따라간다.
  useEffect(() =>
    subscribeStats((id, st) => {
      setPost((prev) =>
        prev && prev.id === id && (prev.viewCount !== st.viewCount || prev.likeCount !== st.likeCount || prev.sosoCount !== st.sosoCount)
          ? { ...prev, viewCount: st.viewCount, likeCount: st.likeCount, sosoCount: st.sosoCount }
          : prev,
      );
    }), []);

  // 선택형 아이템: 시세 로드 후 최고가 선택지로 자동 갱신 (등록 시점이 아닌 현재 시세 기준, 이후 뷰어가 직접 변경 가능)
  // 고정형 젬 상자뿐 아니라 일반 choice·선택 상자도 등록 후 시세가 역전되면 저장된 선택이 낮은 아이템일 수 있음
  const autoSelectedPostId = useRef<string | null>(null);
  useEffect(() => {
    if (!post || Object.keys(latestPrices).length <= 1) return;
    if (autoSelectedPostId.current === post.id) return;
    autoSelectedPostId.current = post.id;
    const pickBest = (items: PackageItem[]): Record<number, string> => {
      const updates: Record<number, string> = {};
      items.forEach((item, idx) => {
        if (!item.choiceOptions?.length) return;
        const unit = (id: string) =>
          item.icon === FIXED_GEM_SELECT_ICON
            ? getFixedGemSelectUnitPrice(id, latestPrices, detailGoldPerWon, noPeon)
            : getItemUnitPrice(id, latestPrices, peonGold) * (item.choiceOptions!.find((c) => c.itemId === id)?.quantity ?? 1);
        let bestId = item.itemId;
        let best = unit(bestId);
        for (const c of item.choiceOptions) {
          const v = unit(c.itemId);
          if (v > best) { best = v; bestId = c.itemId; }
        }
        if (bestId !== item.itemId) updates[idx] = bestId;
      });
      return updates;
    };
    // 선택 상자: 현재 시세 기준 가치 상위 N개로 초기 선택 재계산
    const pickBestBox = (items: PackageItem[]): Record<number, string[]> => {
      const updates: Record<number, string[]> = {};
      items.forEach((item, idx) => {
        if (!item.choiceBoxCandidates?.length) return;
        const n = item.choiceBoxPickCount || item.choiceBoxSelectedIds?.length || 1;
        updates[idx] = pickTopNCandidateIds(item.choiceBoxCandidates, n, latestPrices, peonGold);
      });
      return updates;
    };
    const mainUpdates = pickBest(post.items);
    if (Object.keys(mainUpdates).length > 0)
      setChoiceSelections((prev) => ({ ...prev, ...mainUpdates }));
    const bonusUpdates = pickBest(post.bonusItems || []);
    if (Object.keys(bonusUpdates).length > 0)
      setBonusChoiceSelections((prev) => ({ ...prev, ...bonusUpdates }));
    const mainBoxUpdates = pickBestBox(post.items);
    if (Object.keys(mainBoxUpdates).length > 0)
      setChoiceBoxSelections((prev) => ({ ...prev, ...mainBoxUpdates }));
    const bonusBoxUpdates = pickBestBox(post.bonusItems || []);
    if (Object.keys(bonusBoxUpdates).length > 0)
      setBonusChoiceBoxSelections((prev) => ({ ...prev, ...bonusBoxUpdates }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestPrices, post?.id]);

  // 시세 로드 후 N선택 재계산
  useEffect(() => {
    if (!post || !post.selectableCount || post.selectableCount <= 0) return;
    if (Object.keys(latestPrices).length <= 1) return;
    const withValue = post.items.map((item, idx) => {
      // 선택 상자: 현재 시세 기준 최고 조합 (자동 최고가 선택 effect가 같은 조합으로 갱신하므로 표시값과 일치)
      if (item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0) {
        const n = item.choiceBoxPickCount || item.choiceBoxSelectedIds?.length || 1;
        return { idx, value: getChoiceBoxBestGold(item.choiceBoxCandidates, n, latestPrices, peonGold) * item.quantity };
      }
      // 확률 상자: 현재 시세 기준 기댓값
      if (item.probBoxCandidates && item.probBoxCandidates.length > 0) {
        return { idx, value: getProbBoxExpectedGold(item.probBoxCandidates, latestPrices, bcRate, ticketTiers, detailGoldPerWon, noPeon) * item.quantity };
      }
      if (item.goldOverride != null) {
        // 티켓(지옥 보상 평균)·가공 젬·크리스탈 전부 표시 소계와 동일한 동적 단가로 비교
        return { idx, value: getCrystalAdjustedUnit(item) * item.quantity };
      }
      // choice 타입: 현재 시세 최고가 선택지 기준
      if (item.choiceOptions && item.choiceOptions.length > 0) {
        if (item.icon === FIXED_GEM_SELECT_ICON) {
          const qty = item.quantity * (item.choiceOptions.find((c) => c.itemId === item.itemId)?.quantity ?? 1);
          return { idx, value: getFixedGemSelectBestUnitPrice(item.choiceOptions, item.itemId, latestPrices, detailGoldPerWon, noPeon) * qty };
        }
        return { idx, value: getChoiceBestValue(item.choiceOptions, item.itemId, latestPrices, peonGold) * item.quantity };
      }
      return { idx, value: getItemUnitPrice(item.itemId, latestPrices, peonGold) * item.quantity };
    });
    withValue.sort((a, b) => b.value - a.value);
    const newChecked: Record<number, boolean> = {};
    post.items.forEach((_, idx) => { newChecked[idx] = false; });
    withValue.slice(0, post.selectableCount).forEach((v) => {
      newChecked[v.idx] = true;
    });
    setCheckedItems(newChecked);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestPrices, post?.id]);

  // 시세 로드 후 보너스 택N 재계산 — 최고가 N개를 기본 선택 (이후 뷰어가 직접 변경 가능)
  useEffect(() => {
    if (!post || !post.bonusSelectableCount || post.bonusSelectableCount <= 0) return;
    if (!post.bonusItems || post.bonusItems.length === 0) return;
    if (Object.keys(latestPrices).length <= 1) return;
    const withValue = post.bonusItems.map((item, idx) => ({
      idx,
      value: getPackageItemGold(item, latestPrices, detailGoldPerWon, bcRate, bonusChoiceSelections[idx], bonusChoiceBoxSelections[idx], ticketTiers, noPeon),
    }));
    withValue.sort((a, b) => b.value - a.value);
    const newChecked: Record<number, boolean> = {};
    post.bonusItems.forEach((_, idx) => { newChecked[idx] = false; });
    withValue.slice(0, post.bonusSelectableCount).forEach((v) => {
      newChecked[v.idx] = true;
    });
    setBonusCheckedItems(newChecked);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestPrices, post?.id]);

  // 판매 종료 직접 처리 (작성자 본인 + 관리자). 표시만 바꾸고 글·계산·시세 연동은 그대로 둔다.
  const [saleUpdating, setSaleUpdating] = useState(false);
  const handleToggleSaleClosed = async () => {
    if (!post || saleUpdating) return;
    const next = !post.saleClosed;
    if (next && !confirm('판매 종료로 표시할까요? 글은 그대로 남고 시세·계산도 계속 동작합니다.')) return;
    setSaleUpdating(true);
    try {
      const { updatePackagePost } = await import('@/lib/package-service');
      await updatePackagePost(postId, { saleClosed: next });
      setPost({ ...post, saleClosed: next });
      // ISR 캐시된 상세 페이지 즉시 재생성 (다른 방문자에게도 바로 반영)
      revalidatePackage(postId, { home: true });
    } catch (err) {
      console.error('판매 종료 처리 실패:', err);
    } finally {
      setSaleUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('정말 삭제하시겠습니까?')) return;
    try {
      const { deletePackagePost } = await import('@/lib/package-service');
      await deletePackagePost(postId);
      // ISR 캐시된 상세 페이지 즉시 무효화 (다른 방문자에게 삭제된 글이 남지 않도록).
      // 갤러리로 가기 전에 끝내야 한다 — 안 기다리면 방금 지운 글이 든 갤러리 사본을 받아온다
      await revalidatePackage(postId, { home: true });
      router.push('/package');
    } catch (err) {
      console.error('삭제 실패:', err);
    }
  };

  // 판매 상태 표시 — 종료여도 상세·시세·계산은 전부 그대로 동작한다 (과거 패키지 비교용)
  const saleEnded = isSaleEnded(post);
  // 배지는 상태만 짧게 (진행중이면 마감일까지). 전체 기간은 아래 메타 줄로 내려 배지가 길어지지 않게 한다.
  const salePeriodFull = formatSalePeriodDateOnly(post);
  const saleEndShort = formatSaleEndShort(post);
  const saleBadge = saleEnded ? (
    <span className={styles.saleEndedBadge}>판매 종료</span>
  ) : saleEndShort ? (
    <span className={styles.salePeriodBadge}>~{saleEndShort} 판매</span>
  ) : salePeriodFull ? (
    <span className={styles.salePeriodBadge}>판매중</span>
  ) : null;
  // 기간이 지나 자동 종료된 글은 여기서 되돌리지 않는다 (기간 변경은 수정 페이지에서)
  const saleToggleBtn =
    isOwner && (!saleEnded || post?.saleClosed === true) ? (
      <button
        className={styles.saleToggleBtn}
        onClick={handleToggleSaleClosed}
        disabled={saleUpdating}
      >
        {post?.saleClosed === true ? '판매 재개' : '판매 종료'}
      </button>
    ) : null;

  // 가챠 cleanup
  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  // 가챠: 확률 기반 랜덤 선택
  const selectGachaWinner = (items: PackageItem[]): number => {
    const rand = Math.random() * 100;
    let cumulative = 0;
    for (let i = 0; i < items.length; i++) {
      cumulative += items[i].probability || 0;
      if (rand <= cumulative) return i;
    }
    return items.length - 1;
  };

  // 가챠 애니메이션 시작 (1회)
  const startGacha = () => {
    if (!post || gachaPhase !== 'idle') return;
    setGachaMode('single');
    const items = post.items;
    const targetIdx = selectGachaWinner(items);

    setGachaPhase('spinning');
    setWinnerIdx(-1);

    const minCycles = 3;
    const totalSteps = minCycles * items.length + targetIdx + 1;

    let step = 0;
    const tick = () => {
      const currentIdx = step % items.length;
      setHighlightIdx(currentIdx);
      step++;

      if (step > totalSteps) {
        setHighlightIdx(targetIdx);
        setWinnerIdx(targetIdx);
        setGachaPhase('result');
        return;
      }

      const progress = step / totalSteps;
      const interval = 50 + Math.pow(progress, 2.5) * 400;
      spinTimerRef.current = setTimeout(tick, interval);
    };

    tick();
  };

  // 가챠 10회: 동시 출발 + 순차 착지
  const startGachaMulti = () => {
    if (!post || gachaPhase !== 'idle') return;
    const items = post.items;

    const results: number[] = [];
    for (let r = 0; r < 10; r++) results.push(selectGachaWinner(items));

    setGachaMode('multi');
    setGachaPhase('spinning');
    setMultiResults(results);
    setMultiRevealCount(0);
    setMultiHighlights([]);

    const count = items.length;
    const TICK_MS = 35;
    const STAGGER_TICKS = 3; // ~105ms 간격으로 출발
    const CYCLES = 2;

    // 각 롤 데이터 사전 계산
    const rolls = results.map((targetIdx, rollIndex) => {
      const totalPositions = CYCLES * count + targetIdx + 1;
      const totalTicks = Math.round(totalPositions * 2.5);
      return {
        targetIdx,
        startTick: rollIndex * STAGGER_TICKS,
        totalPositions,
        totalTicks,
        landed: false,
      };
    });

    let currentTick = 0;
    let revealCount = 0;

    const masterTick = () => {
      const highlights: number[] = [];
      let allLanded = true;

      for (const roll of rolls) {
        if (currentTick < roll.startTick) {
          allLanded = false;
          continue;
        }

        const elapsed = currentTick - roll.startTick;

        if (elapsed >= roll.totalTicks) {
          if (!roll.landed) {
            roll.landed = true;
            revealCount++;
            setMultiRevealCount(revealCount);
          }
          continue;
        }

        allLanded = false;
        const progress = elapsed / roll.totalTicks;
        const easedProgress = 1 - Math.pow(1 - progress, 2);
        const visualPos = Math.min(
          Math.floor(easedProgress * roll.totalPositions),
          roll.totalPositions - 1,
        );
        highlights.push(visualPos % count);
      }

      setMultiHighlights(highlights);

      if (allLanded) {
        spinTimerRef.current = setTimeout(() => {
          setMultiHighlights([]);
          setGachaPhase('result');
        }, 300);
        return;
      }

      currentTick++;
      spinTimerRef.current = setTimeout(masterTick, TICK_MS);
    };

    masterTick();
  };

  // 가챠 리셋
  const resetGacha = () => {
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    setGachaPhase('idle');
    setHighlightIdx(-1);
    setWinnerIdx(-1);
    setGachaMode('single');
    setMultiResults([]);
    setMultiRevealCount(0);
    setMultiHighlights([]);
  };

  const handleChoiceSelect = (idx: number, choiceItemId: string) => {
    setChoiceSelections((prev) => ({ ...prev, [idx]: choiceItemId }));
  };

  // 선택 상자: 보는 사람이 후보 중 pickCount개까지 자유롭게 골라보는 토글
  const handleChoiceBoxCandidateToggle = (idx: number, candidateId: string) => {
    const item = post?.items[idx];
    if (!item || !item.choiceBoxCandidates) return;
    const pickCount = item.choiceBoxPickCount || 1;
    setChoiceBoxSelections((prev) => {
      const current = prev[idx] || [];
      if (current.includes(candidateId)) {
        return { ...prev, [idx]: current.filter((id) => id !== candidateId) };
      }
      if (current.length < pickCount) {
        return { ...prev, [idx]: [...current, candidateId] };
      }
      // 이미 pickCount개 선택된 상태면 가장 먼저 선택한 후보를 밀어내고 새 후보로 교체
      return { ...prev, [idx]: [...current.slice(1), candidateId] };
    });
  };

  const handleBonusChoiceSelect = (idx: number, choiceItemId: string) => {
    setBonusChoiceSelections((prev) => ({ ...prev, [idx]: choiceItemId }));
  };

  // 보너스 구성품용 선택 상자 토글 (메인 구성품과 동일한 로직, 별도 상태 사용)
  const handleBonusChoiceBoxCandidateToggle = (idx: number, candidateId: string) => {
    const item = post?.bonusItems?.[idx];
    if (!item || !item.choiceBoxCandidates) return;
    const pickCount = item.choiceBoxPickCount || 1;
    setBonusChoiceBoxSelections((prev) => {
      const current = prev[idx] || [];
      if (current.includes(candidateId)) {
        return { ...prev, [idx]: current.filter((id) => id !== candidateId) };
      }
      if (current.length < pickCount) {
        return { ...prev, [idx]: [...current, candidateId] };
      }
      return { ...prev, [idx]: [...current.slice(1), candidateId] };
    });
  };

  const handleToggleCheck = (idx: number) => {
    const sc = post?.selectableCount || 0;
    setCheckedItems((prev) => {
      const isChecked = prev[idx] !== false;
      if (isChecked) {
        return { ...prev, [idx]: false };
      }
      if (sc > 0) {
        const checkedCount = Object.values(prev).filter((v) => v !== false).length;
        if (checkedCount >= sc) {
          // 체크된 것 중 가장 싼 것 해제
          let minIdx = -1;
          let minValue = Infinity;
          Object.entries(prev).forEach(([i, checked]) => {
            if (checked !== false) {
              const val = itemSubtotals[+i] || 0;
              if (val < minValue) { minValue = val; minIdx = +i; }
            }
          });
          if (minIdx >= 0) return { ...prev, [minIdx]: false, [idx]: true };
        }
      }
      return { ...prev, [idx]: true };
    });
  };

  // 보너스 택N 토글 — N개 초과 선택 시 체크된 것 중 가장 싼 보너스를 밀어낸다 (메인 N선택과 동일)
  const handleBonusToggleCheck = (idx: number) => {
    const sc = post?.bonusSelectableCount || 0;
    if (sc <= 0) return;
    setBonusCheckedItems((prev) => {
      const isChecked = prev[idx] !== false;
      if (isChecked) {
        return { ...prev, [idx]: false };
      }
      const checkedCount = Object.values(prev).filter((v) => v !== false).length;
      if (checkedCount >= sc) {
        let minIdx = -1;
        let minValue = Infinity;
        Object.entries(prev).forEach(([i, checked]) => {
          if (checked !== false) {
            const val = bonusItemSubtotals[+i] || 0;
            if (val < minValue) { minValue = val; minIdx = +i; }
          }
        });
        if (minIdx >= 0) return { ...prev, [minIdx]: false, [idx]: true };
      }
      return { ...prev, [idx]: true };
    });
  };

  const getEffectiveItem = (item: PackageItem, idx: number) => {
    if (!item.choiceOptions || !item.choiceOptions.length) return item;
    const selectedId = choiceSelections[idx] || item.itemId;
    const selectedOption = item.choiceOptions.find((c) => c.itemId === selectedId);
    if (selectedOption) {
      return {
        ...item,
        itemId: selectedOption.itemId,
        name: selectedOption.name,
        icon: selectedOption.icon || item.icon,
      };
    }
    return item;
  };

  // 공명의 기운/휴게 물약: 마우스 올리면 균열 1회 보상 기댓값 계산 근거를 툴팁으로 표시
  const riftRunTooltip = (selId: string): string => {
    const level = getRiftRunLevel(selId);
    const bd = getRiftRunBreakdown(level, latestPrices);
    return `${level} 균열 1회 보상 기댓값\n${bd.materials
      .map((m) => `${m.label} ${formatNumber(m.amount)}개 × ${formatNumber(m.unitPrice)}G = ${formatNumber(m.subtotal)}G`)
      .join('\n')}\n합계 ${formatNumber(bd.total)}G\n(실링·젬·편린·할모시 보상강화 기댓값 미포함)`;
  };

  const detailGoldPerWon = detailWonPer100Gold > 0 ? 100 / detailWonPer100Gold : 0;

  // 시세 도착 전에는 구성품 가치가 전부 0 → 이득률이 정확히 -100% 로 그려진다.
  // 잘못된 빨간 배지를 먼저 보여주지 않도록, 이득률 줄은 시세가 온 뒤에만 렌더한다.
  const pricesReady = Object.keys(latestPrices).length > 1;

  // 환율 기반 bcRate (100 블크 = 2750 로크)
  const bcRate = detailGoldPerWon > 0 ? detailGoldPerWon * 2750 : 0;
  // 페온 1개의 골드 — 페온 가치 제거면 0. 젬 단가에 더해지는 페온 몫은 전부 이 값을 지난다
  const peonGold = peonGoldPerUnit(detailGoldPerWon, noPeon);

  // 층별 티켓 1장 가치 — 셀렉트 항목마다 가격을 같이 보여준다. 11층 × 3종, 시세·환율이 바뀔 때만 다시 센다
  const ticketTierPrices = useMemo(() => {
    const table = (mode: 'hell' | 'narak') =>
      TICKET_TIER_LABELS.map((_, i) => (bcRate > 0 ? calcTicketAverage(mode, i, latestPrices, bcRate, true, noPeon, ticketGrade) : 0));
    const hell = table('hell');
    return { hellLegendary: hell, hellHeroic: hell, narakLegendary: table('narak') } as Record<TicketTierKey, number[]>;
  }, [latestPrices, bcRate, noPeon, ticketGrade]);

  // 티켓 아이템 카드 안 층 선택 — 티켓이 아니면 null. 큐브 티켓은 영웅 지옥 층을 같이 쓴다(1장 = 영웅 티켓 1/6)
  const renderTicketTierSelect = (itemId: string, itemName: string) => {
    const key = TICKET_TIER_KEY[itemId];
    if (!key) return null;
    const div = itemId === 'fixed_cube-ticket' ? 6 : 1;
    // 전투력 구간 목록의 가격 — 지금 고른 층에서 구간마다 1장 가치
    const mode = key === 'narakLegendary' ? 'narak' : 'hell';
    const gradePrices = pricesReady && bcRate > 0
      ? HELL_GRADES.map(({ grade }) => calcTicketAverage(mode, ticketTiers[key], latestPrices, bcRate, true, noPeon, grade) / div)
      : [];
    return (
      <div className={styles.itemCardTier} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.35rem' }}>
        <TicketTierPicker
          labels={HELL_GRADE_LABELS}
          prices={gradePrices}
          value={ticketGrade - 1}
          onChange={(i) => updateTicketGrade(HELL_GRADES[i].grade)}
          name={itemName}
          unit=""
          prefix="전투력 "
          head="전투력"
          pillPrice={false}
          title="전투력 구간마다 지옥 보상 수량이 다르다 — 내 캐릭터의 구간"
        />
        <TicketTierPicker
          labels={TICKET_TIER_LABELS}
          prices={pricesReady ? ticketTierPrices[key].map((p) => p / div) : []}
          value={ticketTiers[key]}
          onChange={(t) => updateTicketTier(key, t)}
          name={itemName}
        />
      </div>
    );
  };

  // 가챠 아이템별 골드 — 가챠 애니메이션이 35ms 마다 setState 를 걸어 렌더가 잦으므로
  // 시세·환율이 그대로면 재계산하지 않게 memo 로 고정한다
  const gachaItemGoldsMemo = useMemo(() => {
    if (!post || post.packageType !== '가챠') return [] as number[];
    const rate = detailGoldPerWon > 0 ? detailGoldPerWon * 2750 : 0;
    return post.items.map((item) =>
      calculateGachaItemGold(item, latestPrices, detailGoldPerWon, rate, ticketTiers, noPeon),
    );
  }, [post, latestPrices, detailGoldPerWon, ticketTiers, noPeon]);

  // goldOverride 아이템의 실제 단가 (환율 변경 시 재계산)
  const getCrystalAdjustedUnit = (item: PackageItem): number => {
    // 확률표 상자(expected_): 현재 시세 기준 기댓값 재계산 (goldOverride 는 등록 시점 박제값)
    const expectedUnit = getExpectedBoxUnitPrice(item.itemId, latestPrices, peonGold);
    if (expectedUnit !== null) return expectedUnit;
    // 묶음 주머니: 내부 아이템 시세 합산
    if (item.bundleItems && item.bundleItems.length > 0)
      return item.bundleItems.reduce((sum, bi) => sum + getItemUnitPrice(bi.itemId, latestPrices, peonGold) * bi.quantity, 0);
    // 티켓: 환율 기반 동적 계산 (층은 상세 페이지 선택값)
    if (isTicketItemId(item.itemId))
      return bcRate > 0 ? (calcTicketUnitByItemId(item.itemId, latestPrices, bcRate, ticketTiers, noPeon) ?? 0) : (item.goldOverride || 0);
    // 가공 완료 젬 상자: 연결 젬 실시간 시세(+젬 페온) + 8,100골드
    if (PROCESSED_GEM_BOX_GEM[item.itemId])
      return Object.keys(latestPrices).length > 1
        ? getProcessedGemBoxUnitPrice(item.itemId, latestPrices, peonGold)
        : (item.goldOverride || 0);
    // crystal 아이템 (페온·어빌리티스톤 키트는 페온 가치 제거 시 0)
    if (item.crystalPerUnit && item.crystalPerUnit > 0 && detailGoldPerWon > 0) {
      return crystalUnitGold(item.itemId, item.crystalPerUnit, detailGoldPerWon, noPeon);
    }
    // 기존 패키지 하위 호환: crystalPerUnit 없지만 crystal_ 접두사인 경우
    if (!item.crystalPerUnit && item.itemId.startsWith('crystal_') && detailGoldPerWon > 0) {
      const fallback = CRYSTAL_PER_UNIT_FALLBACK[item.itemId];
      if (fallback) {
        return crystalUnitGold(item.itemId, fallback, detailGoldPerWon, noPeon);
      }
    }
    return item.goldOverride || 0;
  };

  const { totalGold, itemSubtotals } = useMemo(() => {
    if (!post) return { totalGold: 0, itemSubtotals: [] as number[] };
    let total = 0;
    const subtotals: number[] = [];
    post.items.forEach((item, idx) => {
      if (item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0) {
        const selected = choiceBoxSelections[idx] ?? item.choiceBoxSelectedIds ?? [];
        const sub = getChoiceBoxGold(item.choiceBoxCandidates, selected, latestPrices, peonGold) * item.quantity;
        subtotals.push(sub);
        if (checkedItems[idx] !== false) total += sub;
        return;
      }
      // 확률 상자: 시세 × 확률 기댓값
      if (item.probBoxCandidates && item.probBoxCandidates.length > 0) {
        const sub = getProbBoxExpectedGold(item.probBoxCandidates, latestPrices, bcRate, ticketTiers, detailGoldPerWon, noPeon) * item.quantity;
        subtotals.push(sub);
        if (checkedItems[idx] !== false) total += sub;
        return;
      }
      let effectiveItemId = item.itemId;
      if (item.choiceOptions && item.choiceOptions.length > 0) {
        effectiveItemId = choiceSelections[idx] || item.itemId;
      }
      const effectiveQty = getEffectiveQty(item, choiceSelections[idx]);
      if (item.goldOverride != null) {
        const unit = getCrystalAdjustedUnit(item);
        const sub = unit * item.quantity;
        subtotals.push(sub);
        if (checkedItems[idx] !== false) total += sub;
      } else {
        const unitPrice = item.icon === FIXED_GEM_SELECT_ICON
          ? getFixedGemSelectUnitPrice(effectiveItemId, latestPrices, detailGoldPerWon, noPeon)
          : getItemUnitPrice(effectiveItemId, latestPrices, peonGold);
        const sub = unitPrice * effectiveQty;
        subtotals.push(sub);
        if (checkedItems[idx] !== false) total += sub;
      }
    });
    return { totalGold: total, itemSubtotals: subtotals };
  // ticketTiers: 티켓 단가(getCrystalAdjustedUnit)가 층을 읽는다 — 빠지면 층을 바꿔도 소계가 안 움직인다
  // noPeon: 페온 가치 제거도 같은 이유로 넣는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post, choiceSelections, choiceBoxSelections, latestPrices, checkedItems, detailGoldPerWon, ticketTiers, noPeon]);

  // '3+보너스' 전용: 3회 구매 시 1회 지급되는 보너스 구성품 가치 (선택형 보너스는 뷰어의 선택에 따라 재계산)
  const { bonusTotalGold, bonusItemSubtotals } = useMemo(() => {
    if (!post || (post.packageType !== '3+보너스' && post.packageType !== '핫딜샵') || !post.bonusItems || post.bonusItems.length === 0) {
      return { bonusTotalGold: 0, bonusItemSubtotals: [] as number[] };
    }
    const subtotals = post.bonusItems.map((item, idx) =>
      getPackageItemGold(item, latestPrices, detailGoldPerWon, bcRate, bonusChoiceSelections[idx], bonusChoiceBoxSelections[idx], ticketTiers, noPeon),
    );
    // 보너스 택N: 뷰어가 체크한 보너스만 합산 (미설정이면 전체)
    const bonusSelectable = (post.bonusSelectableCount || 0) > 0;
    const total = subtotals.reduce((s, v, idx) => (
      bonusSelectable && bonusCheckedItems[idx] === false ? s : s + v
    ), 0);
    return { bonusTotalGold: total, bonusItemSubtotals: subtotals };
  }, [post, latestPrices, detailGoldPerWon, bcRate, bonusChoiceSelections, bonusChoiceBoxSelections, bonusCheckedItems, ticketTiers, noPeon]);

  if (!post) {
    return (
      <Container fluid style={{ maxWidth: '1100px' }}>
        <div className={styles.detailWrapper}>
          <div className={styles.emptyState}>
            <p className={styles.emptyText}>게시물을 찾을 수 없습니다</p>
            <Link href="/package" className={styles.backLink}>
              &#8592; 목록으로 돌아가기
            </Link>
          </div>
        </div>
      </Container>
    );
  }

  const cashGold = post.royalCrystalPrice * detailGoldPerWon;
  const isBonusPkg = post.packageType === '3+보너스';
  // '핫딜샵': 가격(칸 가격 합)은 글에 저장돼 있고, 전부 구매 시 칸 가치 합 + 보너스 1회
  const isHotDeal = post.packageType === '핫딜샵';

  // 1개 이득률: 보너스 가정 없이 순수 1회 구매 기준 (3+1/2+1과 동일한 원칙)
  const singleBenefit = cashGold > 0 ? ((totalGold - cashGold) / cashGold) * 100 : 0;

  // N+1 / 3+보너스 이득률
  const buyCount = post.packageType === '3+1' ? 3 : post.packageType === '2+1' ? 2 : isBonusPkg ? 3 : 1;
  const getCount = post.packageType === '3+1' ? 4 : post.packageType === '2+1' ? 3 : 1;
  const bundleCash = cashGold * buyCount;
  // '3+보너스': 3회 구매 시 확정 구성품 3배 + 보너스 구성품 1회(고정, 배수 아님)
  const bundleGold = isBonusPkg ? totalGold * 3 + bonusTotalGold : isHotDeal ? totalGold + bonusTotalGold : totalGold * getCount;
  const bundleBenefit = bundleCash > 0 ? ((bundleGold - bundleCash) / bundleCash) * 100 : 0;

  // 구성품 가치 비중 — 댓글 위 섹션이 쓴다. 체크·선택·페온 제거·티켓 층이 바뀌면 소계가 바뀌고
  // 여기도 같이 바뀐다(위 useMemo 들에서 흘러온다). 기준은 이 글의 "답"과 같다:
  //   3+보너스 = 묶음(구성품 3회분 + 보너스), 핫딜 = 칸 + 보너스, 그 외 = 구성품 합.
  const shareBasis = isBonusPkg || isHotDeal ? bundleGold : totalGold;
  const shareBasisLabel = isBonusPkg ? '묶음 가치 (구성품 3회 + 보너스)' : isHotDeal ? '전체 가치 (칸 + 보너스)' : '구성품 가치';
  const shareRows = (() => {
    if (post.packageType === '가챠' || !(shareBasis > 0)) return [];
    const tintOf = (icon?: string | null) => (icon ? ICON_TINTS[icon.split('?')[0]] : undefined);
    const iconOf = (it: PackageItem) => it.icon || it.bundleItems?.[0]?.icon || null;
    const mainMul = isBonusPkg ? 3 : 1;
    // 선택형은 고른 선택지가 아니라 상자(템플릿) 이름·그림으로 — 갤러리 칸과 같게. 뭘 골랐는지는 위 카드 드롭다운에 있다
    const rows = post.items.map((it, idx) => ({
      key: `m${idx}`, name: it.name, icon: (() => { const ic = iconOf(it); return ic ? boxDisplayIcon(ic) : null; })(),
      sub: (itemSubtotals[idx] || 0) * mainMul, on: checkedItems[idx] !== false, peon: packageItemHasPeon(it),
    }));
    if ((isBonusPkg || isHotDeal) && post.bonusItems) {
      const bonusSelectable = (post.bonusSelectableCount || 0) > 0;
      rows.push(...post.bonusItems.map((it, idx) => ({
        key: `b${idx}`, name: `${it.name} (보너스)`, icon: (() => { const ic = iconOf(it); return ic ? boxDisplayIcon(ic) : null; })(),
        sub: bonusItemSubtotals[idx] || 0, on: !(bonusSelectable && bonusCheckedItems[idx] === false), peon: packageItemHasPeon(it),
      })));
    }
    return rows
      .filter((r) => r.on && r.sub > 0)
      .map((r) => ({ ...r, pct: (r.sub / shareBasis) * 100, tint: tintOf(r.icon) }))
      .sort((a, b) => b.sub - a.sub);
  })();

  // 가챠 전용 렌더링
  if (post.packageType === '가챠') {
    const gachaItems = post.items;
    const gachaItemGolds = gachaItemGoldsMemo;
    // 제외 아이템 반영 기대값: 제외된 아이템은 골드 0으로 계산
    const expectedGold = gachaItems.reduce(
      (s, item, i) => s + (gachaExcluded[i] ? 0 : gachaItemGolds[i]) * ((item.probability || 0) / 100), 0,
    );
    const hasExcluded = Object.values(gachaExcluded).some(Boolean);
    // 뽑기 결과용 골드 — 제외한 아이템이 걸리면 0골드 (기대값과 같은 기준)
    const gachaWonGold = (i: number) => (gachaExcluded[i] ? 0 : gachaItemGolds[i]);
    const gachaCashGold = post.royalCrystalPrice * detailGoldPerWon;
    const wonItem = winnerIdx >= 0 ? gachaItems[winnerIdx] : null;
    const wonGold = winnerIdx >= 0 ? gachaWonGold(winnerIdx) : 0;
    const wonBenefit = gachaCashGold > 0 ? ((wonGold - gachaCashGold) / gachaCashGold) * 100 : 0;

    // 기대 효율 — 갤러리 카드의 가챠 표기와 같은 기준 (기대값 대비 현금 골드)
    const expectedBenefit = gachaCashGold > 0
      ? ((expectedGold - gachaCashGold) / gachaCashGold) * 100
      : 0;

    return (
      <Container fluid style={{ maxWidth: '1100px' }}>
        {/* data-basis: 최저가 적용 중이면 버튼 채움색이 갤러리와 같은 선명한 초록이 된다 */}
        <div className={styles.detailWrapper} data-basis={livePrices ? 'live' : 'avg'}>
        {liveError && <div className={styles.liveToast} role="status">{liveError}</div>}
          <Link href="/package" className={styles.backLink}>
            &#8592; 목록으로 돌아가기
          </Link>

          {/* 헤더 — 일반 상세와 같은 구조 (뱃지 줄 · 제목 · 메타) */}
          <div className={styles.detailHeader}>
            <div className={styles.detailBadgeRow}>
              <span className={`${styles.typeBadge} ${styles.typeBadgeGacha}`}>가챠</span>
              {saleBadge}
            </div>
            <h1 className={styles.detailTitle}>{post.title}</h1>
          </div>

          <div className={styles.detailSplitRow}>
            {/* 왼쪽: 계산 결과 */}
            <div className={styles.resultPanel}>
              <div className={styles.detailCard}>
                <h2 className={styles.detailCardHeader}>계산 결과{livePrices && <span className={styles.liveBasisChip}>현재가 기준</span>}{noPeon && <span className={styles.peonExcludedChip}>페온 제외</span>}</h2>

                <div className={styles.resultRow}>
                  <span className={styles.resultRowLabel}>가챠 가격</span>
                  <PriceValue post={post} />
                </div>

                {detailGoldPerWon > 0 && (
                  <div className={styles.resultRow}>
                    <span className={styles.resultCashNum}>
                      {formatNumber(post.royalCrystalPrice)}원
                    </span>
                    <GoldValue v={gachaCashGold} />
                  </div>
                )}

                <div className={styles.resultRow}>
                  <span className={styles.resultRowLabel}>
                    {hasExcluded ? '기대값 (제외 반영)' : '기대값'}
                  </span>
                  <GoldValue v={expectedGold} />
                </div>

                {post.royalCrystalPrice > 0 && (
                  <div className={styles.resultRow}>
                    <span className={styles.resultRowLabel}>원당 골드</span>
                    <span className={styles.gachaExpectedEfficiency}>
                      {formatNumber(expectedGold / post.royalCrystalPrice)} G/원
                    </span>
                  </div>
                )}

                {detailGoldPerWon > 0 && pricesReady && (
                  <div className={styles.resultRow}>
                    <span className={styles.resultRowLabel}>기대 효율</span>
                    <BenefitBadge v={expectedBenefit} />
                  </div>
                )}

                {/* 환율 상자 + 작성자 버튼 — 모바일에서는 한 줄로 붙인다 */}
                <div className={styles.resultFooter}>
                  {/* 환율 — 결과 수치와 섞이지 않게 따로 상자로 분리 */}
                  <div className={styles.resultRateBox}>
                    <span className={styles.resultRateBoxLabel}>환율</span>
                    <div className={styles.resultRateInput}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.resultRateIcon} />
                      <span className={styles.resultRateFixed}>100</span>
                      <span className={styles.resultRateSep}>:</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img loading="lazy" decoding="async" src="/royal.webp" alt="로얄 크리스탈" className={styles.resultRateIcon} />
                      <input
                        type="number"
                        className={styles.resultRateNumber}
                        value={detailRateText}
                        onChange={(e) => handleRateInput(e.target.value)}
                        placeholder="32"
                        min={1}
                        step="any"
                        aria-label="100골드당 원화 환율"
                      />
                    </div>
                    <div className={styles.resultRateBcRow}>
                      <div className={styles.resultRateInput}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src="/blue.webp" alt="블루 크리스탈" className={styles.resultRateIcon} />
                        <span className={styles.resultRateFixed}>100</span>
                        <span className={styles.resultRateSep}>=</span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.resultRateIcon} />
                        <input
                          type="number"
                          className={styles.resultRateNumber}
                          value={detailBcText}
                          onChange={(e) => handleBcInput(e.target.value)}
                          placeholder="16500"
                          min={1}
                          step="any"
                          aria-label="블루 크리스탈 100개당 골드"
                        />
                      </div>
                    </div>
                  </div>

                  {isOwner && (
                    <div className={styles.resultActions}>
                      <div className={styles.resultActionsRight}>
                        {saleToggleBtn}
                        <Link href={`/package/edit/${postId}`} className={styles.editBtn}>
                          수정
                        </Link>
                        <button className={styles.deleteBtn} onClick={handleDelete}>
                          삭제
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 계산 결과 ↔ 아이템 구성 사이에는 광고를 두지 않는다 (2026-09-21).
                  모바일에서 두 카드가 바로 이어지는 자리라 광고가 끼면 한 덩어리로 읽히던 계산
                  흐름이 끊긴다. 이 자리 몫은 아이템 구성 아래 한 자리로 합쳤다. 다시 넣지 말 것. */}

              {/* PC 좌측 250×250 (모바일에서는 CSS 로 숨김) */}
              <SideSquareAd postId={postId} />
            </div>

            {/* 오른쪽: 아이템 구성 + 가챠 시뮬 */}
            <section className={`${styles.itemCardsSection} ${styles.detailCard}`}>
              {/* 계산 기준(최저가·페온 제거)은 구성품 값에 바로 걸리는 설정이라 이 제목 줄에 둔다 */}
              <div className={styles.cardHeaderRow}>
                <h2 className={styles.detailCardHeader}>
                  아이템 구성 ({gachaItems.length}종)
                </h2>
                {renderLiveBtn()}
              </div>

              {/* 제외 안내 */}
              {gachaPhase === 'idle' && (
                <p className={styles.gachaExcludeHint}>
                  아이템을 클릭하면 기대값 계산에서 제외됩니다 (확률은 유지)
                </p>
              )}

              {/* 아이템 그리드 */}
              <div className={styles.gachaGrid}>
            {gachaItems.map((item, idx) => {
              const gold = gachaItemGolds[idx];
              const revealedSlice = multiResults.slice(0, multiRevealCount);
              const isHighlight = gachaPhase === 'spinning' && (
                (gachaMode === 'single' && highlightIdx === idx) ||
                (gachaMode === 'multi' && multiHighlights.includes(idx))
              );
              const isWon = (
                (gachaPhase === 'result' && gachaMode === 'single' && winnerIdx === idx) ||
                (gachaPhase === 'result' && gachaMode === 'multi' && multiResults.includes(idx)) ||
                (gachaPhase === 'spinning' && gachaMode === 'multi' && revealedSlice.includes(idx))
              );
              const isDimmed = gachaPhase === 'result' && (
                (gachaMode === 'single' && winnerIdx !== idx) ||
                (gachaMode === 'multi' && !multiResults.includes(idx))
              );
              const isExcluded = !!gachaExcluded[idx];
              return (
                <div
                  key={idx}
                  className={`${styles.gachaItemCard} ${packageItemHasPeon(item) ? (noPeon ? styles.itemCardPeonOff : styles.itemCardPeon) : ''} ${isHighlight ? styles.gachaItemCardHighlight : ''} ${isWon ? styles.gachaItemCardWon : ''} ${isDimmed ? styles.gachaItemCardDimmed : ''} ${isExcluded && gachaPhase === 'idle' ? styles.gachaItemCardExcluded : ''}`}
                  onClick={() => {
                    if (gachaPhase !== 'idle') return;
                    setGachaExcluded((prev) => ({ ...prev, [idx]: !prev[idx] }));
                  }}
                  style={gachaPhase === 'idle' ? { cursor: 'pointer' } : undefined}
                >
                  <div className={`${styles.gachaCheckbox} ${isWon ? styles.gachaCheckboxActive : ''} ${isExcluded && gachaPhase === 'idle' ? styles.gachaCheckboxExcluded : ''}`}>
                    {isWon && (
                      <svg viewBox="0 0 12 10" className={styles.gachaCheckIcon}>
                        <polyline points="1.5 5 4.5 8 10.5 2" />
                      </svg>
                    )}
                    {isExcluded && gachaPhase === 'idle' && (
                      <svg viewBox="0 0 12 12" className={styles.gachaCheckIcon}>
                        <line x1="2" y1="2" x2="10" y2="10" />
                        <line x1="10" y1="2" x2="2" y2="10" />
                      </svg>
                    )}
                  </div>
                  {(() => {
                    if (gachaMode !== 'multi') return null;
                    const slice = gachaPhase === 'result' ? multiResults : multiResults.slice(0, multiRevealCount);
                    const cnt = slice.filter(r => r === idx).length;
                    return cnt > 1 ? <span className={styles.gachaItemMultiCount}>x{cnt}</span> : null;
                  })()}
                  {item.icon && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img loading="lazy" decoding="async" src={item.icon} alt={item.name} className={styles.gachaItemIcon}
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  )}
                  <div className={styles.gachaItemName}>{item.name}</div>
                  {item.quantity > 1 && (
                    <span className={styles.gachaItemQty}>x{item.quantity}</span>
                  )}
                  <span className={`${styles.gachaProbBadge} ${(item.probability || 0) <= 5 ? styles.gachaProbBadgeRare : ''}`}>
                    {item.probability}%
                  </span>
                  <span className={styles.gachaItemGold}>
                    {isExcluded ? '제외' : (
                      <>
                        {packageItemHasPeon(item) && <PeonBadge off={noPeon} large inline />}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.itemCardGoldIcon} />
                        {formatNumber(gold)}
                      </>
                    )}
                  </span>
                </div>
              );
            })}
              </div>

              {/* 가챠 버튼 (idle 일 때만) */}
              {gachaPhase === 'idle' && (
                <div className={styles.gachaBtnGroup}>
                  <button className={styles.gachaButton} onClick={startGacha}>
                    가챠!
                  </button>
                  <button className={`${styles.gachaButton} ${styles.gachaBtnMulti}`} onClick={startGachaMulti}>
                    10회 가챠!
                  </button>
                </div>
              )}

          {/* 1회 결과 */}
          {gachaPhase === 'result' && gachaMode === 'single' && wonItem && (
            <div className={styles.gachaResult}>
              <div className={styles.gachaResultTitle}>당첨!</div>
              <div className={styles.gachaResultItemName}>
                {wonItem.name} {wonItem.quantity > 1 ? `x${wonItem.quantity}` : ''}
              </div>
              <div className={styles.gachaResultRow}>
                <span className={styles.gachaResultLabel}>골드 가치</span>
                <span className={styles.gachaResultGold}>{formatNumber(wonGold)} G</span>
              </div>
              <div className={styles.gachaResultRow}>
                <span className={styles.gachaResultLabel}>가챠 가격</span>
                <span className={styles.gachaResultValue}>{formatNumber(post.royalCrystalPrice)}원</span>
              </div>
              {detailGoldPerWon > 0 && (
                <>
                  <div className={styles.gachaResultRow}>
                    <span className={styles.gachaResultLabel}>현금 골드</span>
                    <span className={styles.gachaResultValue}>{formatNumber(gachaCashGold)} G</span>
                  </div>
                  <div className={styles.gachaResultRow}>
                    <span className={styles.gachaResultLabel}>이득률</span>
                    <span className={`${styles.gachaResultBenefit} ${wonBenefit >= 0 ? styles.benefitUp : styles.benefitDown}`}>
                      {wonBenefit >= 0 ? '+' : ''}{wonBenefit.toFixed(1)}%
                    </span>
                  </div>
                  <div className={styles.gachaResultRow}>
                    <span className={styles.gachaResultLabel}>확률</span>
                    <span className={styles.gachaResultValue}>{wonItem.probability}%</span>
                  </div>
                </>
              )}
              <button className={styles.gachaRerollButton} onClick={resetGacha}>
                다시 뽑기
              </button>
            </div>
          )}

          {/* 10회 결과 (스피닝 중 진행 표시 + 최종 result) */}
          {((gachaPhase === 'spinning' && gachaMode === 'multi' && multiRevealCount > 0) || (gachaPhase === 'result' && gachaMode === 'multi')) && multiResults.length > 0 && (() => {
            const visibleResults = gachaPhase === 'spinning'
              ? multiResults.slice(0, multiRevealCount)
              : multiResults;
            const grouped = groupMultiResults(visibleResults);
            return (
              <div className={styles.gachaMultiResult}>
                <div className={styles.gachaResultTitle}>
                  {gachaPhase === 'spinning' ? `${multiRevealCount}/10` : '10회 가챠 결과!'}
                </div>
                <div className={styles.gachaMultiTable}>
                  {grouped.map(({ origIdx, count }) => {
                    const item = gachaItems[origIdx];
                    const itemGold = gachaWonGold(origIdx);
                    const lineGold = itemGold * count;
                    return (
                      <div key={origIdx} className={styles.gachaMultiTableRow}>
                        <div className={styles.gachaMultiTableName}>
                          {item.icon && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img loading="lazy" decoding="async" src={item.icon} alt={item.name} className={styles.gachaMultiTableIcon}
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                          )}
                          <span>{item.name}</span>
                          {item.quantity > 1 && <span className={styles.gachaMultiTableQty}>x{item.quantity}</span>}
                        </div>
                        <div className={styles.gachaMultiTableCount}>
                          {count}회
                        </div>
                        <div className={styles.gachaMultiTableGold}>
                          {formatNumber(lineGold)} G
                        </div>
                      </div>
                    );
                  })}
                </div>
                {gachaPhase === 'result' && (
                  <>
                    <div className={styles.gachaMultiTotalRow}>
                      <span className={styles.gachaMultiTotalLabel}>합계</span>
                      <span className={styles.gachaMultiTotalGold}>
                        {formatNumber(multiResults.reduce((sum, idx) => sum + gachaWonGold(idx), 0))} G
                      </span>
                    </div>
                    {detailGoldPerWon > 0 && (() => {
                      const totalWonGold = multiResults.reduce((sum, idx) => sum + gachaWonGold(idx), 0);
                      const totalCash = gachaCashGold * 10;
                      const multiBenefit = totalCash > 0 ? ((totalWonGold - totalCash) / totalCash) * 100 : 0;
                      return (
                        <div className={styles.gachaMultiTotalRow}>
                          <span className={styles.gachaMultiTotalLabel}>10회 이득률</span>
                          <span className={`${styles.gachaResultBenefit} ${multiBenefit >= 0 ? styles.benefitUp : styles.benefitDown}`}>
                            {multiBenefit >= 0 ? '+' : ''}{multiBenefit.toFixed(1)}%
                          </span>
                        </div>
                      );
                    })()}
                    <button className={styles.gachaRerollButton} onClick={resetGacha}>
                      다시 뽑기
                    </button>
                  </>
                )}
              </div>
            );
          })()}
            </section>

          </div>

          {/* 아이템 구성 ↔ 다음 섹션 경계 (모바일 전용, index 1).
              분할 그리드(.detailSplitRow) 안이 아니라 밖으로 뺀다 — 그리드 안에서는 갭(모바일 0.5rem)이
              간격을 정해 버려서 광고가 위아래 카드에 바싹 붙는다. 밖으로 빼면 일반 블록 흐름이라
              .detailAdSlot 의 마진(1.25rem)이 그대로 먹고, 갤러리 목록과 같은 20px 리듬이 된다.
              세로 스택이라 화면상 위치는 그대로(아이템 구성 바로 아래)다. */}
          <div className={`d-block d-md-none ${styles.mobileAdSlot} ${styles.detailAdSlot}`}>
            <AdBanner index={0} />
          </div>

          {/* 댓글 */}
          <CommentSection
            postId={postId}
            commentCount={post.commentCount || 0}
            onCommentCountChange={handleCommentCountChange}
            initialComments={initialComments}
            likeCount={post.likeCount || 0}
            sosoCount={post.sosoCount || 0}
          />

          {/* 댓글 아래에는 광고를 두지 않는다 (2026-09-21) — 글을 다 읽고 대화로 넘어간 자리라
              광고가 대화 흐름을 끊고, 페이지 맨 끝이라 노출 대비 값도 낮다. */}
        </div>
      </Container>
    );
  }

  return (
    <Container fluid style={{ maxWidth: '1100px' }}>
      {/* data-basis: 최저가 적용 중이면 버튼 채움색이 갤러리와 같은 선명한 초록이 된다 */}
      <div className={styles.detailWrapper} data-basis={livePrices ? 'live' : 'avg'}>
        {liveError && <div className={styles.liveToast} role="status">{liveError}</div>}
        <Link href="/package" className={styles.backLink}>
          &#8592; 목록으로 돌아가기
        </Link>

        {/* 헤더 — 뱃지 + 제목. 좌우 분할 위에 전체 폭으로 둔다 (가챠 상세와 같은 구조) */}
        <div className={styles.detailHeader}>
          <div className={styles.detailBadgeRow}>
            <span className={`${styles.typeBadge} ${getTypeBadgeClass(post.packageType)}`}>
              {post.packageType}
            </span>
            {/* 앞 피연산자를 숫자로 두면 selectableCount 가 0 일 때 React 가 그 0 을 그대로 그린다 */}
            {(post.selectableCount ?? 0) > 0 && (
              <span className={`${styles.typeBadge} ${styles.typeBadgeSelect}`}>
                {post.selectableCount}선택
              </span>
            )}
            {saleBadge}
          </div>
          <h1 className={styles.detailTitle}>{post.title}</h1>
        </div>

        <div className={styles.detailSplitRow}>
          {/* 왼쪽: 계산 결과 */}
          <div className={styles.resultPanel}>
            <div className={styles.detailCard}>
              <h2 className={styles.detailCardHeader}>계산 결과{livePrices && <span className={styles.liveBasisChip}>현재가 기준</span>}{noPeon && <span className={styles.peonExcludedChip}>페온 제외</span>}</h2>
              {/* 핵심 수치 — 갤러리 카드와 같은 순서·형식으로 읽히게 맞췄다.
                  가격 → 골드 환산 → 구성품 가치 → 이득률. 환율은 아래 별도 상자로 뺐다. */}
              <div className={styles.resultRow}>
                <span className={styles.resultRowLabel}>패키지 가격</span>
                <PriceValue post={post} />
              </div>

              {/* 환산 줄: 30,000원 = [골드] 37,400 — 라벨 없이 좌우를 맞대 비교되게 둔다 */}
              {detailGoldPerWon > 0 && (
                <div className={styles.resultRow}>
                  <span className={styles.resultCashNum}>
                    {formatNumber(post.royalCrystalPrice)}원
                  </span>
                  <GoldValue v={cashGold} />
                </div>
              )}

              <div className={styles.resultRow}>
                <span className={styles.resultRowLabel}>구성품 가치</span>
                <GoldValue v={totalGold} />
              </div>

              {detailGoldPerWon > 0 && pricesReady && (
                <div className={`${styles.resultRow} ${styles.resultRowKey}`}>
                  <span className={styles.resultRowLabel}>이득률</span>
                  <BenefitBadge v={singleBenefit} />
                </div>
              )}

              {/* N+1 / 3+보너스 구간 */}
              {post.packageType !== '일반' && (
                <>
                  <div className={styles.resultDivider} />
                  <div className={styles.resultRow}>
                    <span className={styles.resultRowLabel}>{isHotDeal ? '전부 구매 (보너스 포함)' : `${post.packageType} 보정`}</span>
                    <GoldValue v={bundleGold} />
                  </div>
                  {detailGoldPerWon > 0 && pricesReady && (
                    <div className={`${styles.resultRow} ${styles.resultRowKey}`}>
                      <span className={styles.resultRowLabel}>{isHotDeal ? '전부 구매 이득률' : `${post.packageType} 이득률`}</span>
                      <BenefitBadge v={bundleBenefit} />
                    </div>
                  )}
                </>
              )}

              {/* 환율 상자 + 작성자 버튼 — 모바일에서는 한 줄로 붙인다 */}
              <div className={styles.resultFooter}>
                {/* 환율 — 결과 수치와 섞이지 않게 따로 상자로 분리 */}
                <div className={styles.resultRateBox}>
                  <span className={styles.resultRateBoxLabel}>환율</span>
                  <div className={styles.resultRateInput}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.resultRateIcon} />
                    <span className={styles.resultRateFixed}>100</span>
                    <span className={styles.resultRateSep}>:</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" decoding="async" src="/royal.webp" alt="로얄 크리스탈" className={styles.resultRateIcon} />
                    <input
                      type="number"
                      className={styles.resultRateNumber}
                      value={detailRateText}
                      onChange={(e) => handleRateInput(e.target.value)}
                      placeholder="32"
                      min={1}
                      step="any"
                      aria-label="100골드당 원화 환율"
                    />
                  </div>
                  <div className={styles.resultRateBcRow}>
                    <div className={styles.resultRateInput}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img loading="lazy" decoding="async" src="/blue.webp" alt="블루 크리스탈" className={styles.resultRateIcon} />
                      <span className={styles.resultRateFixed}>100</span>
                      <span className={styles.resultRateSep}>=</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.resultRateIcon} />
                      <input
                        type="number"
                        className={styles.resultRateNumber}
                        value={detailBcText}
                        onChange={(e) => handleBcInput(e.target.value)}
                        placeholder="16500"
                        min={1}
                        step="any"
                        aria-label="블루 크리스탈 100개당 골드"
                      />
                    </div>
                  </div>
                </div>

                {isOwner && (
                  <div className={styles.resultActions}>
                    <div className={styles.resultActionsRight}>
                      {saleToggleBtn}
                      <Link href={`/package/edit/${postId}`} className={styles.editBtn}>
                        수정
                      </Link>
                      <button className={styles.deleteBtn} onClick={handleDelete}>
                        삭제
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 계산 결과 ↔ 아이템 구성 사이에는 광고를 두지 않는다 (2026-09-21).
                모바일에서 두 카드가 바로 이어지는 자리라 광고가 끼면 한 덩어리로 읽히던 계산
                흐름이 끊긴다. 이 자리 몫은 아이템 구성 아래 한 자리로 합쳤다. 다시 넣지 말 것. */}

            {/* PC 좌측 250×250 (모바일에서는 CSS 로 숨김) */}
            <SideSquareAd postId={postId} />
          </div>

          {/* 오른쪽: 아이템 카드 */}
          <section className={`${styles.itemCardsSection} ${styles.detailCard}`}>
            {/* 계산 기준(최저가·페온 제거)은 구성품 값에 바로 걸리는 설정이라 이 제목 줄에 둔다 */}
            <div className={styles.cardHeaderRow}>
              <h2 className={styles.detailCardHeader}>
                아이템 구성 ({post.items.length}종)
              </h2>
              {renderLiveBtn()}
            </div>
            <div className={styles.itemCardsGrid}>
              {getDisplayOrder(post.items).map((idx) => {
                const item = post.items[idx];
                const effective = getEffectiveItem(item, idx);
                const isFixed = item.goldOverride != null;
                const effectiveItemId =
                  item.choiceOptions && item.choiceOptions.length > 0
                    ? choiceSelections[idx] || item.itemId
                    : item.itemId;
                const unitPrice = isFixed
                  ? getCrystalAdjustedUnit(item)
                  : item.icon === FIXED_GEM_SELECT_ICON
                  ? getFixedGemSelectUnitPrice(effectiveItemId, latestPrices, detailGoldPerWon, noPeon)
                  : getItemUnitPrice(effectiveItemId, latestPrices, peonGold);
                const subtotal = itemSubtotals[idx] || 0;
                const hasChoices = item.choiceOptions && item.choiceOptions.length > 0;
                const isRiftRun = !!hasChoices && isRiftRunId(item.choiceOptions![0].itemId);
                const hasChoiceBox = !!(item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0);
                const choiceBoxSelected = choiceBoxSelections[idx] ?? item.choiceBoxSelectedIds ?? [];
                const hasProbBox = !!(item.probBoxCandidates && item.probBoxCandidates.length > 0);
                // 확률표 상자(영웅 젬 랜덤 상자 등): 내용물·확률·현재 시세를 확률 상자처럼 펼쳐 보여준다
                const expectedRows = getExpectedBoxBreakdown(item.itemId, latestPrices, peonGold);
                const effectiveQty = getEffectiveQty(item, choiceSelections[idx]);

                const isChecked = checkedItems[idx] !== false;

                return (
                  <div
                    key={idx}
                    className={`${styles.itemCard} ${packageItemHasPeon(item) ? (noPeon ? styles.itemCardPeonOff : styles.itemCardPeon) : ''} ${(hasChoices || hasChoiceBox || hasProbBox || expectedRows || isControllerItem(item.itemId)) ? styles.itemCardChoice : ''} ${hasChoiceBox ? styles.itemCardFull : ''} ${!isChecked ? styles.itemCardUnchecked : ''}`}
                    title={isRiftRun ? riftRunTooltip(effectiveItemId) : getControllerValueNote(item.itemId, latestPrices) ?? undefined}
                  >
                    <label className={styles.itemCardCheckLabel} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleCheck(idx)}
                        className={styles.itemCardCheckInput}
                      />
                      <span className={styles.itemCardCheckBox}>
                        {isChecked && (
                          <svg viewBox="0 0 12 10" className={styles.itemCardCheckIcon}>
                            <polyline points="1.5 5 4.5 8 10.5 2" />
                          </svg>
                        )}
                      </span>
                    </label>
                    <div className={styles.itemCardIconWrap}>
                      {/* 페온 배지는 그림 위에 붙는다 — 상자를 relative 로 두어 데스크톱(가운데)·모바일(그리드) 어느 배열에서도 그림을 따라간다 */}
                      <div className={styles.itemCardIconBox}>
                      {item.bundleItems && item.bundleItems.length > 0 ? (
                        <div className={styles.bundleIconStack}>
                          {item.bundleItems.map((bi, biIdx) => (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img loading="lazy" decoding="async" key={biIdx} src={bi.icon} alt={bi.name} className={styles.bundleIconItem}
                              style={{ zIndex: item.bundleItems!.length - biIdx }} />
                          ))}
                        </div>
                      ) : effective.icon && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img loading="lazy" decoding="async"
                          src={effective.icon}
                          alt={effective.name}
                          className={styles.itemCardIcon}
                        />
                      )}
                          </div>
                    </div>
                    <div className={styles.itemCardName}>
                      {item.bundleItems && item.bundleItems.length > 0
                        ? item.bundleItems.map((bi, biIdx) => (
                            <div key={biIdx} className={styles.bundleNameLine}>
                              {shortenItemName(bi.name)} ×{bi.quantity.toLocaleString()}×{item.quantity}
                            </div>
                          ))
                        : hasChoiceBox
                        ? `${item.name} (최대 ${item.choiceBoxPickCount || 1}개 선택)${item.quantity > 1 ? ` ×${item.quantity.toLocaleString()}` : ''}`
                        : hasProbBox
                        ? `${item.name}${item.quantity > 1 ? ` ×${item.quantity.toLocaleString()}` : ''}`
                        : item.icon === FIXED_GEM_SELECT_ICON && hasChoices
                        ? `고정형 영웅 젬 선택 상자 ×${effectiveQty.toLocaleString()}`
                        : `${shortenItemName(effective.name)} ×${effectiveQty.toLocaleString()}`}
                    </div>
                    {/* 계산 방식은 제목에 붙이지 않고 아래 줄로 내린다 — 제목이 두 줄 클램프라
                        같은 줄에 두면 정작 상자 이름이 잘렸다 */}
                    {hasProbBox && <div className={styles.itemCardNameNote}>확률 기댓값</div>}
                    {controllerPicker(item.itemId)}
                    {/* 핫딜샵: 이 칸(상품)의 가격 — 글의 통화 단위 */}
                    {post.packageType === '핫딜샵' && (item.slotPrice || 0) > 0 && (
                      <div className={styles.itemCardNameNote}>
                        칸 가격 {formatNumber(item.slotPrice || 0)}{post.priceCurrency === 'blueCrystal' ? ' 블크' : '원'}
                      </div>
                    )}
                    {renderTicketTierSelect(item.itemId, item.name)}

                    {hasChoices && item.choiceOptions!.length <= 3 && !isRiftRun && (
                      <div className={styles.itemCardChoices}>
                        {item.choiceOptions!.map((choice) => (
                          <button
                            key={choice.itemId}
                            type="button"
                            className={`${styles.itemCardChoiceBtn} ${
                              (choiceSelections[idx] || item.itemId) === choice.itemId
                                ? styles.itemCardChoiceBtnActive
                                : ''
                            }`}
                            onClick={() => handleChoiceSelect(idx, choice.itemId)}
                          >
                            {choice.icon && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img loading="lazy" decoding="async" src={choice.icon} alt={choice.name} className={styles.itemCardChoiceBtnIcon} />
                            )}
                            <span>{shortenGemChoiceName(choice.name)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {hasChoices && (item.choiceOptions!.length > 3 || isRiftRun) && (
                      <select
                        className={styles.itemCardChoiceSelect}
                        value={choiceSelections[idx] || item.itemId}
                        onChange={(e) => handleChoiceSelect(idx, e.target.value)}
                      >
                        {item.choiceOptions!.map((choice) => (
                          <option key={choice.itemId} value={choice.itemId}>
                            {shortenGemChoiceName(choice.name)}
                          </option>
                        ))}
                      </select>
                    )}

                    {hasChoiceBox && (
                      <div className={`${styles.itemCardChoices} ${styles.itemCardChoicesWide}`}>
                        {item.choiceBoxCandidates!.map((cand) => {
                          const isSelected = choiceBoxSelected.includes(cand.id);
                          const candPrice = (cand.itemId ? getItemUnitPrice(cand.itemId, latestPrices, peonGold) : (cand.goldPerUnit || 0)) * cand.quantity;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              className={`${styles.itemCardChoiceBtn} ${isSelected ? styles.itemCardChoiceBtnActive : ''}`}
                              onClick={() => handleChoiceBoxCandidateToggle(idx, cand.id)}
                            >
                              {cand.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img loading="lazy" decoding="async" src={cand.icon} alt={cand.name} className={styles.itemCardChoiceBtnIcon} />
                              )}
                              <span>{cand.name} ×{cand.quantity} ({formatNumber(candPrice)}G)</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {hasProbBox && (
                      <details className={styles.itemCardFold}>
                        {/* 펼치지 않아도 "무엇이 든 상자인지" 보이게 후보 아이콘을 늘어놓는다.
                            아이콘이 없는 후보만 있는 상자는 개수로 대신한다 */}
                        <summary className={styles.itemCardFoldHead}>
                          {(() => {
                            const cands = item.probBoxCandidates!;
                            const shown = cands.filter((c) => c.icon).slice(0, 5);
                            if (shown.length === 0) return `후보 ${cands.length}개`;
                            return (
                              <span className={styles.itemCardFoldIcons}>
                                {shown.map((c) => (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img key={c.id} loading="lazy" decoding="async" src={c.icon} alt={c.name} title={c.name} className={styles.itemCardFoldIcon} />
                                ))}
                                {cands.length > shown.length && (
                                  <span className={styles.itemCardFoldMore}>+{cands.length - shown.length}</span>
                                )}
                              </span>
                            );
                          })()}
                        </summary>
                        <div className={styles.itemCardProbList}>
                        {item.probBoxCandidates!.map((cand) => {
                          const candPrice = getProbBoxCandidateUnit(cand, latestPrices, bcRate, ticketTiers, detailGoldPerWon, noPeon) * cand.quantity;
                          const candLabel = probBoxCandLabel(cand);
                          return (
                            <div
                              key={cand.id}
                              className={styles.itemCardProbRow}
                              title={`${candLabel} ×${cand.quantity} · ${cand.probability}% · ${formatNumber(candPrice)}G`}
                            >
                              {cand.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img loading="lazy" decoding="async" src={cand.icon} alt={cand.name} className={styles.itemCardChoiceBtnIcon} />
                              )}
                              <span className={styles.itemCardProbText}>
                                <span className={styles.itemCardProbName}>{candLabel} ×{cand.quantity}</span>
                                <span className={styles.itemCardProbMeta}>
                                  <span className={styles.itemCardProbPct}>{cand.probability}%</span>
                                  {' · '}
                                  {formatNumber(candPrice)}G
                                </span>
                              </span>
                            </div>
                          );
                        })}
                        </div>
                      </details>
                    )}

                    {expectedRows && (
                      <details className={styles.itemCardFold}>
                        <summary className={styles.itemCardFoldHead}>
                          {(() => {
                            const shown = expectedRows.filter((r) => r.icon).slice(0, 5);
                            if (shown.length === 0) return `구성 ${expectedRows.length}종`;
                            return (
                              <span className={styles.itemCardFoldIcons}>
                                {shown.map((r) => (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img key={r.itemId} loading="lazy" decoding="async" src={r.icon} alt={r.name} title={r.name} className={styles.itemCardFoldIcon} />
                                ))}
                                {expectedRows.length > shown.length && (
                                  <span className={styles.itemCardFoldMore}>+{expectedRows.length - shown.length}</span>
                                )}
                              </span>
                            );
                          })()}
                        </summary>
                        <div className={styles.itemCardProbList}>
                        {expectedRows.map((row) => {
                          const rowLabel = shortenGemChoiceName(row.name);
                          return (
                            <div
                              key={row.itemId}
                              className={styles.itemCardProbRow}
                              title={`${rowLabel} · ${row.probabilityPct}% · ${formatNumber(row.unit)}G`}
                            >
                              {row.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img loading="lazy" decoding="async" src={row.icon} alt={row.name} className={styles.itemCardChoiceBtnIcon} />
                              )}
                              <span className={styles.itemCardProbText}>
                                <span className={styles.itemCardProbName}>{rowLabel}</span>
                                <span className={styles.itemCardProbMeta}>
                                  <span className={styles.itemCardProbPct}>{row.probabilityPct}%</span>
                                  {' · '}
                                  {formatNumber(row.unit)}G
                                </span>
                              </span>
                            </div>
                          );
                        })}
                        </div>
                      </details>
                    )}

                    <div className={styles.itemCardBottom}>
                      {!hasChoiceBox && !hasProbBox && (
                        <div className={styles.itemCardPriceLine}>
                          {expectedRows ? '기댓값 ' : ''}
                          {`${formatNumber(unitPrice)}G`}
                          {' x '}
                          {effectiveQty}개
                        </div>
                      )}
                      <div className={styles.itemCardSubtotal}>
                        {packageItemHasPeon(item) && <PeonBadge off={noPeon} large inline />}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.itemCardGoldIcon} />
                        {formatNumber(subtotal)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

        </div>

        {/* 아이템 구성 ↔ 다음 섹션 경계 (모바일 전용, index 1).
            분할 그리드(.detailSplitRow) 안이 아니라 밖으로 뺀다 — 그리드 안에서는 갭(모바일 0.5rem)이
            간격을 정해 버려서 광고가 위아래 카드에 바싹 붙는다. 밖으로 빼면 일반 블록 흐름이라
            .detailAdSlot 의 마진(1.25rem)이 그대로 먹고, 갤러리 목록과 같은 20px 리듬이 된다.
            세로 스택이라 화면상 위치는 그대로(아이템 구성 바로 아래)다. */}
        <div className={`d-block d-md-none ${styles.mobileAdSlot} ${styles.detailAdSlot}`}>
          <AdBanner index={0} />
        </div>

        {/* 구성품 상세 — 젬 상자류·균열 환산 아이템(공명의 기운/휴게 물약)의 구성·계산 근거 (카드 안에 다 안 들어가는 정보를 여기에 풀어씀) */}
        {(() => {
          const rows: ReactNode[] = [];
          const pushGemRows = (items: PackageItem[], selections: Record<number, string>, keyPrefix: string) => {
            items.forEach((item, idx) => {
              if (item.icon === FIXED_GEM_SELECT_ICON && item.choiceOptions && item.choiceOptions.length > 0) {
                const selId = selections[idx] || item.itemId;
                const sel = item.choiceOptions.find((c) => c.itemId === selId);
                const bd = getFixedGemSelectBreakdown(selId, latestPrices, detailGoldPerWon, noPeon);
                const fixedOpts = sel?.name.match(/\(([^)]+)\)/)?.[1];
                rows.push(
                  <div key={`${keyPrefix}${idx}`} className={styles.gemDetailRow}>
                    <div className={styles.gemDetailTitle}>고정형 영웅 젬 선택 상자 ×{item.quantity.toLocaleString()}</div>
                    <div className={styles.gemDetailLine}>
                      {sel?.name || ''}{fixedOpts ? ` · ${fixedOpts} 고정` : ''} · 초기화 +1
                    </div>
                    <div className={styles.gemCalcTable}>
                      <span>원하는 조합 확정</span>
                      <span className={styles.gemCalcNote}>시세 {formatNumber(bd.base)}G × {bd.multiplier}</span>
                      <span className={styles.gemCalcValue}>+{formatNumber(bd.comboValue)}G</span>
                      <span>초기화 1회 추가</span>
                      <span className={styles.gemCalcNote}>시세 {formatNumber(bd.base)}G × {bd.multiplier}</span>
                      <span className={styles.gemCalcValue}>+{formatNumber(bd.comboValue)}G</span>
                      <span>초기화권 비용</span>
                      <span className={styles.gemCalcNote}>100크리스탈</span>
                      <span className={styles.gemCalcValue}>−{formatNumber(bd.ticketGold)}G</span>
                      <span>젬 페온</span>
                      <span className={styles.gemCalcNote}>12개</span>
                      <span className={styles.gemCalcValue}>{noPeon ? '제거' : `+${formatNumber(bd.peonGold)}G`}</span>
                      <span className={styles.gemCalcTotalLabel}>1개당 가치</span>
                      <strong className={styles.gemCalcTotalValue}>{formatNumber(bd.total)}G</strong>
                    </div>
                  </div>,
                );
              } else if (PROCESSED_GEM_BOX_GEM[item.itemId]) {
                const info = PROCESSED_GEM_BOX_INFO[item.itemId];
                const base = getItemUnitPrice(PROCESSED_GEM_BOX_GEM[item.itemId], latestPrices);
                const gemPeon = getItemUnitPrice(PROCESSED_GEM_BOX_GEM[item.itemId], latestPrices, peonGold) - base;
                rows.push(
                  <div key={`${keyPrefix}${idx}`} className={styles.gemDetailRow}>
                    <div className={styles.gemDetailTitle}>{item.name} ×{item.quantity.toLocaleString()}</div>
                    <div className={styles.gemDetailLine}>
                      구성: {info.gemName} 확정 — {info.options}
                    </div>
                    <div className={styles.gemDetailLine}>
                      계산: {info.gemShort} 시세 {formatNumber(base)}G{noPeon ? ' (젬 페온 제거)' : ` + 젬 페온 12개 ${formatNumber(gemPeon)}G`} + 가공 비용 {formatNumber(PROCESSED_GEM_BOX_EXTRA_GOLD)}G = <strong>{formatNumber(getProcessedGemBoxUnitPrice(item.itemId, latestPrices, peonGold))}G</strong>
                    </div>
                  </div>,
                );
              } else if (item.choiceOptions && item.choiceOptions.length > 0 && isRiftRunId(item.choiceOptions[0].itemId)) {
                // 공명의 기운 / 휴게 물약 — 선택된 레벨의 균열 1회 보상 기댓값 분해
                const selId = selections[idx] || item.itemId;
                const level = getRiftRunLevel(selId);
                const bd = getRiftRunBreakdown(level, latestPrices);
                const baseName = item.name.replace(/\s*\[\d+\]\s*$/, '');
                rows.push(
                  <div key={`${keyPrefix}${idx}`} className={styles.gemDetailRow}>
                    <div className={styles.gemDetailTitle}>{baseName} ×{item.quantity.toLocaleString()}</div>
                    <div className={styles.gemDetailLine}>
                      선택: {level} 균열 — 균열 1회 클리어 보상 기댓값(실측 평균 수급량 × 거래소 시세)으로 환산
                    </div>
                    <div className={styles.gemDetailLine}>
                      계산: {bd.materials.map((m) => `${m.label} ${formatNumber(m.amount)}개 × ${formatNumber(m.unitPrice)}G`).join(' + ')} = <strong>{formatNumber(bd.total)}G</strong> (실링·젬·편린·할모시 보상강화 기댓값 미포함)
                    </div>
                  </div>,
                );
              }
            });
          };
          pushGemRows(post.items, choiceSelections, 'gd-m-');
          pushGemRows(post.bonusItems || [], bonusChoiceSelections, 'gd-b-');
          if (rows.length === 0) return null;
          return (
            <section className={`${styles.itemCardsSection} ${styles.detailCard}`}>
              <h2 className={styles.detailCardHeader}>구성품 상세</h2>
              <div className={styles.gemDetailList}>{rows}</div>
            </section>
          );
        })()}

        {/* 보너스 구성품 (3+보너스 전용, 3회 구매 시 1회 지급) */}
        {(post.packageType === '3+보너스' || post.packageType === '핫딜샵') && post.bonusItems && post.bonusItems.length > 0 && (
          <section className={`${styles.itemCardsSection} ${styles.detailCard}`}>
            <h2 className={styles.detailCardHeader}>
              보너스 구성품 ({post.bonusItems.length}종)
              <span className={styles.detailCardHeaderNote}>
                {post.packageType === '핫딜샵' ? `${post.items.length}칸 전부 구매 시 1회 지급` : '3회 구매 시 1회 지급'}{(post.bonusSelectableCount || 0) > 0 ? ` · ${post.bonusSelectableCount}개 선택` : ''}
              </span>
            </h2>
            <div className={styles.itemCardsGrid}>
              {post.bonusItems.map((item, idx) => {
                const hasChoices = !!(item.choiceOptions && item.choiceOptions.length > 0);
                const isRiftRun = hasChoices && isRiftRunId(item.choiceOptions![0].itemId);
                const hasChoiceBox = !!(item.choiceBoxCandidates && item.choiceBoxCandidates.length > 0);
                const choiceBoxSelected = bonusChoiceBoxSelections[idx] ?? item.choiceBoxSelectedIds ?? [];
                const hasProbBox = !!(item.probBoxCandidates && item.probBoxCandidates.length > 0);
                // 확률표 상자: 내용물·확률·현재 시세 내역 (메인 구성품 카드와 동일)
                const expectedRows = getExpectedBoxBreakdown(item.itemId, latestPrices, peonGold);
                const effectiveChoiceId = bonusChoiceSelections[idx] || item.itemId;
                const effectiveChoice = hasChoices
                  ? item.choiceOptions!.find((c) => c.itemId === effectiveChoiceId)
                  : null;
                const gold = bonusItemSubtotals[idx] || 0;
                const effectiveQty = item.quantity * (effectiveChoice?.quantity ?? 1);
                const bonusSelectable = (post.bonusSelectableCount || 0) > 0;
                const isBonusChecked = bonusCheckedItems[idx] !== false;

                return (
                  <div
                    key={idx}
                    className={`${styles.itemCard} ${packageItemHasPeon(item) ? (noPeon ? styles.itemCardPeonOff : styles.itemCardPeon) : ''} ${(hasChoices || hasChoiceBox || hasProbBox || expectedRows || isControllerItem(item.itemId)) ? styles.itemCardChoice : ''} ${hasChoiceBox ? styles.itemCardFull : ''} ${bonusSelectable && !isBonusChecked ? styles.itemCardUnchecked : ''}`}
                    title={isRiftRun ? riftRunTooltip(effectiveChoiceId) : getControllerValueNote(item.itemId, latestPrices) ?? undefined}
                  >
                    {bonusSelectable && (
                      <label className={styles.itemCardCheckLabel} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isBonusChecked}
                          onChange={() => handleBonusToggleCheck(idx)}
                          className={styles.itemCardCheckInput}
                        />
                        <span className={styles.itemCardCheckBox}>
                          {isBonusChecked && (
                            <svg viewBox="0 0 12 10" className={styles.itemCardCheckIcon}>
                              <polyline points="1.5 5 4.5 8 10.5 2" />
                            </svg>
                          )}
                        </span>
                      </label>
                    )}
                    <div className={styles.itemCardIconWrap}>
                      <div className={styles.itemCardIconBox}>
                      {item.bundleItems && item.bundleItems.length > 0 ? (
                        <div className={styles.bundleIconStack}>
                          {item.bundleItems.map((bi, biIdx) => (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img loading="lazy" decoding="async" key={biIdx} src={bi.icon} alt={bi.name} className={styles.bundleIconItem}
                              style={{ zIndex: item.bundleItems!.length - biIdx }} />
                          ))}
                        </div>
                      ) : (effectiveChoice?.icon || item.icon) && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img loading="lazy" decoding="async"
                          src={effectiveChoice?.icon || item.icon}
                          alt={effectiveChoice?.name || item.name}
                          className={styles.itemCardIcon}
                        />
                      )}
                          </div>
                    </div>
                    <div className={styles.itemCardName}>
                      {item.bundleItems && item.bundleItems.length > 0
                        ? item.bundleItems.map((bi, biIdx) => (
                            <div key={biIdx} className={styles.bundleNameLine}>
                              {shortenItemName(bi.name)} ×{bi.quantity.toLocaleString()}×{item.quantity}
                            </div>
                          ))
                        : hasChoiceBox
                        ? `${item.name} (최대 ${item.choiceBoxPickCount || 1}개 선택)${item.quantity > 1 ? ` ×${item.quantity.toLocaleString()}` : ''}`
                        : hasProbBox
                        ? `${item.name}${item.quantity > 1 ? ` ×${item.quantity.toLocaleString()}` : ''}`
                        : item.icon === FIXED_GEM_SELECT_ICON && hasChoices
                        ? `고정형 영웅 젬 선택 상자 ×${effectiveQty.toLocaleString()}`
                        : `${shortenItemName(effectiveChoice?.name || item.name)} ×${effectiveQty.toLocaleString()}`}
                    </div>
                    {/* 계산 방식은 제목에 붙이지 않고 아래 줄로 내린다 — 제목이 두 줄 클램프라
                        같은 줄에 두면 정작 상자 이름이 잘렸다 */}
                    {hasProbBox && <div className={styles.itemCardNameNote}>확률 기댓값</div>}
                    {controllerPicker(item.itemId)}
                    {renderTicketTierSelect(item.itemId, item.name)}

                    {hasChoices && item.choiceOptions!.length <= 3 && !isRiftRun && (
                      <div className={styles.itemCardChoices}>
                        {item.choiceOptions!.map((choice) => (
                          <button
                            key={choice.itemId}
                            type="button"
                            className={`${styles.itemCardChoiceBtn} ${effectiveChoiceId === choice.itemId ? styles.itemCardChoiceBtnActive : ''}`}
                            onClick={() => handleBonusChoiceSelect(idx, choice.itemId)}
                          >
                            {choice.icon && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img loading="lazy" decoding="async" src={choice.icon} alt={choice.name} className={styles.itemCardChoiceBtnIcon} />
                            )}
                            <span>{shortenGemChoiceName(choice.name)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {hasChoices && (item.choiceOptions!.length > 3 || isRiftRun) && (
                      <select
                        className={styles.itemCardChoiceSelect}
                        value={effectiveChoiceId}
                        onChange={(e) => handleBonusChoiceSelect(idx, e.target.value)}
                      >
                        {item.choiceOptions!.map((choice) => (
                          <option key={choice.itemId} value={choice.itemId}>
                            {shortenGemChoiceName(choice.name)}
                          </option>
                        ))}
                      </select>
                    )}

                    {hasChoiceBox && (
                      <div className={`${styles.itemCardChoices} ${styles.itemCardChoicesWide}`}>
                        {item.choiceBoxCandidates!.map((cand) => {
                          const isSelected = choiceBoxSelected.includes(cand.id);
                          const candPrice = (cand.itemId ? getItemUnitPrice(cand.itemId, latestPrices, peonGold) : (cand.goldPerUnit || 0)) * cand.quantity;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              className={`${styles.itemCardChoiceBtn} ${isSelected ? styles.itemCardChoiceBtnActive : ''}`}
                              onClick={() => handleBonusChoiceBoxCandidateToggle(idx, cand.id)}
                            >
                              {cand.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img loading="lazy" decoding="async" src={cand.icon} alt={cand.name} className={styles.itemCardChoiceBtnIcon} />
                              )}
                              <span>{cand.name} ×{cand.quantity} ({formatNumber(candPrice)}G)</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {hasProbBox && (
                      <details className={styles.itemCardFold}>
                        {/* 펼치지 않아도 "무엇이 든 상자인지" 보이게 후보 아이콘을 늘어놓는다.
                            아이콘이 없는 후보만 있는 상자는 개수로 대신한다 */}
                        <summary className={styles.itemCardFoldHead}>
                          {(() => {
                            const cands = item.probBoxCandidates!;
                            const shown = cands.filter((c) => c.icon).slice(0, 5);
                            if (shown.length === 0) return `후보 ${cands.length}개`;
                            return (
                              <span className={styles.itemCardFoldIcons}>
                                {shown.map((c) => (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img key={c.id} loading="lazy" decoding="async" src={c.icon} alt={c.name} title={c.name} className={styles.itemCardFoldIcon} />
                                ))}
                                {cands.length > shown.length && (
                                  <span className={styles.itemCardFoldMore}>+{cands.length - shown.length}</span>
                                )}
                              </span>
                            );
                          })()}
                        </summary>
                        <div className={styles.itemCardProbList}>
                        {item.probBoxCandidates!.map((cand) => {
                          const candPrice = getProbBoxCandidateUnit(cand, latestPrices, bcRate, ticketTiers, detailGoldPerWon, noPeon) * cand.quantity;
                          const candLabel = probBoxCandLabel(cand);
                          return (
                            <div
                              key={cand.id}
                              className={styles.itemCardProbRow}
                              title={`${candLabel} ×${cand.quantity} · ${cand.probability}% · ${formatNumber(candPrice)}G`}
                            >
                              {cand.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img loading="lazy" decoding="async" src={cand.icon} alt={cand.name} className={styles.itemCardChoiceBtnIcon} />
                              )}
                              <span className={styles.itemCardProbText}>
                                <span className={styles.itemCardProbName}>{candLabel} ×{cand.quantity}</span>
                                <span className={styles.itemCardProbMeta}>
                                  <span className={styles.itemCardProbPct}>{cand.probability}%</span>
                                  {' · '}
                                  {formatNumber(candPrice)}G
                                </span>
                              </span>
                            </div>
                          );
                        })}
                        </div>
                      </details>
                    )}

                    {expectedRows && (
                      <details className={styles.itemCardFold}>
                        <summary className={styles.itemCardFoldHead}>
                          {(() => {
                            const shown = expectedRows.filter((r) => r.icon).slice(0, 5);
                            if (shown.length === 0) return `구성 ${expectedRows.length}종`;
                            return (
                              <span className={styles.itemCardFoldIcons}>
                                {shown.map((r) => (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img key={r.itemId} loading="lazy" decoding="async" src={r.icon} alt={r.name} title={r.name} className={styles.itemCardFoldIcon} />
                                ))}
                                {expectedRows.length > shown.length && (
                                  <span className={styles.itemCardFoldMore}>+{expectedRows.length - shown.length}</span>
                                )}
                              </span>
                            );
                          })()}
                        </summary>
                        <div className={styles.itemCardProbList}>
                        {expectedRows.map((row) => {
                          const rowLabel = shortenGemChoiceName(row.name);
                          return (
                            <div
                              key={row.itemId}
                              className={styles.itemCardProbRow}
                              title={`${rowLabel} · ${row.probabilityPct}% · ${formatNumber(row.unit)}G`}
                            >
                              {row.icon && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img loading="lazy" decoding="async" src={row.icon} alt={row.name} className={styles.itemCardChoiceBtnIcon} />
                              )}
                              <span className={styles.itemCardProbText}>
                                <span className={styles.itemCardProbName}>{rowLabel}</span>
                                <span className={styles.itemCardProbMeta}>
                                  <span className={styles.itemCardProbPct}>{row.probabilityPct}%</span>
                                  {' · '}
                                  {formatNumber(row.unit)}G
                                </span>
                              </span>
                            </div>
                          );
                        })}
                        </div>
                      </details>
                    )}

                    <div className={styles.itemCardBottom}>
                      {!hasChoiceBox && !hasProbBox && (
                        <div className={styles.itemCardPriceLine}>
                          {expectedRows ? `기댓값 ${formatNumber(getCrystalAdjustedUnit(item))}G x ` : ''}
                          {effectiveQty}개
                        </div>
                      )}
                      <div className={styles.itemCardSubtotal}>
                        {packageItemHasPeon(item) && <PeonBadge off={noPeon} large inline />}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.itemCardGoldIcon} />
                        {formatNumber(gold)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 구성품 가치 비중 — 원(상위 6개 + 기타, 조각 안에 그림·%) + 범례(전부, 큰 순). 조각 색은 아이템 그림색.
            체크·선택지·페온 제거·티켓 층을 바꾸면 위 소계가 바뀌고 여기도 같이 바뀐다. */}
        {shareRows.length >= 2 && (
          <section className={`${styles.detailCard} ${styles.shareSection}`} aria-label="구성품 가치 비중">
            <h2 className={styles.detailCardHeader}>구성품 가치 비중</h2>
            <SharePie rows={shareRows} basis={shareBasis} basisLabel={shareBasisLabel} noPeon={noPeon} />
          </section>
        )}

        {/* 비중 섹션과 댓글 사이 — 데스크톱 728×90(공용 단위 galleryBottomDesktop 재사용, 이 페이지의
            유일한 가로 자리라 한 페이지 한 단위 원칙에 어긋나지 않는다) + 모바일 320×50 세 번째 띠(index 2) */}
        <DesktopBannerAd />
        <div className={`d-block d-md-none ${styles.mobileAdSlot} ${styles.detailAdSlot}`}>
          <AdBanner index={1} />
        </div>

        {/* 댓글 섹션 */}
        {post && (
          <CommentSection
            postId={postId}
            commentCount={post.commentCount || 0}
            onCommentCountChange={handleCommentCountChange}
            initialComments={initialComments}
            likeCount={post.likeCount || 0}
            sosoCount={post.sosoCount || 0}
          />
        )}

        {/* 댓글 아래에는 광고를 두지 않는다 (2026-09-21) — 글을 다 읽고 대화로 넘어간 자리라
            광고가 대화 흐름을 끊고, 페이지 맨 끝이라 노출 대비 값도 낮다. */}
      </div>
    </Container>
  );
}
