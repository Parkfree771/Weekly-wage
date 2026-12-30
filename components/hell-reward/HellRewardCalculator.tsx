'use client';

import { Fragment, useEffect, useState } from 'react';
import NextImage from 'next/image';
import styles from '@/app/hell-reward/hell-reward.module.css';
// 상세 패널(카드를 누르면 열리는 화면) 전용 — 페이지 CSS 와 따로 둔다
import dStyles from './HellRewardDetail.module.css';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { useNoPeon } from '@/components/package/useNoPeon';
import PeonBadge from '@/components/package/PeonBadge';
import ParadisePackageCard from './ParadisePackageCard';
import type { PackagePost } from '@/types/package';
import {
  ENGRAVING_IDS,
  TOTAL_ENGRAVINGS,
  SPECIAL_REFINING_RATE,
  SPECIAL_REFINING_PER_ATTEMPT,
  RARE_GEM_PRICE,
  FATE_STONE_PRICE,
  CHAOS_STONE_WEAPON_PRICE,
  CHAOS_STONE_ARMOR_PRICE,
  LEGENDARY_CARD_PACK_PRICE,
  CELESTIAL_TICKET_PRICE,
  BRACELET_USEFUL_PROB,
  BRACELET_USEFUL_PRICE,
  BRACELET_PEON,
  GEM_PEON,
  BOX_PICK_COUNT,
  calcPickBestExpected,
  PRICE_ITEM_MAP,
  parseRewardValue,
  parseDualValue,
  parseGemSelectBox,
  getUnitPrice as getRewardUnitPrice,
  calcSpecialRefiningUnitCost,
  calcEngravingExpectedValue,
  getHeroGemMaxPrice,
  getHeroGemMax,
  calcBoxRewardGold, calcFixedHeroGemBoxUnit, FIXED_HERO_GEM_MULT,
  getRewardData,
  getBaseRewardRows,
  TICKET_TIER_LABELS as TIER_LABELS,
  UNKNOWN_VALUE_REWARDS,
  HELL_GRADES,
  isHellGrade,
  type HellGrade,
} from '@/lib/hell-reward-calc';

type ModeType = 'hell' | 'narak';

// 층 기본 보상 아이콘 (재련 재료 — 사이트 공통 파일)
const BASE_REWARD_IMAGES: Record<string, string> = {
  '운명의 파편': '/destiny-shard-bag-large5.webp',
  '파괴석 결정': '/top-destiny-destruction-stone5.webp',
  '수호석 결정': '/top-destiny-guardian-stone5.webp',
  '위대한 돌파석': '/top-destiny-breakthrough-stone5.webp',
  '생명의 파괴석': '/growth/life_destruction.png',
  '생명의 수호석': '/growth/life_guardian.png',
};

// 보상 그림 — 한 장이 아니라 "실제로 받는 것" 단위로 그린다.
// 선택 상자(택1)는 그림 두 장을 같은 크기로 놓고 사이에 or, 둘 다 주는 건 + 로 잇는다.
// 정련된 돌은 [운명] or [혼돈 무기] + [혼돈 방어구] — 혼돈을 고르면 무기·방어구를 둘 다 받는다.
type RewardOp = 'or' | '+';
type RewardVisual = { parts: string[]; ops: RewardOp[] };
const REWARD_VISUALS: Record<string, RewardVisual> = {
  '파괴석/수호석': { parts: ['/destruction-stone-crystal.webp', '/guardian-stone-crystal.webp'], ops: ['or'] },
  '용숨/빙숨': { parts: ['/breath-lava5.webp', '/breath-glacier5.webp'], ops: ['+'] },
  '정련된 운명/혼돈의 돌': { parts: ['/dnsauddmlehf.webp', '/weapon-quality.webp', '/armor-quality.webp'], ops: ['or', '+'] },
  '특수재련': { parts: ['/special-refine-stone.webp'], ops: [] },
  '상급아비도스': { parts: ['/top-abidos-fusion5.webp'], ops: [] },
  '귀속골드': { parts: ['/gold-bound.webp'], ops: [] },
  '돌파석': { parts: ['/breakthrough-stone-crystal.webp'], ops: [] },
  '천상 도전권': { parts: ['/cjstkd.webp'], ops: [] },
  '어빌리티스톤': { parts: ['/djqlfflxltmxhs.webp'], ops: [] },
  '팔찌': { parts: ['/vkfwl.webp'], ops: [] },
  '귀속 각인서 랜덤 상자': { parts: ['/engraving2.webp'], ops: [] },
  '귀속 보석': { parts: ['/gem-radiance-8.png'], ops: [] },
  '전설카드팩': { parts: ['/legendary-cardpack.webp'], ops: [] },
  // 시즌5 (2부 재화)
  '생명의 파괴석/수호석': { parts: ['/growth/life_destruction.png', '/growth/life_guardian.png'], ops: ['+'] },
  '각인 비법서': { parts: ['/growth/engraving_recipe.png'], ops: [] },   // 인게임 캡쳐에서 배경을 지운 것 (128px)
  '보구 마력핵': { parts: ['/growth/core_relic.png'], ops: [] },
  '장신구 마력핵': { parts: ['/growth/core_acc.png'], ops: [] },
  '루멘테르 융화 재료': { parts: ['/growth/fusion.png'], ops: [] },
  '유물 각인서 랜덤 주머니': { parts: ['/engraving2.webp'], ops: [] },
  '고정형 영웅 젬 선택 상자': { parts: ['/gem-hero.webp'], ops: [] },
};

// 값에 페온이 들어 있는 보상 — 그림 칸에 페온 배지를 단다 (패키지 구성품 배지와 같은 규칙)
const PEON_ITEMS = new Set(['어빌리티스톤', '팔찌', '젬 선택 상자']);

// 자체 배경(사각 타일)이 그려진 아이콘 — 투명 배경 아이콘과 달리 칸을 꽉 채워
// 칸의 둥근 모서리로 잘라내야 사각 테두리가 튀어나오지 않는다.
const FILLED_BG_IMAGES = new Set([
  '/djqlfflxltmxhs.webp',  // 어빌리티스톤
  '/vkfwl.webp',           // 팔찌
  '/engraving2.webp',       // 귀속 각인서 랜덤 상자
]);

// 칸 안에서만 그림 보정 (칸이 overflow hidden 으로 잘라준다) — scale 은 크기, y 는 세로 위치(%, 음수 = 위로)
const IMG_TWEAK: Record<string, { scale?: number; y?: number }> = {
  '/dnsauddmlehf.webp': { scale: 1.45 },          // 정련된 운명의 돌 (256x213, 돌이 가운데 절반)
  '/weapon-quality.webp': { scale: 1.3, y: -7 },  // 정련된 혼돈의 돌 (무기) — 원본에서 돌이 방어구보다 아래에 있어 올려 맞춘다
  '/armor-quality.webp': { scale: 1.3 },          // 정련된 혼돈의 돌 (방어구)
  '/gem-hero.webp': { scale: 1.25 },              // 젬 선택 상자 (영웅) — 상자 + 젬 5개라 하나하나가 작다
  '/gem.webp': { scale: 1.25 },                   // 젬 선택 상자 (희귀)
  '/gold-bound.webp': { scale: 0.86 },            // 귀속골드 — 코인이 칸을 꽉 채워 옆 그림보다 커 보인다
};

function imgTweakStyle(src: string): React.CSSProperties | undefined {
  const t = IMG_TWEAK[src];
  if (!t) return undefined;
  return { transform: `translateY(${t.y ?? 0}%) scale(${t.scale ?? 1})` };
}

function getRewardVisual(rewardName: string, rawVal: string): RewardVisual | null {
  if (rewardName === '젬 선택 상자') {
    return { parts: [rawVal.includes('영웅') ? '/gem-hero.webp' : '/gem.webp'], ops: [] };
  }
  return REWARD_VISUALS[rewardName] || null;
}

/** 제외 토글 — 아이콘 한 칸짜리 네모 버튼. 켜지면(=빼는 중) 회색으로 죽고 사선이 그어진다.
 *  글자 알약이었을 땐 폭을 너무 먹어 옆의 총 기댓값 숫자를 밀어냈다 —
 *  대신 올려놓으면 "무슨 버튼인지 / 누르면 어떻게 되는지"가 말풍선으로 뜬다. */
function ExcludeToggle({ icon, name, active, onChange, iconBig = false }: {
  icon: string; name: string; active: boolean; onChange: (v: boolean) => void; iconBig?: boolean;
}) {
  const label = active ? `${name} 제외 중` : `${name} 포함 중`;
  const hint = active ? '눌러서 되돌리기' : '눌러서 제외';
  return (
    <button
      type="button"
      className={`${styles.exToggle} ${active ? styles.exToggleActive : ''}`}
      onClick={() => onChange(!active)}
      aria-pressed={active}
      aria-label={`${label} — ${hint}`}
    >
      <span className={`${styles.exToggleIconWrap} ${iconBig ? styles.exToggleIconWrapBig : ''}`}>
        <NextImage
          src={icon}
          alt=""
          width={32}
          height={32}
          className={`${styles.exToggleIcon} ${iconBig ? styles.exToggleIconBig : ''}`}
        />
      </span>
      <span className={styles.exToggleTip}>
        <b>{label}</b>
        <span>{hint}</span>
      </span>
    </button>
  );
}

/** 보상 그림 — 목록 칸(tile) 또는 상세 패널(detail). 여러 장이면 or / + 로 이어 붙인다 */
function RewardImages({ visual, alt, size }: {
  visual: RewardVisual | null; alt: string; size: 'tile' | 'detail';
}) {
  const wrapCls = size === 'tile' ? styles.rewardImgWrap : styles.dImgWrap;
  if (!visual) return <div className={wrapCls} />;
  const px = size === 'tile' ? 72 : 52;
  const multi = visual.parts.length > 1;
  return (
    <div className={size === 'tile' ? `${styles.rewardVisual} ${multi ? styles.rewardVisualMulti : ''}` : styles.dVisual}>
      {visual.parts.map((src, i) => (
        <span key={src} className={styles.rewardVisualPart}>
          {i > 0 && (
            <span className={`${styles.rewardOp} ${visual.ops[i - 1] === 'or' ? styles.rewardOpOr : styles.rewardOpPlus}`}>
              {visual.ops[i - 1]}
            </span>
          )}
          <span className={`${wrapCls} ${FILLED_BG_IMAGES.has(src) ? styles.rewardImgFilled : ''}`}>
            <NextImage
              src={src}
              alt={i === 0 ? alt : ''}
              width={px}
              height={px}
              className={size === 'tile' ? styles.rewardImg : styles.dImg}
              style={imgTweakStyle(src)}
            />
          </span>
        </span>
      ))}
    </div>
  );
}

// 표시 이름 (키와 다른 경우만)
const DISPLAY_NAMES: Record<string, string> = {
  '파괴석/수호석': '파결 or 수결',
  '정련된 운명/혼돈의 돌': '운명의 돌 or 혼돈의 돌',
  '상급아비도스': '상비도스',
  '용숨/빙숨': '용숨 + 빙숨',
  '돌파석': '위대한 운명의 돌파석',
  '생명의 파괴석/수호석': '생명의 파괴석 + 수호석',
};

// 구간 — 시즌5부터 아이템 레벨이 아니라 전투력 등급(1~9)이다. 버튼에는 그 등급의 전투력 하한을 적는다.
// 표는 lib/hell-reward-calc 의 HELL_GRADES · *_S5. 시즌4까지의 1730/1750 표는 lib 에 남아 있다(패키지 티켓 평가용).

// initialPrices — 서버(ISR)가 미리 읽은 시세. 있으면 첫 화면(과 HTML)에 보상 목록이 바로 그려진다
// paradisePackage — 판매 중인 낙원 패키지 글(서버가 읽어 넘긴다). 있으면 보상 목록 끝 칸에 카드로 선다
export default function HellRewardCalculator({ initialPrices, paradisePackage }: {
  initialPrices?: Record<string, number>;
  paradisePackage?: PackagePost | null;
}) {
  const [mode, setMode] = useState<ModeType>('hell');
  const [selectedLevel, setSelectedLevel] = useState<HellGrade>(7);   // 기본 = 전투력 9,600 구간
  const [selectedTier, setSelectedTier] = useState<number>(6);
  const [expandedReward, setExpandedReward] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, number>>(initialPrices ?? {});
  const [priceLoading, setPriceLoading] = useState(!initialPrices);
  // 환율 — /package 갤러리 카드와 같은 두 줄 입력 (골드100:로얄N원 ↔ 블크100=골드N 양방향 동기화)
  // 문자열로 드는 이유: number state 면 "16." 같은 타이핑 중간 상태가 지워져 소수 입력이 안 된다
  const [rateText, setRateText] = useState<string>('11');
  const [bcText, setBcText] = useState<string>('25000');   // 275,000 ÷ 11
  const [excludeAbilityStone, setExcludeAbilityStone] = useState<boolean>(true);
  // 끝났을 때 뜨는 상자 수 — 기본 3개. 히든층 '상자 +1'은 무작위라 여기서 고르게 하지 않는다
  const boxCount = BOX_PICK_COUNT;

  useEffect(() => {
    fetchLatestPrices()
      .then((latest) => setPrices(latest))
      .catch(() => {})
      .finally(() => setPriceLoading(false));
  }, []);

  // 페온 가치 제거 — 패키지 갤러리·상세와 같은 뷰어 설정. 켜면 어빌리티스톤·팔찌·젬의 페온 몫이 0골드가 된다
  const [noPeon, setNoPeon] = useNoPeon(true);   // 이 페이지는 페온 제거가 기본
  const exchangeRate = parseFloat(bcText) || 0; // 블크 100당 골드
  const peonGoldValue = noPeon ? 0 : 8.5 * (exchangeRate / 100);
  const specialRefiningCost = calcSpecialRefiningUnitCost(prices);

  const handleRateInput = (v: string) => {
    setRateText(v);
    const w = parseFloat(v) || 0;
    setBcText(w > 0 ? String(Math.round(275000 / w)) : '');
  };
  const handleBcInput = (v: string) => {
    setBcText(v);
    const b = parseFloat(v) || 0;
    setRateText(b > 0 ? String(Math.round(2750000 / b) / 10) : '');
  };

  const handleLevel = (level: number) => {
    if (!isHellGrade(level)) return;
    setSelectedLevel(level);
    setExpandedReward(null);
  };

  const rewardData = getRewardData(mode, selectedLevel);
  const rewards = Object.keys(rewardData);
  const hasPrices = Object.keys(prices).length > 0;
  const hasAbilityStone = rewards.includes('어빌리티스톤');

  // 층 기본 보상 — 상자 안에 같이 들어 있는 몫이라 각 항목 가치에 더한다 (지옥만)
  const baseRows = hasPrices ? getBaseRewardRows(mode, selectedTier, prices, false, selectedLevel) : [];
  const baseGold = baseRows.reduce((s, r) => s + r.gold, 0);

  // 순서 기준값 — 페온 포함 · 제외 없음. 어빌 제외·페온 제거를 켜도 줄이 움직이지 않고 골드만 바뀐다
  // (예전엔 값이 줄어든 줄이 맨 아래로 내려가 "목록에서 사라진" 것처럼 보였다)
  const fullPeonGold = 8.5 * (exchangeRate / 100);
  const sortedRewards = rewards
    .map((name) => {
      const raw = rewardData[name]?.[selectedTier];
      const available = !!raw && raw !== '-';
      const calc = (peon: number) => (available && hasPrices
        ? calcBoxRewardGold(name, selectedTier, prices, mode, peon, specialRefiningCost, selectedLevel, exchangeRate) ?? 0
        : 0);
      // 제외 = 어빌 제외가 켜진 어빌리티스톤. 페온 제거로 값이 통째로 0이 된 줄(어빌리티스톤)도 같은 취급
      const excluded = excludeAbilityStone && name === '어빌리티스톤';
      const box = excluded ? 0 : calc(peonGoldValue);
      // 값을 매길 수 없는 보상(각인 비법서) — 0골드가 아니라 '가치 모름'으로 보인다. 기댓값에서는 0골드 후보
      const unknown = available && UNKNOWN_VALUE_REWARDS.has(name);
      const zeroed = available && box === 0 && !unknown;
      return {
        name,
        rawVal: raw || '-',
        available,
        zeroed,
        unknown,
        boxGold: box,
        baseGold,
        // 0골드가 된 줄은 기본 보상도 붙이지 않고 0으로 보인다 — 이 상자를 고를 이유가 없다는 뜻
        goldValue: available && !zeroed ? box + baseGold : 0,
        orderValue: available ? calc(fullPeonGold) : -1,
      };
    })
    .sort((a, b) => {
      if (!a.available && !b.available) return 0;
      if (!a.available) return 1;
      if (!b.available) return -1;
      return b.orderValue - a.orderValue;
    });

  // 펼친 카드의 상세를 "그 카드가 속한 줄의 끝"에 끼우기 위한 자리 계산.
  // 카드 자체를 한 줄로 늘리면 뒤 카드가 전부 재배치되면서 화면이 통째로 움직였다.
  // 열 수는 CSS 와 같은 분기(768px 이하 1열, 그 위 3열)를 그대로 따라간다.
  const [cols, setCols] = useState(3);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const apply = () => setCols(mq.matches ? 1 : 3);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const expandedIdx = sortedRewards.findIndex((r) => r.name === expandedReward);
  const expandedItem = expandedIdx >= 0 ? sortedRewards[expandedIdx] : null;
  const expandedVisual = expandedItem ? getRewardVisual(expandedItem.name, expandedItem.rawVal) : null;
  // 그 줄의 마지막 칸 (마지막 줄이 덜 찼으면 목록 끝)
  const detailAfterIdx = expandedIdx >= 0
    ? Math.min(Math.floor(expandedIdx / cols) * cols + cols - 1, sortedRewards.length - 1)
    : -1;

  // 낙원 패키지 카드 — 보상 칸 다음 칸. 마지막 줄에 자리가 남으면 그 줄에 같이 서야 하므로
  // 상세 띠보다 앞에 그리고, 마지막 줄이 꽉 찼으면(카드가 새 줄을 연다) 상세 띠 뒤에 그린다
  const lastRewardIdx = sortedRewards.length - 1;
  const packageSharesRow = sortedRewards.length % cols !== 0;
  const packageCard = paradisePackage ? <ParadisePackageCard post={paradisePackage} prices={prices} /> : null;

  // 상자 기댓값 — 후보 목록에서 boxCount개가 뜨고 그중 최고를 고른다.
  // 제외·0골드 줄도 후보 자리는 그대로 두고 값만 0골드로 친다 (뜨는 확률은 안 바뀐다)
  const pickTargets = sortedRewards.filter((r) => r.available);
  const pickValues = pickTargets.map((r) => r.boxGold);
  const boxExpectedGold = Math.floor(calcPickBestExpected(pickValues, boxCount));

  const totalGold = baseGold + boxExpectedGold;

  function fmtPrice(v: number): string {
    return v % 1 === 0 ? v.toLocaleString() : v.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  const peonDetail = `1페온 = 블크 8.5개, 블크100 = ${exchangeRate.toLocaleString()}G → ${fmtPrice(peonGoldValue)}G/페온`;

  function getDisplayName(key: string): string {
    return DISPLAY_NAMES[key] || key;
  }

  function getRewardDetail(name: string, rawVal: string): string {
    if (name === '귀속골드') return '귀속 골드 직접 지급';
    if (name === '천상 도전권') return `${rawVal}개 × ${CELESTIAL_TICKET_PRICE.toLocaleString()}G/개 (고정가)`;
    if (name === '전설카드팩') return `${rawVal}개 × ${LEGENDARY_CARD_PACK_PRICE.toLocaleString()}G/개 (고정가)`;
    if (name === '정련된 운명/혼돈의 돌') {
      const [fate, chaos] = parseDualValue(rawVal);
      const fateVal = Math.floor(fate * FATE_STONE_PRICE);
      const chaosUnit = CHAOS_STONE_WEAPON_PRICE + CHAOS_STONE_ARMOR_PRICE;
      const chaosVal = Math.floor(chaos * chaosUnit);
      return `선택상자(택1) — 운명의 돌 ${fate.toLocaleString()}개 × ${FATE_STONE_PRICE.toLocaleString()}G = ${fateVal.toLocaleString()}G / 혼돈의 돌 ${chaos.toLocaleString()}개 (무기 ${CHAOS_STONE_WEAPON_PRICE.toLocaleString()}G + 방어구 ${CHAOS_STONE_ARMOR_PRICE.toLocaleString()}G 동시 지급 = ${chaosUnit.toLocaleString()}G) = ${chaosVal.toLocaleString()}G → 더 비싼 쪽 적용`;
    }
    if (name === '어빌리티스톤') {
      const perItem = Math.floor(9 * peonGoldValue);
      return `${rawVal}개 × 9페온 × ${fmtPrice(peonGoldValue)}G/페온 = ${rawVal}개 × ${perItem.toLocaleString()}G | ${peonDetail}`;
    }
    if (name === '특수재련') {
      const medianAttempts = Math.ceil(Math.log(0.5) / Math.log(1 - SPECIAL_REFINING_RATE));
      const totalItems = medianAttempts * SPECIAL_REFINING_PER_ATTEMPT;
      return `${rawVal}개 × ${specialRefiningCost.toLocaleString()}G/개 | 산출: 일반재련(계승 무기 20→21) ÷ ${totalItems.toLocaleString()}개(중앙값 ${medianAttempts}회 × ${SPECIAL_REFINING_PER_ATTEMPT}개, 확률 ${(SPECIAL_REFINING_RATE * 100).toFixed(1)}%)`;
    }
    if (name === '팔찌') {
      const qty = parseRewardValue(rawVal);
      const peonGold = BRACELET_PEON * peonGoldValue;
      const perBracelet = BRACELET_USEFUL_PRICE + peonGold;
      const total = Math.floor(qty * BRACELET_USEFUL_PROB * perBracelet);
      return `고대 ${qty}개 × 유효확률 ${(BRACELET_USEFUL_PROB * 100).toFixed(2)}% × (${BRACELET_USEFUL_PRICE.toLocaleString()}G + ${BRACELET_PEON}페온 × ${fmtPrice(peonGoldValue)}G = ${fmtPrice(perBracelet)}G) = ${total.toLocaleString()}G | ${peonDetail}`;
    }
    if (name === '젬 선택 상자') {
      const gem = parseGemSelectBox(rawVal);
      if (!gem) return rawVal;
      const peon = GEM_PEON[gem.rarity];
      const peonGold = peon * peonGoldValue;
      if (gem.rarity !== 'hero') {
        const unit = RARE_GEM_PRICE + peonGold;
        return `희귀 ${gem.count}개 × (${RARE_GEM_PRICE.toLocaleString()}G 고정가 + ${peon}페온 × ${fmtPrice(peonGoldValue)}G = ${fmtPrice(unit)}G) = ${Math.floor(gem.count * unit).toLocaleString()}G | ${peonDetail}`;
      }
      const pick = getHeroGemMax(prices);
      const price = pick ? pick.price : getHeroGemMaxPrice(prices);
      const unit = price + peonGold;
      const head = `영웅 ${gem.count}개 × (${price.toLocaleString()}G 시세 + ${peon}페온 × ${fmtPrice(peonGoldValue)}G = ${fmtPrice(unit)}G) = ${Math.floor(gem.count * unit).toLocaleString()}G`;
      return pick
        ? `${head} — 지금 최고가는 ${pick.name} (영웅 젬 6종 중 자동 선택, 시세가 뒤집히면 바뀝니다) | ${peonDetail}`
        : `${head} (영웅 젬 최고가 시세) | ${peonDetail}`;
    }
    if (name === '고정형 영웅 젬 선택 상자') {
      const pick = getHeroGemMax(prices);
      const price = pick ? pick.price : 0;
      return `${rawVal}개 × ${Math.floor(calcFixedHeroGemBoxUnit(prices, exchangeRate)).toLocaleString()}G/개 (영웅 젬 최고가 ${price.toLocaleString()}G${pick ? ` — ${pick.name}` : ''} × ${FIXED_HERO_GEM_MULT} × 2 − 초기화권 ${Math.round(exchangeRate).toLocaleString()}G, 페온 없음)`;
    }
    if (name === '생명의 파괴석/수호석') {
      const [v1, v2] = parseDualValue(rawVal);
      const mapping = PRICE_ITEM_MAP[name];
      const unit1 = getRewardUnitPrice(mapping.id, mapping.bundle, prices);
      const unit2 = mapping.id2 && mapping.bundle2 ? getRewardUnitPrice(mapping.id2, mapping.bundle2, prices) : 0;
      return `생명의 파괴석 ${v1.toLocaleString()}개 × ${fmtPrice(unit1)}G + 생명의 수호석 ${v2.toLocaleString()}개 × ${fmtPrice(unit2)}G (둘 다 지급)`;
    }
    if (name === '보구 마력핵' || name === '장신구 마력핵' || name === '루멘테르 융화 재료') {
      const mapping = PRICE_ITEM_MAP[name];
      const unitPrice = getRewardUnitPrice(mapping.id, mapping.bundle, prices);
      return `${rawVal}개 × ${fmtPrice(unitPrice)}G/개 (시세)`;
    }
    if (name === '귀속 각인서 랜덤 상자' || name === '유물 각인서 랜덤 주머니') return `${rawVal}개 × ${calcEngravingExpectedValue(prices).toLocaleString()}G/개 (추적 ${ENGRAVING_IDS.length}종 + 비추적 ${TOTAL_ENGRAVINGS - ENGRAVING_IDS.length}종, 총 ${TOTAL_ENGRAVINGS}종 평균)`;
    if (name === '귀속 보석') {
      const gemPrice = Math.round(prices['65043080'] || 0);
      return `${rawVal}개 × ${gemPrice.toLocaleString()}G/개 (8레벨 광휘 보석 시세)`;
    }
    if (name === '파괴석/수호석') {
      const [v1, v2] = parseDualValue(rawVal);
      const mapping = PRICE_ITEM_MAP[name];
      const unit1 = getRewardUnitPrice(mapping.id, mapping.bundle, prices);
      const unit2 = mapping.id2 && mapping.bundle2 ? getRewardUnitPrice(mapping.id2, mapping.bundle2, prices) : 0;
      const val1 = Math.floor(v1 * unit1);
      const val2 = Math.floor(v2 * unit2);
      return `선택상자(택1) — 파괴석 결정 ${v1.toLocaleString()}개 × ${fmtPrice(unit1)}G = ${val1.toLocaleString()}G / 수호석 결정 ${v2.toLocaleString()}개 × ${fmtPrice(unit2)}G = ${val2.toLocaleString()}G → 더 비싼 쪽 적용`;
    }
    if (name === '용숨/빙숨') {
      const [v1, v2] = parseDualValue(rawVal);
      const mapping = PRICE_ITEM_MAP[name];
      const unit1 = getRewardUnitPrice(mapping.id, mapping.bundle, prices);
      const unit2 = mapping.id2 && mapping.bundle2 ? getRewardUnitPrice(mapping.id2, mapping.bundle2, prices) : 0;
      return `용암의 숨결 ${v1.toLocaleString()}개 × ${fmtPrice(unit1)}G + 빙하의 숨결 ${v2.toLocaleString()}개 × ${fmtPrice(unit2)}G (둘 다 지급)`;
    }
    if (name === '돌파석' || name === '상급아비도스') {
      const mapping = PRICE_ITEM_MAP[name];
      const unitPrice = getRewardUnitPrice(mapping.id, mapping.bundle, prices);
      return `${rawVal}개 × ${fmtPrice(unitPrice)}G/개 (시세)`;
    }
    return rawVal;
  }

  // 상세 패널의 '상자 보상' 줄 — "무엇 몇 개 · 개당 얼마 → 얼마" 를 한 줄씩. gold 가 null 이면 '가치 모름'.
  // 줄을 둘로 나눈 보상은 둘째 줄을 (상자 값 - 첫 줄)로 잡아 합이 카드의 값과 1골드도 안 어긋나게 한다.
  type DetailLine = { icon?: string; label: string; formula: string; gold: number | null };
  function getRewardLines(name: string, rawVal: string, boxGold: number): DetailLine[] {
    const icon = getRewardVisual(name, rawVal)?.parts[0];
    const n = (v: number) => v.toLocaleString();
    if (UNKNOWN_VALUE_REWARDS.has(name)) {
      return [{ icon, label: `${name} ${rawVal}개`, formula: '거래소 시세 없음 · 기댓값에는 0골드로 계산', gold: null }];
    }
    if (name === '귀속골드') return [{ icon, label: '귀속 골드', formula: '골드로 바로 지급', gold: boxGold }];
    if (name === '천상 도전권') {
      return [{ icon, label: `천상 도전권 ${rawVal}개`, formula: `개당 ${n(CELESTIAL_TICKET_PRICE)} G · 고정가`, gold: boxGold }];
    }
    if (name === '젬 선택 상자') {
      const gem = parseGemSelectBox(rawVal);
      if (gem && gem.rarity === 'hero') {
        const pick = getHeroGemMax(prices);
        const price = pick ? pick.price : 0;
        const gemGold = Math.floor(gem.count * price);
        return [
          { icon, label: `영웅 젬 ${n(gem.count)}개`, formula: pick ? `개당 ${n(price)} G · ${pick.name} (6종 중 최고가)` : '영웅 젬 시세 없음', gold: gemGold },
          {
            icon: '/pheon.webp',
            label: `페온 ${n(gem.count * GEM_PEON.hero)}개`,
            formula: noPeon ? '페온 제거 켜짐' : `젬 1개당 ${GEM_PEON.hero}페온 · 페온당 ${fmtPrice(peonGoldValue)} G`,
            gold: boxGold - gemGold,
          },
        ];
      }
    }
    if (name === '생명의 파괴석/수호석') {
      const [v1, v2] = parseDualValue(rawVal);
      const m = PRICE_ITEM_MAP[name];
      const unit1 = getRewardUnitPrice(m.id, m.bundle, prices);
      const unit2 = m.id2 && m.bundle2 ? getRewardUnitPrice(m.id2, m.bundle2, prices) : 0;
      const g1 = Math.floor(v1 * unit1);
      return [
        { icon: '/growth/life_destruction.png', label: `생명의 파괴석 ${n(v1)}개`, formula: `개당 ${fmtPrice(unit1)} G · 거래소 시세`, gold: g1 },
        { icon: '/growth/life_guardian.png', label: `생명의 수호석 ${n(v2)}개`, formula: `개당 ${fmtPrice(unit2)} G · 거래소 시세`, gold: boxGold - g1 },
      ];
    }
    if (name === '보구 마력핵' || name === '장신구 마력핵' || name === '루멘테르 융화 재료') {
      const m = PRICE_ITEM_MAP[name];
      return [{ icon, label: `${name} ${rawVal}개`, formula: `개당 ${fmtPrice(getRewardUnitPrice(m.id, m.bundle, prices))} G · 거래소 시세`, gold: boxGold }];
    }
    if (name === '유물 각인서 랜덤 주머니' || name === '귀속 각인서 랜덤 상자') {
      return [{ icon, label: `${name} ${rawVal}개`, formula: `개당 ${n(calcEngravingExpectedValue(prices))} G · 유물 각인서 ${TOTAL_ENGRAVINGS}종 평균`, gold: boxGold }];
    }
    if (name === '고정형 영웅 젬 선택 상자') {
      const pick = getHeroGemMax(prices);
      return [{ icon, label: `${name} ${rawVal}개`, formula: `개당 ${n(calcFixedHeroGemBoxUnit(prices, exchangeRate))} G · 영웅 젬 최고가${pick ? ` (${pick.name})` : ''} ${n(pick ? pick.price : 0)} × ${FIXED_HERO_GEM_MULT} × 2 − 초기화권 ${n(exchangeRate)} · 페온 없음`, gold: boxGold }];
    }
    // 시즌4까지의 보상 — 근거 문장을 그대로 한 줄에 싣는다
    return [{ icon, label: `${getDisplayName(name)} ${rawVal}`, formula: getRewardDetail(name, rawVal), gold: boxGold }];
  }

  return (
    <div className={styles.wrap}>
      {/* 설정 패널 — 레벨·콘텐츠·단계·기댓값·환율을 상자 하나에 모은다 */}
      <div className={styles.panel}>
        {/* 콘텐츠(지옥 · 나락) → 전투력 구간 → 층 순서로 한 줄씩. 전투력 구간은 9칸이라 콘텐츠 옆에 끼우면 비좁았다 */}
        <div className={styles.controlsRow}>
          <div className={`${styles.field} ${styles.fieldMode}`}>
            <div className={styles.segTrack}>
              <button
                className={`${styles.segBtn} ${mode === 'hell' ? styles.segBtnActive : ''}`}
                onClick={() => { setMode('hell'); setExpandedReward(null); }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/celtic_key_5.webp" alt="" className={styles.segIcon} />
                <span>지옥</span>
              </button>
              <button
                className={`${styles.segBtn} ${mode === 'narak' ? styles.segBtnActive : ''}`}
                onClick={() => { setMode('narak'); setExpandedReward(null); }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/key_5.webp" alt="" className={styles.segIcon} />
                <span>나락</span>
              </button>
            </div>
          </div>
        </div>

        {/* 전투력 구간 — 줄 전체를 9칸으로 고르게 나눈다. 좁은 화면에서는 5칸 + 4칸 두 줄(옆으로 밀지 않는다) */}
        <div className={styles.field}>
          <div className={dStyles.gradeTrack}>
            {HELL_GRADES.map(({ grade, powerMin }) => (
              <button
                key={grade}
                title={`전투력 ${powerMin.toLocaleString()} 이상`}
                className={`${styles.segBtn} ${dStyles.gradeBtn} ${selectedLevel === grade ? styles.segBtnActive : ''}`}
                onClick={() => handleLevel(grade)}
              >
                {powerMin.toLocaleString()}
              </button>
            ))}
          </div>
        </div>

        {/* 단계(층) */}
        <div className={styles.field}>
          <div className={`${styles.segTrack} ${styles.segTrackScroll}`}>
            {TIER_LABELS.map((label, idx) => (
              <button
                key={idx}
                title={`${label}층`}
                className={`${styles.segBtn} ${styles.tierBtn} ${selectedTier === idx ? styles.segBtnActive : ''}`}
                onClick={() => { setSelectedTier(idx); setExpandedReward(null); }}
              >
                {idx}
              </button>
            ))}
          </div>
        </div>

        {/* 총 기댓값 + 환율 */}
        <div className={styles.infoRow}>
          {hasPrices && !priceLoading && (
            <div className={styles.heroCard}>
              {/* 라벨은 "총 기댓값" 하나 — 레벨·지옥/나락·단계는 바로 위 버튼이 이미 보여준다.
                  기본/상자 쪼갠 값은 각 카드를 펼치면 나오므로 여기선 합만 크게 세운다 */}
              <div className={styles.heroMain}>
                <span className={styles.heroLabel}>{TIER_LABELS[selectedTier]}층 기댓값</span>
                <span className={styles.heroValue}>
                  <NextImage src="/gold.webp" alt="골드" width={32} height={32} />
                  {totalGold.toLocaleString()} G
                </span>
              </div>
              {/* 제외 토글 두 개 — 오른쪽 아래 구석. 그림이 곧 라벨이고, 켜지면 사선이 그어진다 */}
              <div className={styles.heroOpts}>
                {hasAbilityStone && (
                  <ExcludeToggle
                    icon="/djqlfflxltmxhs.webp"
                    name="어빌리티스톤"
                    active={excludeAbilityStone}
                    onChange={setExcludeAbilityStone}
                  />
                )}
                {/* 페온 아이콘은 원본에 여백이 많아 같은 칸이면 어빌리티스톤보다 작아 보인다 */}
                <ExcludeToggle
                  icon="/pheon.webp"
                  name="페온"
                  active={noPeon}
                  onChange={setNoPeon}
                  iconBig
                />
              </div>
            </div>
          )}

          {/* 환율 — /package 갤러리 카드 하단과 똑같은 두 줄 입력.
              환율은 페온 값을 매길 때만 쓰인다 — 페온 제거(기본)일 때는 칸째 숨기고, 페온을 켜면 나온다 */}
          {!noPeon && (
          <div className={`${styles.field} ${styles.exchangeCard}`}>
            <div className={styles.bottomRate}>
              <div className={styles.rateRow}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.rateIconGold} />
                <span className={styles.rateFixed}>100</span>
                <span className={styles.rateSep}>:</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src="/royal.webp" alt="로얄" className={styles.rateIconRoyal} />
                <input
                  type="number"
                  className={styles.rateInput}
                  value={rateText}
                  onChange={(e) => handleRateInput(e.target.value)}
                  placeholder="11"
                  min={1}
                  step="any"
                  aria-label="100골드당 원화 환율"
                />
              </div>
              <div className={styles.rateRow}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src="/blue.webp" alt="블루 크리스탈" className={styles.rateIconBlue} />
                <span className={styles.rateFixed}>100</span>
                <span className={styles.rateSep}>=</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={styles.rateIconPad} />
                <input
                  type="number"
                  className={styles.rateInput}
                  value={bcText}
                  onChange={(e) => handleBcInput(e.target.value)}
                  placeholder="25000"
                  min={1}
                  step="any"
                  aria-label="블루 크리스탈 100개당 골드"
                />
              </div>
              <div className={styles.rateHint}>페온 1개 = {Math.floor(peonGoldValue).toLocaleString()}G</div>
            </div>
          </div>
          )}
        </div>
      </div>

      {/* 보상 카드 목록 — 층 기본 보상은 각 카드를 펼치면 합산 내역으로 보인다 */}
      {priceLoading ? (
        <div className={styles.loading}>시세 불러오는 중...</div>
      ) : !hasPrices ? (
        <div className={styles.loading}>시세 데이터를 불러올 수 없습니다</div>
      ) : (
        <div className={styles.rewardList}>
          {sortedRewards.map((reward, idx) => {
            const isExpanded = expandedReward === reward.name;
            const visual = getRewardVisual(reward.name, reward.rawVal);
            // 등수 — 목록이 이미 골드 가치 내림차순이라 순번이 곧 등수다. 미지급 항목은 등수를 매기지 않는다.
            const rank = reward.available ? idx + 1 : null;
            return (
              <Fragment key={reward.name}>
              <div
                className={`${styles.rewardCard} ${rank && rank <= 4 ? styles[`rewardCardTop${rank}`] : ''} ${reward.zeroed ? styles.rewardCardZero : ''} ${!reward.available ? styles.rewardCardDisabled : ''} ${isExpanded ? styles.rewardCardExpanded : ''}`}
              >
                {/* 머리줄(등수·이름·골드·화살표) + 아랫줄(그림) — 그림이 한 장이든 세 장이든 모든 줄이 같은 배열 */}
                <div
                  className={styles.rewardCardMain}
                  onClick={() => reward.available && setExpandedReward(isExpanded ? null : reward.name)}
                >
                  {/* 등수는 타일 왼쪽 위 구석에 고정 — 3열로 깔면 순서가 좌우로 끊기는데,
                      모든 타일의 같은 자리에 있어야 좌→우로 훑을 때 1·2·3 이 줄줄이 읽힌다 */}
                  <span className={`${styles.rank} ${rank && rank <= 4 ? `${styles.rankTop} ${styles[`rank${rank}`]}` : ''}`}>
                    {rank ?? '-'}
                  </span>
                  <div className={styles.rewardInfo}>
                    <span className={styles.rewardName}>{getDisplayName(reward.name)}</span>
                  </div>
                  <RewardImages visual={visual} alt={reward.name} size="tile" />
                  <div className={`${styles.rewardGold} ${reward.zeroed ? styles.rewardGoldZero : ''}`}>
                    {reward.unknown ? (
                      <span className={styles.rewardUnavailable}>가치 모름</span>
                    ) : reward.available ? (
                      <>
                        {PEON_ITEMS.has(reward.name) && <PeonBadge off={noPeon} large inline />}
                        <NextImage src="/gold.webp" alt="" width={24} height={24} />
                        <span>{reward.goldValue.toLocaleString()}</span>
                      </>
                    ) : (
                      <span className={styles.rewardUnavailable}>-</span>
                    )}
                  </div>
                  {reward.available && (
                    <span className={styles.expandIcon}>
                      {isExpanded ? '접기 ▴' : '상세 ▾'}
                    </span>
                  )}
                </div>
              </div>
              {idx === lastRewardIdx && packageSharesRow && packageCard}
              {/* 상세 — 펼친 카드 자리를 옮기지 않고, 그 카드가 속한 줄이 끝나는 지점에
                  전체 폭 띠로 끼워 넣는다. 카드를 통째로 한 줄로 늘리면 뒤 카드들이 재배치되면서
                  화면이 통째로 움직였다. 머리(무엇 · 합계) 아래에 상자 보상 줄과 층 기본 보상 줄을 나란히 세운다 */}
              {detailAfterIdx === idx && expandedItem && (expandedItem.zeroed ? (
                  <div className={styles.detail}>
                    <div className={styles.zeroNote}>
                      <span>
                        {expandedItem.name === '어빌리티스톤' && excludeAbilityStone ? '어빌 제외' : '페온 제거'} — 0골드로 계산 (뜨는 확률은 그대로)
                      </span>
                      <span className={styles.zeroGold}>
                        <NextImage src="/gold.webp" alt="" width={17} height={17} />
                        0
                      </span>
                    </div>
                  </div>
              ) : (
                  <div className={dStyles.panel}>
                    <div className={dStyles.head}>
                      <RewardImages visual={expandedVisual} alt="" size="detail" />
                      <div className={dStyles.headInfo}>
                        <span className={dStyles.headName}>{getDisplayName(expandedItem.name)}</span>
                        <span className={dStyles.headQty}>{TIER_LABELS[selectedTier]}층</span>
                      </div>
                      <div className={dStyles.headTotal}>
                        <span className={dStyles.headTotalLabel}>{baseRows.length > 0 ? '상자 + 기본 보상' : '상자 보상'}</span>
                        {expandedItem.unknown ? (
                          <span className={`${dStyles.headTotalVal} ${dStyles.unknown}`}>가치 모름</span>
                        ) : (
                          <span className={dStyles.headTotalVal}>
                            {PEON_ITEMS.has(expandedItem.name) && <PeonBadge off={noPeon} large inline />}
                            <NextImage src="/gold.webp" alt="" width={22} height={22} />
                            {expandedItem.goldValue.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={dStyles.groups}>
                      {/* 이 상자를 골랐을 때만 받는 몫 */}
                      <div className={dStyles.group}>
                        <div className={dStyles.groupHead}>
                          <span className={dStyles.groupTitle}>상자 보상</span>
                          <span className={dStyles.groupSub}>이 상자를 골랐을 때</span>
                          <span className={`${dStyles.groupSum} ${expandedItem.unknown ? dStyles.unknown : ''}`}>
                            {expandedItem.unknown ? '가치 모름' : `${expandedItem.boxGold.toLocaleString()} G`}
                          </span>
                        </div>
                        {getRewardLines(expandedItem.name, expandedItem.rawVal, expandedItem.boxGold).map((line) => (
                          <div key={line.label} className={dStyles.row}>
                            {line.icon && <NextImage src={line.icon} alt="" width={36} height={36} className={dStyles.rowIcon} />}
                            <div className={dStyles.rowText}>
                              <span className={dStyles.rowLabel}>{line.label}</span>
                              <span className={dStyles.rowFormula}>{line.formula}</span>
                            </div>
                            {line.gold === null ? (
                              <span className={`${dStyles.rowGold} ${dStyles.unknown}`}>가치 모름</span>
                            ) : (
                              <span className={dStyles.rowGold}>
                                <NextImage src="/gold.webp" alt="" width={16} height={16} />
                                {line.gold.toLocaleString()}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* 어느 상자를 골라도 층을 깨면 확정으로 받는 몫 — 지옥만 있다 */}
                      {baseRows.length > 0 && (
                        <div className={dStyles.group}>
                          <div className={dStyles.groupHead}>
                            <span className={dStyles.groupTitle}>층 기본 보상</span>
                            <span className={dStyles.groupSub}>어느 상자를 골라도 확정</span>
                            <span className={dStyles.groupSum}>{baseGold.toLocaleString()} G</span>
                          </div>
                          {baseRows.map((row) => (
                            <div key={row.name} className={dStyles.row}>
                              <NextImage src={BASE_REWARD_IMAGES[row.name]} alt="" width={36} height={36} className={dStyles.rowIcon} />
                              <div className={dStyles.rowText}>
                                <span className={dStyles.rowLabel}>{row.name} {row.qty.toLocaleString()}개</span>
                                <span className={dStyles.rowFormula}>개당 {fmtPrice(Math.round(row.unitPrice * 10) / 10)} G · 거래소 시세</span>
                              </div>
                              <span className={dStyles.rowGold}>
                                <NextImage src="/gold.webp" alt="" width={16} height={16} />
                                {row.gold.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
              ))}
              {idx === lastRewardIdx && !packageSharesRow && packageCard}
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
