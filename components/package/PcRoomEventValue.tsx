'use client';

// PC방 접속 이벤트 효율 (/package/pcroom-event)
// 화면 뼈대는 '다섯 칸 게이지' 두 줄이다 — 주간(2 · 4 · 6 · 8 · 10시간)과 누적(20 · 40 · 60 · 80 · 100시간).
// 칸마다 위에 게이지 한 토막, 아래에 그 구간 보상이 붙어 있어 채운 만큼 토막이 차고 보상에 불이 켜진다.
// 주간 칸은 누르면 그 시간으로 바뀐다. 아이콘을 누르면 아래 한 줄에 이름 · 가치가 나오고 값을 직접 고칠 수 있다.
// 그 아래 '행운 상자' 줄 — PC방에 간 날마다 받는 랜덤 상자 3개의 기댓값(확률 표 23종).
// 계산은 lib/pcroom-event.ts — DB 를 쓰지 않고 시세만 받아 그린다.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Container } from 'react-bootstrap';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { AZENA_DEFAULT_WON_PER_100_GOLD } from '@/lib/azena-blessing';
import {
  PCROOM_TITLE, PCROOM_WEEKS, PCROOM_WEEKLY_MAX_HOURS, PCROOM_TOTAL_HOURS, PCROOM_DEFAULT_FEE, PCROOM_WEEK_RECORD_MAX,
  pcroomDaysPerWeek, pcroomWeeksLeft, getPcroomValues, getPcroomLucky, simulatePcroom,
  type PcroomTierValue, type PcroomItemValue,
} from '@/lib/pcroom-event';
import vp from './ValuePage.module.css';
import p from './PcRoomEventValue.module.css';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import AdBanner from '@/components/ads/AdBanner';

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
const onlyDigits = (text: string) => text.replace(/[^0-9]/g, '');
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
// 아이콘을 줄마다 고르게 나눈다 — 5개면 4 + 1 이 아니라 3 + 2, 4개면 2 + 2
function balancedRows<T>(list: T[], maxPerRow: number): T[][] {
  const rowCount = Math.ceil(list.length / maxPerRow);
  const per = Math.ceil(list.length / rowCount);
  return Array.from({ length: rowCount }, (_, i) => list.slice(i * per, (i + 1) * per));
}

// 수량 표기 — 1만 이상은 만 단위로 줄인다 (6,000,000 → 600만)
const qtyText = (n: number) => (n >= 10000 && n % 10000 === 0 ? `${(n / 10000).toLocaleString('ko-KR')}만` : n.toLocaleString('ko-KR'));

function Gold({ value, className = '' }: { value: number; className?: string }) {
  return (
    <span className={`${vp.gold} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/gold.webp" alt="골드" />
      {fmt(value)}
    </span>
  );
}

export default function PcRoomEventValue() {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [rateText, setRateText] = useState(() => String(AZENA_DEFAULT_WON_PER_100_GOLD));
  const [feeText, setFeeText] = useState(String(PCROOM_DEFAULT_FEE));
  const [hoursText, setHoursText] = useState(String(PCROOM_WEEKLY_MAX_HOURS));
  // 가는 주 — 1 ~ 10주차를 주차마다 켜고 끈다. 켠 주 수만큼 매주 같은 시간을 간다고 계산한다. 기본은 10주 전부(목록 타일과 같은 기준)
  const [weekOn, setWeekOn] = useState<boolean[]>(() => Array(PCROOM_WEEKS).fill(true));
  const weeks = weekOn.filter(Boolean).length;
  // 이번 주가 몇 주차인지 — 지난 주차 · 이번 주 표시에 쓴다 (서버 렌더와 어긋나지 않게 마운트 뒤에 오늘 날짜로 맞춘다)
  const [curWeek, setCurWeek] = useState(0);
  const [doneText, setDoneText] = useState('');
  // 한 주에 PC방에 가는 날 수 — 행운 상자는 하루 1시간을 채우면 3개(하루 최대)라 가는 날 수가 개수를 정한다.
  // 기본은 목록 타일과 같은 값(주 10시간 → 주 2일)
  const [daysPick, setDaysPick] = useState(() => pcroomDaysPerWeek(PCROOM_WEEKLY_MAX_HOURS));
  // 보상 가치 직접 입력 — 줄 key → 그 줄 전체 가치(골드). 비우면 시세 값으로 돌아간다
  const [edits, setEdits] = useState<Record<string, string>>({});
  // 눌러서 보고 있는 아이콘 (주간 · 누적 따로)
  // 행운 상자 목록(23종) — 접어 두고, 상자 줄을 누르면 펼친다
  const [luckyOpen, setLuckyOpen] = useState(false);
  const [picked, setPicked] = useState<{ weekly: string | null; total: string | null; lucky: string | null }>({ weekly: null, total: null, lucky: null });

  useEffect(() => {
    let alive = true;
    fetchLatestPrices()
      .then((res) => { if (alive) setPrices(res as Record<string, number>); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    setCurWeek(PCROOM_WEEKS - pcroomWeeksLeft() + 1);
    return () => { alive = false; };
  }, []);

  const wonPer100 = parseFloat(rateText) || 0;
  const goldPerWon = wonPer100 > 0 ? 100 / wonPer100 : 0;
  const fee = Number(feeText) || 0;
  const hours = Math.min(PCROOM_WEEK_RECORD_MAX, Number(hoursText) || 0);
  // 주당 시간 입력 — 하루 10시간까지만 기록되므로 한 주 70시간을 넘겨 적을 수 없다
  const onHours = (text: string) => {
    const clean = onlyDigits(text);
    setHoursText(clean === '' ? '' : String(Math.min(PCROOM_WEEK_RECORD_MAX, Number(clean))));
  };
  const done = Math.min(PCROOM_TOTAL_HOURS, Number(doneText) || 0);
  // 하루에 1시간은 채워야 상자를 받는다 — 가는 날 수는 그 주에 채우는 시간을 넘을 수 없다
  const daysFor = (h: number) => Math.max(0, Math.min(7, daysPick, Math.floor(h)));
  const days = daysFor(hours);

  const values = useMemo(() => getPcroomValues(prices, goldPerWon, edits), [prices, goldPerWon, edits]);
  // 행운 상자 — 1개 기댓값. 가는 날마다 3개씩 받는다
  const lucky = useMemo(() => getPcroomLucky(prices, goldPerWon, edits), [prices, goldPerWon, edits]);
  const plan = useMemo(() => simulatePcroom(values, hours, weeks, done, fee, goldPerWon, { ev: lucky.ev, days }), [values, hours, weeks, done, fee, goldPerWon, lucky.ev, days]);
  // 주당 시간별 효율 — 막대 눈금 위에 작게 적는다
  const byHours = useMemo(
    () => Object.fromEntries([2, 4, 6, 8, 10].map((h) => [h, simulatePcroom(values, h, weeks, done, fee, goldPerWon, { ev: lucky.ev, days: Math.max(0, Math.min(7, daysPick, h)) }).benefit])) as Record<number, number | null>,
    [values, weeks, done, fee, goldPerWon, lucky.ev, daysPick],
  );

  // 최대 효율 — 주당 시간(1 ~ 70) · 가는 주 수(1 ~ 10)를 전부 돌려 효율이 가장 높은 조합. 가는 날은 그 시간으로 갈 수 있는 최대(하루 1시간씩, 최대 7일)
  const best = useMemo(() => {
    let top: { hours: number; weeks: number; days: number; benefit: number } | null = null;
    for (let w = 1; w <= PCROOM_WEEKS; w++) {
      for (let h = 1; h <= PCROOM_WEEK_RECORD_MAX; h++) {
        const d = Math.min(7, h);
        const b = simulatePcroom(values, h, w, done, fee, goldPerWon, { ev: lucky.ev, days: d }).benefit;
        if (b != null && (top == null || b > top.benefit + 1e-9)) top = { hours: h, weeks: w, days: d, benefit: b };
      }
    }
    return top;
  }, [values, done, fee, goldPerWon, lucky.ev]);
  const isBest = best != null && plan.benefit != null && plan.benefit >= best.benefit - 1e-6;
  const applyBest = () => {
    if (!best) return;
    setHoursText(String(best.hours));
    setDaysPick(best.days);
    // 주 수가 10보다 적으면 뒤쪽(남은) 주차부터 켠다
    setWeekOn(Array.from({ length: PCROOM_WEEKS }, (_, i) => i >= PCROOM_WEEKS - best.weeks));
  };

  const pct = (b: number | null) => (b == null || !loaded ? '-' : `${b >= 0 ? '+' : ''}${b.toFixed(0)}%`);
  const tone = (b: number | null) => (b == null || !loaded ? '' : b >= 0 ? vp.up : vp.down);

  // 고른 아이콘 — 그 칸 바로 아래에 펼친다: 큰 그림 + 이름 + 계산식(수량 × 단가 = 가치) + 값의 근거 + 직접 입력
  const unitText = (n: number) => (n > 0 && n < 100 ? n.toLocaleString('ko-KR', { maximumFractionDigits: 1 }) : fmt(n));
  const inspector = (it: PcroomItemValue, mult: number) => (
    <div className={p.inspect}>
      <span className={`${p.inspectArt} ${it.key === 't100-avatar' ? p.inspectArtBig : ''}`}>
        {it.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img loading="lazy" decoding="async" src={it.icon} alt="" />
        ) : <i aria-hidden="true">?</i>}
      </span>
      <div className={p.inspectBody}>
        <b className={p.inspectName}>{it.name}</b>
        {/* 계산식 — 수량 × 단가 = 가치. 주간 보상은 1주 수량 × 주 수부터 적는다 */}
        <div className={p.formula}>
          {it.per > 1 && <span className={p.formulaPre}>상자 {(it.qty * mult).toLocaleString('ko-KR')}개 × {qtyText(it.per)}</span>}
          {mult > 1 && <span className={p.formulaPre}>1주 {qtyText(it.qty * it.per)}개 × {mult}주</span>}
          <span className={p.formulaLine}>
            <b>{qtyText(it.qty * it.per * mult)}</b>개
            <i>×</i>
            {it.known ? (
              <span className={vp.gold}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/gold.webp" alt="골드" />
                {unitText(it.unit)}
              </span>
            ) : <em>가치 모름</em>}
            <i>=</i>
            <Gold value={it.value * mult} className={p.formulaTotal} />
          </span>
        </div>
        <span className={p.basis}>{it.basis}</span>
        <label className={p.inspectValue}>
          <span>{mult > 1 ? '1주치 가치 직접 입력' : '가치 직접 입력'}</span>
          <input
            className={`${vp.cellInput} ${it.edited ? vp.cellInputEdited : ''}`}
            inputMode="numeric"
            aria-label={`${it.name} ${it.qty}개 가치`}
            value={it.edited ? edits[it.key] : ''}
            placeholder={it.known ? fmt(it.value) : '골드'}
            onChange={(e) => setEdits((prev) => ({ ...prev, [it.key]: onlyDigits(e.target.value) }))}
          />
          {it.edited && <button type="button" className={p.inspectReset} onClick={() => setEdits((prev) => ({ ...prev, [it.key]: '' }))}>되돌리기</button>}
        </label>
      </div>
    </div>
  );

  // 구간 한 칸 — 게이지 토막 + 시간 · 효율 · 가치 + 아이콘. fill = 토막이 찬 정도(0 ~ 1), soft = 앞으로 채울 몫(옅게)
  // mult = 받는 횟수 — 주간 보상은 남은 주 수만큼 곱한 수량 · 가치를 적는다 (파괴석 500 × 10주 = 5,000)
  const cluster = (
    group: 'weekly' | 'total', t: PcroomTierValue, on: boolean, shown: PcroomItemValue | null,
    opt: { fill: number; soft?: number; note?: React.ReactNode; mult?: number; onPick?: () => void; wide?: boolean },
  ) => {
    const mult = opt.mult ?? 1;
    const seg = (
      <>
        {opt.soft != null && <span className={p.segSoft} style={{ width: `${clamp(opt.soft, 0, 1) * 100}%` }} />}
        <span className={p.segFill} style={{ width: `${clamp(opt.fill, 0, 1) * 100}%` }} />
      </>
    );
    const head = (
      <>
        <b>{t.hours}시간</b>
        {opt.note}
        <Gold value={t.value * mult} />
      </>
    );
    return (
      <li key={t.hours} className={`${p.stop} ${on ? p.stopOn : ''} ${opt.wide ? p.stopWide : ''}`}>
        {opt.onPick ? (
          <button type="button" className={p.stopTop} onClick={opt.onPick} aria-label={`주 ${t.hours}시간으로 보기`}>
            <span className={p.seg}>{seg}</span>
            <span className={p.stopHead}>{head}</span>
          </button>
        ) : (
          <div className={p.stopTop}>
            <span className={p.seg}>{seg}</span>
            <span className={p.stopHead}>{head}</span>
          </div>
        )}
        {/* 아이콘마다 아래에 가치를 적는다. 값 있는 것 먼저, 줄은 고르게(5개 = 3 + 2) — 값 없는 것은 흐리게만 한다 */}
        {[[...t.items.filter((it) => it.value > 0), ...t.items.filter((it) => !(it.value > 0))]].map((list, gi) => list.length > 0 && (
          <div key={gi} className={`${p.icons} ${gi === 1 ? p.iconsRest : ''}`}>
            {balancedRows(list, opt.wide ? 8 : 3).map((row, ri) => (
            <div key={ri} className={p.iconRow}>
            {row.map((it) => (
              <div key={it.key} className={`${p.item} ${it.value > 0 ? '' : p.itemRest}`}>
                <button
                  type="button"
                  className={`${p.icon} ${it.key === 't100-avatar' ? p.iconBig : ''} ${shown?.key === it.key ? p.iconPicked : ''} ${it.known ? '' : p.iconUnknown}`}
                  title={`${it.name} x ${qtyText(it.qty * it.per * mult)}`}
                  aria-label={`${it.name} ${it.qty * mult}개`}
                  aria-pressed={shown?.key === it.key}
                  onClick={() => setPicked((prev) => ({ ...prev, [group]: prev[group] === it.key ? null : it.key }))}
                >
                  {it.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img loading="lazy" decoding="async" src={it.icon} alt="" />
                  ) : <i aria-hidden="true">?</i>}
                  <span>{qtyText(it.qty * it.per * mult)}</span>
                </button>
                {it.value > 0
                  ? <Gold value={it.value * mult} className={p.itemGold} />
                  : <span className={p.itemNone}>{it.known ? '0' : '가치 모름'}</span>}
              </div>
            ))}
            </div>
            ))}
          </div>
        ))}
        {shown && t.items.some((it) => it.key === shown.key) && inspector(shown, mult)}
      </li>
    );
  };

  const shownWeekly = values.weekly.flatMap((t) => t.items).find((it) => it.key === picked.weekly) ?? null;
  const shownTotal = values.total.flatMap((t) => t.items).find((it) => it.key === picked.total) ?? null;
  const shownLucky = lucky.items.find((it) => it.key === picked.lucky) ?? null;
  const pText = (n: number) => `${n.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}%`;

  return (
    <Container fluid style={{ maxWidth: '1100px' }}>
      <div className={vp.page}>
        <Link prefetch={false} href="/package" className={vp.back}>‹ 패키지 효율</Link>

        {/* 맨 위 — 그림 + 제목 + 계산표(받는 보상 세 줄 → 합계 → 요금) + 효율. 효율 = (보상 − 요금) ÷ 요금 */}
        <header className={`${vp.hero} ${p.top}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pcroom-avatar-box.webp" alt="" className={vp.heroArt} />
          <div className={`${vp.heroText} ${p.topText}`}>
            <h1 className={vp.heroTitle}>{PCROOM_TITLE}</h1>
            <dl className={p.calc}>
              <div className={p.calcRow}>
                <dt>주간 보상</dt>
                <dd className={p.calcHow}>{weeks}주 <i>×</i> <Gold value={weeks > 0 ? plan.weeklyGold / weeks : 0} /></dd>
                <dd className={p.calcGold}><Gold value={plan.weeklyGold} /></dd>
              </div>
              <div className={p.calcRow}>
                <dt>누적 보상</dt>
                <dd className={p.calcHow}>{fmt(plan.endTotal)}시간</dd>
                <dd className={p.calcGold}><Gold value={plan.totalGold} /></dd>
              </div>
              <div className={p.calcRow}>
                <dt>행운 상자</dt>
                <dd className={p.calcHow}>{fmt(plan.luckyBoxes)}개 <i>×</i> <Gold value={lucky.ev} /></dd>
                <dd className={p.calcGold}><Gold value={plan.luckyGold} /></dd>
              </div>
              <div className={`${p.calcRow} ${p.calcSum}`}>
                <dt>보상</dt>
                <dd className={p.calcHow} />
                <dd className={p.calcGold}><Gold value={plan.gold} className={vp.goldBig} /></dd>
              </div>
              <div className={`${p.calcRow} ${p.calcCost}`}>
                <dt>요금</dt>
                <dd className={p.calcHow}>{fmt(plan.hours)}시간 <i>×</i> {fmt(fee)}원 <i>=</i> {fmt(plan.costWon)}원</dd>
                <dd className={p.calcGold}>{goldPerWon > 0 && <Gold value={plan.costGold} />}</dd>
              </div>
            </dl>
          </div>
          <div className={vp.result}>
            <b className={`${vp.benefit} ${tone(plan.benefit)}`}>{pct(plan.benefit)}</b>
            {plan.wonPerHour != null && loaded && <span className={vp.resultRow}>1시간에 <b>{fmt(plan.wonPerHour)}원</b></span>}
            {/* 최대 효율 — 지금 고른 것이 최대가 아니면 누르는 단추(누르면 그 조합으로 바뀐다), 최대면 표시만 */}
            {best && loaded && (isBest ? (
              <span className={`${p.best} ${p.bestOn}`}>최대 효율</span>
            ) : (
              <button type="button" className={p.best} onClick={applyBest} title="이 조합으로 바꾸기">
                <span>최대 <b>{pct(best.benefit)}</b></span>
                <small>주 {best.hours}시간 · {best.days}일 · {best.weeks}주</small>
              </button>
            ))}
          </div>
        </header>

        {/* 기준 — 같은 모양의 입력 칸 넷(이름 위 · 값 아래), 그 아래 같은 판 안에 행운 상자 한 줄 */}
        <section className={`${vp.panel} ${p.setup}`}>
          <div className={p.fields}>
            <label className={p.field}>
              <span>한 주에</span>
              <span className={p.box}><input inputMode="numeric" value={hoursText} onChange={(e) => onHours(e.target.value)} aria-label="한 주에 채울 시간" /><i>시간</i></span>
            </label>
            <label className={p.field}>
              <span>시간당 요금</span>
              <span className={p.box}><input inputMode="numeric" value={feeText} onChange={(e) => setFeeText(onlyDigits(e.target.value))} aria-label="PC방 시간당 요금" /><i>원</i></span>
            </label>
            <label className={p.field}>
              <span>이미 채운 누적</span>
              <span className={p.box}><input inputMode="numeric" value={doneText} placeholder="0" onChange={(e) => setDoneText(onlyDigits(e.target.value))} aria-label="이미 채운 누적 시간" /><i>시간</i></span>
            </label>
            <label className={p.field}>
              <span>환율</span>
              <span className={`${p.box} ${p.boxRate}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" />
                <em>100</em>
                <em>:</em>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src="/royal.webp" alt="로얄 크리스탈" />
                <input type="number" value={rateText} onChange={(e) => setRateText(e.target.value)} min={1} step="any" aria-label="100골드당 원화 환율" />
              </span>
            </label>
          </div>
          {/* 행운 상자 — 그림 · 이름 · 1개 기댓값(누르면 23종 목록이 펼쳐진다) | 주 며칠(1 ~ 7) | 합계 · 개수.
              하루 1시간을 채우면 3개(하루 최대)라 가는 날 수가 개수를 정한다 */}
          <div className={p.lucky}>
            <div className={p.luckyRow}>
              <button type="button" className={p.luckyHead} onClick={() => setLuckyOpen((v) => !v)} aria-expanded={luckyOpen} aria-label={`행운 상자 목록 ${luckyOpen ? '접기' : '펼치기'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/pcroom-lucky-box.webp" alt="" className={p.luckyArt} />
                <span className={p.luckyText}>
                  <b>행운 상자<i className={`${p.luckyCaret} ${luckyOpen ? p.luckyCaretOpen : ''}`} aria-hidden="true" /></b>
                  <span className={p.luckyLine}>1개 <Gold value={lucky.ev} /></span>
                </span>
              </button>
              <div className={p.luckyDays}>
                <span>주 며칠</span>
                <div className={p.pickBtns} role="group" aria-label="한 주에 PC방에 가는 날 수">
                  {Array.from({ length: 7 }, (_, i) => i + 1).map((n) => (
                    <button key={n} type="button" className={days === n ? p.pickOn : ''} aria-pressed={days === n} aria-label={`주 ${n}일`} disabled={n > Math.floor(hours)} onClick={() => setDaysPick(n)}>{n}</button>
                  ))}
                </div>
              </div>
              <div className={p.luckyEnd}>
                <Gold value={plan.luckyGold} className={p.laneGold} />
                <span className={p.luckyCount}>{fmt(plan.luckyBoxes)}개</span>
              </div>
            </div>
            {luckyOpen && <div className={p.luckyBody}>
            <div className={p.luckyGrid}>
              {lucky.items.map((it) => (
                <div key={it.key} className={`${p.item} ${it.value > 0 ? '' : p.itemRest}`}>
                  <button
                    type="button"
                    className={`${p.icon} ${shownLucky?.key === it.key ? p.iconPicked : ''} ${it.known ? '' : p.iconUnknown}`}
                    title={`${it.name} x ${qtyText(it.qty * it.per)} · ${pText(it.p)}`}
                    aria-label={`${it.name} ${it.qty}개, 확률 ${pText(it.p)}`}
                    aria-pressed={shownLucky?.key === it.key}
                    onClick={() => setPicked((prev) => ({ ...prev, lucky: prev.lucky === it.key ? null : it.key }))}
                  >
                    {it.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img loading="lazy" decoding="async" src={it.icon} alt="" />
                    ) : <i aria-hidden="true">?</i>}
                    <span>{qtyText(it.qty * it.per)}</span>
                  </button>
                  <span className={p.luckyP}>{pText(it.p)}</span>
                  {it.value > 0
                    ? <Gold value={it.value} className={p.itemGold} />
                    : <span className={p.itemNone}>{it.known ? '0' : '가치 모름'}</span>}
                </div>
              ))}
            </div>
            {shownLucky && inspector(shownLucky, 1)}
            </div>}
          </div>
        </section>

        {/* 주간 — 막대를 끌어 주당 시간을 고른다. 닿은 눈금의 보상이 켜진다 */}
        <section className={`${vp.panel} ${p.lane}`}>
          <div className={p.laneHead}>
            <h2>주간</h2>
            <span className={p.laneNote}>× {weeks}주</span>
            <Gold value={plan.weeklyGold} className={p.laneGold} />
          </div>
          {/* 주차 줄 — 1 ~ 10주차. 누르면 그 주를 켜고 끈다(켠 주 = 채운 색, 끈 주 = 옅은 색). 이번 주차는 아래에 점 하나 */}
          <div className={p.weeks}>
            <div className={p.weekChips} role="group" aria-label="PC방에 가는 주차">
              {weekOn.map((on, i) => {
                const n = i + 1;
                return (
                  <button
                    key={n}
                    type="button"
                    className={`${on ? p.weekOn : ''} ${n === curWeek ? p.weekNow : ''}`}
                    aria-pressed={on}
                    aria-label={`${n}주차${n === curWeek ? ' (이번 주)' : n < curWeek ? ' (지남)' : ''}`}
                    title={`${n}주차${n === curWeek ? ' · 이번 주' : n < curWeek ? ' · 지남' : ''}`}
                    onClick={() => setWeekOn((prev) => prev.map((v, k) => (k === i ? !v : v)))}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
          <ul className={p.stops}>
            {values.weekly.map((t) => cluster('weekly', t, hours >= t.hours, shownWeekly, {
              fill: (hours - (t.hours - 2)) / 2,
              mult: weeks,
              note: <em className={tone(byHours[t.hours])}>{pct(byHours[t.hours])}</em>,
              onPick: () => setHoursText(String(t.hours)),
            }))}
          </ul>
        </section>

        {/* 누적 — 이미 채운 시간(진한 색) + 앞으로 채울 시간(옅은 색) */}
        <section className={`${vp.panel} ${p.lane}`}>
          <div className={p.laneHead}>
            <h2>누적</h2>
            <span className={p.laneBig}>{fmt(plan.endTotal)}<small> / {PCROOM_TOTAL_HOURS}시간</small></span>
            <Gold value={plan.totalGold} className={p.laneGold} />
          </div>
          {/* 누적은 두 칸씩 — 20 · 40 / 60 · 80 / 100(한 줄 전부) */}
          <ul className={`${p.stops} ${p.stopsTotal}`}>
            {values.total.map((t) => {
              const got = done >= t.hours;
              return cluster('total', t, !got && plan.endTotal >= t.hours, shownTotal, {
                fill: (done - (t.hours - 20)) / 20,
                soft: (plan.endTotal - (t.hours - 20)) / 20,
                note: got ? <em>받음</em> : null,
                wide: t.hours === PCROOM_TOTAL_HOURS,
              });
            })}
          </ul>
        </section>

        {/* 가로로 긴 광고 — 맨 아래. 넓은 화면 728×90, 모바일 320×100 (2026-12-29) */}
        <div style={{ marginTop: '0.85rem' }}>
          <DesktopBannerAd wide />
          <div className="d-block d-lg-none"><AdBanner index={0} /></div>
        </div>
      </div>
    </Container>
  );
}
