'use client';

// 아제나 · 아르케의 축복 [28일] — 2부(2026-12-23) 구성 기준 가치 페이지 (/package/azena-blessing).
// 일반 패키지 글과 달리 꾸준히 사는 기간제라, 내 전투력(보상 단계)을 넣어 보는 한 장짜리 계산 페이지다.
// 계산은 lib/blessing-value.ts — DB 를 쓰지 않고 시세만 받아 그린다. 설명 글은 줄이고 그림 + 숫자로 보여 준다.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Container } from 'react-bootstrap';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { AZENA_DEFAULT_WON_PER_100_GOLD } from '@/lib/azena-blessing';
import { TICKET_GRADE } from '@/lib/hell-reward-calc';
import {
  BLESSING_GRADES, AZENA_BLESSING_PRICE_WON, ARKE_BLESSING_PRICE_WON,
  AZENA_EXCLUDED, ARKE_EXCLUDED,
  BLESSING_DAYS, BLESSING_WEEKS, FRAGMENT_RATE, AZENA_BOX_PER_WEEK,
  AZENA_REVIEW_TEXT, ARKE_PENDING_TEXT,
  QUEST_DEFAULT_OFF, getQuestRewardValues, questExpectedValue, calcAzenaBlessing, calcArkeBlessing, getFragmentOutcomes, getAzenaBoxOutcomes, getAzenaDailyOptions,
  getCompassRewards, getCompassValue, COMPASS_BLESSED_USES, COMPASS_SPECIAL_RATE, COMPASS_SPECIAL_RATE_BLESSED,
  type FragmentOutcome,
} from '@/lib/blessing-value';
import SharePie from '@/components/package/SharePie';
import { ICON_TINTS } from '@/lib/package-icon-tints';
import pkg from '@/app/package/package.module.css';
import s from './AzenaBlessingValue.module.css';
import TicketTierPicker from '@/components/package/TicketTierPicker';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import AdBanner from '@/components/ads/AdBanner';

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
// 전투력 구간 라벨 — 그 구간의 전투력 하한 (일반 패키지 상세 · 지옥 보상과 같은 숫자)
const GRADE_LABELS = BLESSING_GRADES.map(({ powerMin }) => powerMin.toLocaleString('ko-KR'));

// 비중 원 조각 색 — 구성 줄마다 정해 둔 색. 없는 줄(선택 상자)은 그 아이템 그림색(ICON_TINTS)
const SHARE_TINTS: Record<string, string> = {
  quest: '#3d6fb8', fragment: '#b83d3f', essence: '#77b83d', box: '#7c3db8', compass: '#b88e3d', ticket: '#3da5b8', buff: '#b8603d',
};

type Tab = 'azena' | 'arke';
// 축복마다 페이지가 따로다(2026-12-28) — /package/azena-blessing, /package/arke-blessing. 한 페이지에서 고르는 버튼은 두지 않는다
const SHOWN_TABS: Tab[] = [];
const ALL_TABS: { key: Tab; name: string; unit: string; image: string; price: number; excluded: string[] }[] = [
  { key: 'azena', name: '아제나의 축복', unit: '캐릭터', image: '/content/blessing-azena.webp', price: AZENA_BLESSING_PRICE_WON, excluded: AZENA_EXCLUDED },
  { key: 'arke', name: '아르케의 축복', unit: '원정대', image: '/content/blessing-arke.webp', price: ARKE_BLESSING_PRICE_WON, excluded: ARKE_EXCLUDED },
];
const TABS = ALL_TABS.filter((t) => SHOWN_TABS.includes(t.key));

/** 계산 결과 칸의 골드 값 — 일반 패키지 상세와 같은 형식 ("= [골드] 42,000") */
function ResultGold({ v }: { v: number }) {
  return (
    <span className={pkg.resultRowValueGold}>
      ={' '}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={pkg.goldIconInline} />
      {fmt(v)}
    </span>
  );
}

function Gold({ v, big = false }: { v: number; big?: boolean }) {
  return (
    <span className={`${s.gold} ${big ? s.goldBig : ''}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/gold.webp" alt="골드" />
      {fmt(v)}
    </span>
  );
}

export default function AzenaBlessingValue({ blessing = 'azena' }: { blessing?: Tab }) {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>(blessing);
  const [grade, setGrade] = useState<number>(TICKET_GRADE);
  const [rateText, setRateText] = useState(() => String(AZENA_DEFAULT_WON_PER_100_GOLD));

  useEffect(() => {
    let alive = true;
    fetchLatestPrices()
      .then((p) => { if (alive) setPrices(p as Record<string, number>); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, []);

  const wonPer100 = parseFloat(rateText) || 0;
  const goldPerWon = wonPer100 > 0 ? 100 / wonPer100 : 0;

  // 의뢰 보상 가치 직접 입력 — '단계:보상키' → 1회 가치(골드). 넣은 칸은 시세 대신 이 값으로 계산한다
  const [valueEdits, setValueEdits] = useState<Record<string, string>>({});
  const editKey = (key: string) => `${grade}:${key}`;
  const gradeHasEdits = Object.keys(valueEdits).some((k) => k.startsWith(`${grade}:`));
  // 체크를 끈 보상 — 0골드로 계산한다 (보상 키, 단계와 무관). 조율석 4종은 처음부터 꺼 둔다
  const [offKeys, setOffKeys] = useState<Record<string, boolean>>(QUEST_DEFAULT_OFF);
  const questRows = useMemo(() => getQuestRewardValues(grade, prices).map((r) => {
    if (offKeys[r.key]) return { ...r, value: 0, known: true, edited: false, off: true };
    const text = valueEdits[`${grade}:${r.key}`];
    if (text == null || text === '') return { ...r, edited: false, off: false };
    return { ...r, value: Number(text) || 0, known: true, edited: true, off: false };
  }), [grade, prices, valueEdits, offKeys]);
  const questEV = useMemo(() => questExpectedValue(questRows), [questRows]);
  // 일일 선택 상자에서 고른 것 — null 이면 가치가 가장 높은 것
  const [dailyChoice, setDailyChoice] = useState<string | null>(null);
  const dailyOptions = useMemo(() => getAzenaDailyOptions(prices), [prices]);
  const dailyPicked = dailyOptions.find((o) => o.id === dailyChoice) ?? dailyOptions[0];
  const azena = useMemo(() => calcAzenaBlessing(questEV, prices, goldPerWon, grade, dailyChoice), [questEV, prices, goldPerWon, grade, dailyChoice]);
  const arke = useMemo(() => calcArkeBlessing(questEV, prices, goldPerWon, grade), [questEV, prices, goldPerWon, grade]);
  // 황금 나침반 — 아제나는 캐릭터 보상, 아르케는 원정대 보상을 강화한다
  const compassPart = tab === 'arke' ? 'roster' as const : 'character' as const;
  const compassRewards = useMemo(() => getCompassRewards(compassPart, grade, prices, goldPerWon), [compassPart, grade, prices, goldPerWon]);
  const compassValue = useMemo(() => getCompassValue(compassPart, grade, prices, goldPerWon), [compassPart, grade, prices, goldPerWon]);
  const results = { azena, arke };
  // 축복의 편린 — 1개를 열면 나오는 것 (아제나만)
  const fragOutcomes = useMemo(() => getFragmentOutcomes(prices), [prices]);
  const fragEV = fragOutcomes.reduce((sum, o) => sum + o.ev, 0);
  const fragCount = BLESSING_DAYS * FRAGMENT_RATE;
  // 클리어 랜덤 상자 — 1개를 열면 나오는 것 (아제나만)
  const boxOutcomes = useMemo(() => getAzenaBoxOutcomes(prices), [prices]);
  const boxEV = boxOutcomes.reduce((sum, o) => sum + o.ev, 0);
  const boxCount = AZENA_BOX_PER_WEEK * BLESSING_WEEKS;

  // 확률 보상 표 — 그림 · 이름 · 확률 막대 · 확률 · 기댓값 몫
  const outcomeList = (list: FragmentOutcome[]) => {
    const maxP = Math.max(...list.map((o) => o.p));
    return (
      <ul className={s.frag}>
        {list.map((o) => (
          <li key={o.key}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={o.icon} alt="" />
            <span className={s.fragName}>{o.name}</span>
            <span className={s.fragBar}><i style={{ width: `${(o.p / maxP) * 100}%` }} /></span>
            <span className={s.fragP}>{o.p}%</span>
            <span className={s.fragEv}>{fmt(o.ev)}</span>
          </li>
        ))}
      </ul>
    );
  };
  const cur = ALL_TABS.find((t) => t.key === tab) ?? ALL_TABS[0];
  const result = results[tab];
  const rows = [...result.rows].sort((a, b) => b.gold - a.gold);

  const pct = (b: number | null) => (b == null || !loaded ? '' : `${b >= 0 ? '+' : ''}${b.toFixed(0)}%`);

  // 비중 원 — 값이 있는 구성만, 큰 순
  const shareRows = result.total > 0
    ? rows.filter((r) => r.gold > 0).map((r) => ({ key: r.key, name: r.name, icon: r.icon, sub: r.gold, pct: (r.gold / result.total) * 100, peon: false, tint: SHARE_TINTS[r.key] ?? ICON_TINTS[r.icon] ?? '#64748b' }))
    : [];

  // 구성 줄을 눌렀을 때 그 아래로 펼쳐지는 내용 — 선택 상자(고르기) · 편린 · 클리어 상자(확률 표)
  const [openKey, setOpenKey] = useState<string | null>(null);
  const rowDetail = (key: string) => {
    if (key === 'dailyBox') {
      return (
        <div className={s.options}>
          {dailyOptions.map((o) => (
            <button
              key={o.id}
              type="button"
              className={`${s.option} ${o.id === dailyPicked.id ? s.optionOn : ''}`}
              onClick={() => setDailyChoice(o.id)}
              aria-pressed={o.id === dailyPicked.id}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={o.icon} alt="" />
              <span className={s.optionName}>{o.name} <b>{o.amount}</b></span>
              <Gold v={o.gold} />
            </button>
          ))}
        </div>
      );
    }
    if (key === 'fragment') {
      return (
        <>
          <div className={s.fragFlow}>
            <span><b>{BLESSING_DAYS}</b>회</span>
            <i>×</i>
            <span><b>{Math.round(FRAGMENT_RATE * 100)}</b>%</span>
            <i>=</i>
            <span className={s.fragFlowOut}><b>{fragCount.toFixed(1)}</b>개</span>
            <i>×</i>
            <Gold v={fragEV} />
          </div>
          {outcomeList(fragOutcomes)}
        </>
      );
    }
    if (key === 'box') {
      return (
        <>
          <div className={s.fragFlow}>
            <span>주 <b>{AZENA_BOX_PER_WEEK}</b>회</span>
            <i>×</i>
            <span><b>{BLESSING_WEEKS}</b>주</span>
            <i>=</i>
            <span className={s.fragFlowOut}><b>{boxCount}</b>개</span>
            <i>×</i>
            <Gold v={boxEV} />
          </div>
          {outcomeList(boxOutcomes)}
        </>
      );
    }
    if (key === 'compass') {
      const pc = (x: number) => `${Math.round(x * 100)}%`;
      return (
        <>
          {/* 1회 기댓값 — 그냥 열 때 → 강화하고 열 때. 그 차이 × 4회가 이 줄의 값 */}
          <div className={s.fragFlow}>
            <span>기본 <Gold v={compassValue.base} /></span>
            <i>→</i>
            <span>강화 <Gold v={compassValue.blessed} /></span>
            <i>=</i>
            <span className={s.fragFlowOut}>+<Gold v={compassValue.gain} /></span>
            <i>×</i>
            <span><b>{COMPASS_BLESSED_USES}</b>회</span>
          </div>
          <ul className={s.compassRules}>
            <li><span>보상 칸</span><b>{compassValue.slots}</b><i>→</i><b>{compassValue.slots + 2}</b></li>
            <li><span>고르는 개수</span><b>1</b><i>→</i><b>2</b></li>
            <li><span>스페셜 확률</span><b>{pc(COMPASS_SPECIAL_RATE)}</b><i>→</i><b>{pc(COMPASS_SPECIAL_RATE_BLESSED)}</b></li>
          </ul>
          {/* 보상 표 — 칸 하나가 그 종류일 확률, 노말 / 스페셜 수량과 가치 */}
          <ul className={s.compass}>
            <li className={s.compassHead}><span /><span>{compassPart === 'roster' ? '원정대 보상' : '캐릭터 보상'} · {grade}단계</span><span>확률</span><span>노말</span><span>스페셜</span></li>
            {compassRewards.map((r) => (
              <li key={r.key} className={r.known && r.special > 0 ? '' : s.compassDim}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.icon} alt="" />
                <span className={s.fragName}>{r.name}</span>
                <span className={s.fragP}>{r.p % 1 === 0 ? r.p : r.p.toFixed(1)}%</span>
                {[[r.normalText, r.normal], [r.specialText, r.special]].map(([text, gold], i) => (
                  <span key={i} className={s.compassCell}>
                    <small>{text}</small>
                    {r.known ? (gold as number) > 0 ? <b>{fmt(gold as number)}</b> : <em>0</em> : <em>가치 모름</em>}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </>
      );
    }
    return null;
  };

  return (
    <Container fluid style={{ maxWidth: '1100px' }}>
      {/* 바깥 틀도 일반 패키지 상세의 것 — 이득률 색 변수(--benefit-up 등)가 여기서 정해진다 */}
      <div className={pkg.detailWrapper}>
        {/* 머리 — 일반 패키지 상세와 같은 구조 · 같은 스타일: 목록으로 돌아가기 → 뱃지 줄 → 제목 */}
        <Link href="/package" className={pkg.backLink}>
          &#8592; 목록으로 돌아가기
        </Link>
        <div className={`${pkg.detailHeader} ${s.headRow}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cur.image} alt="" className={s.headImg} />
          <div className={s.headText}>
            <div className={pkg.detailBadgeRow}>
              <span className={`${pkg.typeBadge} ${pkg.typeBadgeNormal}`}>기간제</span>
              <span className={s.pendingChip}>{tab === 'arke' ? ARKE_PENDING_TEXT : AZENA_REVIEW_TEXT}</span>
            </div>
            <h1 className={pkg.detailTitle}>{cur.name} [28일]</h1>
          </div>
        </div>

        {/* 축복 고르기 — 그림 + 가격 + 효율 */}
        {TABS.length > 1 && <div className={s.tabs}>
          {TABS.map((t) => {
            const r = results[t.key];
            return (
              <button key={t.key} type="button" className={`${s.tab} ${tab === t.key ? s.tabOn : ''}`} onClick={() => setTab(t.key)} aria-pressed={tab === t.key}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.image} alt="" className={s.tabImg} />
                <span className={s.tabText}>
                  <b>{t.name}</b>
                  <span>{t.unit} · {t.price.toLocaleString('ko-KR')}원</span>
                </span>
                {r.benefit != null && loaded && (
                  <em className={r.benefit >= 0 ? s.up : s.down}>{pct(r.benefit)}</em>
                )}
              </button>
            );
          })}
        </div>}

        <div className={`${pkg.detailSplitRow} ${s.splitFill}`}>
          {/* 왼쪽: 계산 결과(가격 ↔ 가치 비교만) + 일반 상세의 광고 자리에 의뢰 1회 보상 */}
          <div className={`${pkg.resultPanel} ${s.leftCol}`}>
          {/* 계산 결과 — 큰 숫자 + 구성별 그림 줄 */}
          <section className={`${s.card} ${pkg.detailCard}`}>
            {/* 계산 결과 — 일반 패키지 상세의 계산 결과 칸 그대로: 가격 → 골드 환산 → 기대값 → 이득률 → 환율 상자 */}
            <h2 className={pkg.detailCardHeader}>계산 결과</h2>
            <div className={pkg.resultRow}>
              <span className={pkg.resultRowLabel}>패키지 가격</span>
              <span className={pkg.resultRowValue}>{cur.price.toLocaleString('ko-KR')}원 <small className={s.priceUnit}>{cur.unit}당</small></span>
            </div>
            {goldPerWon > 0 && (
              <div className={pkg.resultRow}>
                <span className={pkg.resultCashNum}>{cur.price.toLocaleString('ko-KR')}원</span>
                <ResultGold v={result.priceGold} />
              </div>
            )}
            <div className={pkg.resultRow}>
              <span className={pkg.resultRowLabel}>28일 기대값</span>
              <ResultGold v={result.total} />
            </div>
            {result.benefit != null && loaded && (
              <div className={`${pkg.resultRow} ${pkg.resultRowKey}`}>
                <span className={pkg.resultRowLabel}>이득률</span>
                <span className={`${pkg.resultBenefitBadge} ${result.benefit >= 0 ? pkg.resultBenefitUp : pkg.resultBenefitDown}`}>
                  {result.benefit >= 0 ? '+' : ''}{result.benefit.toFixed(1)}%
                </span>
              </div>
            )}
            {/* 값을 못 매긴 것 · 뺀 것은 0골드로 들어갔다는 안내 — 이득률 바로 아래 */}
            <p className={s.resultNote}>가치 모름 · 제외한 보상은 0골드로 계산했습니다.</p>
            <div className={pkg.resultFooter}>
              <div className={pkg.resultRateBox}>
                <span className={pkg.resultRateBoxLabel}>환율</span>
                <div className={pkg.resultRateInput}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={pkg.resultRateIcon} />
                  <span className={pkg.resultRateFixed}>100</span>
                  <span className={pkg.resultRateSep}>:</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src="/royal.webp" alt="로얄 크리스탈" className={pkg.resultRateIcon} />
                  <input
                    type="number"
                    className={pkg.resultRateNumber}
                    value={rateText}
                    onChange={(e) => setRateText(e.target.value)}
                    min={1}
                    step="any"
                    aria-label="100골드당 원화 환율"
                  />
                </div>
              </div>
            </div>
          </section>
          {/* 모험가 의뢰 1회 보상 — 그림 칸. 값을 모르는 보상은 흐리게 + '가치 모름' */}
          <section className={`${pkg.detailCard} ${s.sideCard}`}>
            <div className={s.questHead}>
              <h2 className={s.cardTitle}>의뢰 1회 <small>{grade}단계</small></h2>
              {gradeHasEdits && (
                <button
                  type="button"
                  className={s.resetBtn}
                  onClick={() => setValueEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith(`${grade}:`))))}
                >
                  시세로 되돌리기
                </button>
              )}
              <Gold v={questEV} />
            </div>
            {/* 보상 칸 — 상자 없이 그림 + 수량 배지 + 그 아래 1회 가치(PC방 페이지와 같은 모양).
                그림을 누르면 그 보상을 계산에서 빼고(흐려진다), 가치 숫자는 눌러서 직접 고친다 */}
            <div className={s.quest}>
              {questRows.map((r) => {
                const on = r.known && !r.off;
                // 배지에는 개수만 — '영웅 선택 1개' 같은 글은 숫자만 남기고 전체는 툴팁에 둔다
                const qty = /^[0-9,]+$/.test(r.amountText) ? r.amountText : (r.amountText.match(/([0-9,]+)개$/)?.[1] ?? '');
                const longQty = qty.length > 6;
                return (
                  <div key={r.key} className={`${s.questItem} ${on ? '' : s.questItemOff}`}>
                    <button
                      type="button"
                      className={s.questIcon}
                      aria-pressed={!r.off}
                      aria-label={`${r.label} ${r.amountText} — 가치 계산에 ${r.off ? '넣기' : '빼기'}`}
                      title={`${r.label} · ${r.amountText === '-' ? '1개' : r.amountText} · 등장 ${r.rate}%`}
                      onClick={() => setOffKeys((prev) => ({ ...prev, [r.key]: !prev[r.key] }))}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.image} alt="" className={r.gold ? s.boundCoin : ''} />
                      {qty && !longQty && <span>{qty}</span>}
                    </button>
                    {/* 실링처럼 긴 수량(3,500,000)은 배지에 넣으면 그림 밖으로 삐져나온다 — 그림 아래 · 골드 위 한 줄로 */}
                    {longQty && <span className={s.questQty}>{qty}</span>}
                    {/* 1회 가치 — 직접 고칠 수 있다. 비우면 시세 값으로 돌아간다 */}
                    <label className={`${s.questGold} ${r.edited ? s.questGoldEdited : ''}`}>
                      {(r.known || r.edited) && !r.off && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src="/gold.webp" alt="골드" />
                      )}
                      <input
                        inputMode="numeric"
                        aria-label={`${r.label} 1회 가치`}
                        value={r.off ? '' : r.edited ? valueEdits[editKey(r.key)] : (r.known ? fmt(r.value) : '')}
                        disabled={r.off}
                        placeholder={r.off ? '제외' : '가치 모름'}
                        // 숫자는 글자 수만큼, 비었을 때는 안내 글(가치 모름 · 제외)이 다 보이는 폭 — 한글은 숫자보다 넓어 ch 로 세면 잘린다
                        style={{ width: !r.off && (r.edited || r.known) ? `${Math.max(3, (r.edited ? valueEdits[editKey(r.key)] : fmt(r.value)).length)}ch` : '4.6rem' }}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '');
                          setValueEdits((prev) => ({ ...prev, [editKey(r.key)]: clean }));
                        }}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </section>
          </div>

          {/* 오른쪽: 구성 — 일반 상세의 아이템 카드와 같은 칸. 누르면 아래에 내용물 · 확률이 펼쳐진다 */}
          <section className={`${pkg.itemCardsSection} ${pkg.detailCard} ${s.itemsFill}`}>
            <div className={pkg.cardHeaderRow}>
              <h2 className={pkg.detailCardHeader}>28일 구성 ({rows.length + cur.excluded.length}종)</h2>
              <TicketTierPicker
                labels={GRADE_LABELS}
                prices={[]}
                value={grade - 1}
                onChange={(i) => setGrade(BLESSING_GRADES[i].grade)}
                name={cur.name}
                unit=""
                prefix="전투력 "
                head="전투력"
                pillPrice={false}
                title="전투력 구간마다 보상 수량이 다르다 — 내 캐릭터의 구간"
              />
            </div>
            <div className={`${pkg.itemCardsGrid} ${s.itemsGrid}`}>
              {rows.map((r) => {
                const hasDetail = rowDetail(r.key) != null;
                const open = hasDetail && openKey === r.key;
                return (
                  <div
                    key={r.key}
                    className={`${pkg.itemCard} ${hasDetail ? s.itemBtn : ''} ${open ? s.itemOpen : ''}`}
                    role={hasDetail ? 'button' : undefined}
                    tabIndex={hasDetail ? 0 : undefined}
                    aria-expanded={hasDetail ? open : undefined}
                    onClick={hasDetail ? () => setOpenKey(open ? null : r.key) : undefined}
                    onKeyDown={hasDetail ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenKey(open ? null : r.key); } } : undefined}
                  >
                    <div className={pkg.itemCardIconWrap}>
                      <div className={pkg.itemCardIconBox}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src={r.icon} alt={r.name} className={pkg.itemCardIcon} />
                      </div>
                    </div>
                    <div className={pkg.itemCardName}>{r.name}</div>
                    {hasDetail && <div className={pkg.itemCardNameNote}>{open ? '접기' : '내용 보기'}</div>}
                    <div className={pkg.itemCardBottom}>
                      <div className={pkg.itemCardPriceLine}>{fmt(r.unit)}G x {r.count}</div>
                      <div className={pkg.itemCardSubtotal}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={pkg.itemCardGoldIcon} />
                        {fmt(r.gold)}
                      </div>
                    </div>
                  </div>
                );
              })}
              {/* 값을 매기지 못한 혜택 — 0골드가 아니라 '가치 모름' */}
              {cur.excluded.map((name) => (
                <div key={name} className={`${pkg.itemCard} ${s.itemUnknown}`}>
                  <div className={pkg.itemCardIconWrap}><span className={s.itemUnknownMark} aria-hidden="true">?</span></div>
                  <div className={pkg.itemCardName}>{name}</div>
                  <div className={pkg.itemCardBottom}><div className={pkg.itemCardPriceLine}>가치 모름</div></div>
                </div>
              ))}
            </div>
            {openKey && rows.some((r) => r.key === openKey) && (
              <div className={s.itemDetail}>
                <h3 className={s.itemDetailTitle}>{rows.find((r) => r.key === openKey)?.name}</h3>
                {rowDetail(openKey)}
              </div>
            )}
          </section>

        </div>

        {/* 가로로 긴 광고 — 비중 위. 넓은 화면 728×90, 모바일 320×100 (2026-12-29) */}
        <div style={{ marginTop: '0.85rem' }}>
          <DesktopBannerAd wide />
          <div className="d-block d-lg-none"><AdBanner index={0} /></div>
        </div>
        {/* 구성 비중 — 일반 패키지 상세와 같은 원. 좁은 칸에는 안 들어가서 두 칸 아래에 가로로(원 왼쪽 · 범례 오른쪽) 둔다 */}
        {shareRows.length >= 2 && (
          <section className={`${s.card} ${s.shareCard}`}>
            <h2 className={s.cardTitle}>비중</h2>
            <SharePie rows={shareRows} basis={result.total} basisLabel="28일 기대값" noPeon={false} />
          </section>
        )}
      </div>
    </Container>
  );
}
