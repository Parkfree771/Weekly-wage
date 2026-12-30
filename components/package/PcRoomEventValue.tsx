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
  PCROOM_LUCKY_PER_DAY, PCROOM_DEFAULT_SESSION_HOURS, PCROOM_DAILY_MAX_HOURS, pcroomDaysPerWeek, pcroomWeeksLeft, getPcroomValues, getPcroomLucky, simulatePcroom,
  type PcroomTierValue, type PcroomItemValue,
} from '@/lib/pcroom-event';
import pkg from '@/app/package/package.module.css';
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
  const [weeks, setWeeks] = useState(PCROOM_WEEKS);
  const [doneText, setDoneText] = useState('');
  // 한 번 갈 때 있는 시간 — 행운 상자는 간 날마다 3개(하루 상한)라, 가는 날 수 = 주당 시간 ÷ 이 값(올림)
  const [session, setSession] = useState(PCROOM_DEFAULT_SESSION_HOURS);
  // 보상 가치 직접 입력 — 줄 key → 그 줄 전체 가치(골드). 비우면 시세 값으로 돌아간다
  const [edits, setEdits] = useState<Record<string, string>>({});
  // 눌러서 보고 있는 아이콘 (주간 · 누적 따로)
  const [picked, setPicked] = useState<{ weekly: string | null; total: string | null; lucky: string | null }>({ weekly: null, total: null, lucky: null });

  useEffect(() => {
    let alive = true;
    fetchLatestPrices()
      .then((res) => { if (alive) setPrices(res as Record<string, number>); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    // 남은 주 수는 오늘 날짜로 맞춘다 (서버 렌더와 어긋나지 않게 마운트 뒤에)
    setWeeks(pcroomWeeksLeft());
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
  const days = pcroomDaysPerWeek(hours, session);

  const values = useMemo(() => getPcroomValues(prices, goldPerWon, edits), [prices, goldPerWon, edits]);
  // 행운 상자 — 1개 기댓값. 가는 날마다 3개씩 받는다
  const lucky = useMemo(() => getPcroomLucky(prices, goldPerWon, edits), [prices, goldPerWon, edits]);
  const plan = useMemo(() => simulatePcroom(values, hours, weeks, done, fee, goldPerWon, { ev: lucky.ev, days }), [values, hours, weeks, done, fee, goldPerWon, lucky.ev, days]);
  // 주당 시간별 효율 — 막대 눈금 위에 작게 적는다
  const byHours = useMemo(
    () => Object.fromEntries([2, 4, 6, 8, 10].map((h) => [h, simulatePcroom(values, h, weeks, done, fee, goldPerWon, { ev: lucky.ev, days: pcroomDaysPerWeek(h, session) }).benefit])) as Record<number, number | null>,
    [values, weeks, done, fee, goldPerWon, lucky.ev, session],
  );

  const pct = (b: number | null) => (b == null || !loaded ? '-' : `${b >= 0 ? '+' : ''}${b.toFixed(0)}%`);
  const tone = (b: number | null) => (b == null || !loaded ? '' : b >= 0 ? vp.up : vp.down);

  // 고른 아이콘 — 그 칸 바로 아래에 펼친다: 큰 그림 + 이름 + 계산식(수량 × 단가 = 가치) + 값의 근거 + 직접 입력
  const unitText = (n: number) => (n > 0 && n < 100 ? n.toLocaleString('ko-KR', { maximumFractionDigits: 1 }) : fmt(n));
  const inspector = (it: PcroomItemValue, mult: number) => (
    <div className={p.inspect}>
      <span className={`${p.inspectArt} ${it.key === 't100-avatar' ? p.inspectArtBig : ''}`}>
        {it.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={it.icon} alt="" />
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
                    <img src={it.icon} alt="" />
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
        <Link href="/package" className={vp.back}>‹ 패키지 효율</Link>

        {/* 맨 위 — 아바타 상자 그림 + 제목 + 결과(주간 보상 전부 + 누적 보상 전부를 합쳐 낸 요금과 견준다) */}
        <header className={vp.hero}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pcroom-avatar-box.png?v=2" alt="" className={vp.heroArt} />
          <div className={vp.heroText}>
            <h1 className={vp.heroTitle}>{PCROOM_TITLE}</h1>
            <div className={p.sum}>
              <span>주간 {weeks}주 <Gold value={plan.weeklyGold} /></span>
              <i>+</i>
              <span>누적 {fmt(plan.endTotal)}시간 <Gold value={plan.totalGold} /></span>
              <i>+</i>
              <span>행운 상자 {fmt(plan.luckyBoxes)}개 <Gold value={plan.luckyGold} /></span>
              <i>=</i>
              <Gold value={plan.gold} className={vp.goldBig} />
            </div>
            <div className={p.sum}>
              <span>{fmt(plan.hours)}시간 × {fmt(fee)}원 = <b>{fmt(plan.costWon)}원</b></span>
              {goldPerWon > 0 && <Gold value={plan.costGold} />}
            </div>
          </div>
          <div className={vp.result}>
            <b className={`${vp.benefit} ${tone(plan.benefit)}`}>{pct(plan.benefit)}</b>
            {plan.wonPerHour != null && loaded && <span className={vp.resultRow}>1시간에 <b>{fmt(plan.wonPerHour)}원</b></span>}
          </div>
        </header>

        {/* 기준 — 한 줄 */}
        <section className={`${vp.panel} ${p.setup}`}>
          <label className={`${p.set} ${p.setMain}`}>
            <span>한 주에</span>
            <input inputMode="numeric" value={hoursText} onChange={(e) => onHours(e.target.value)} aria-label="한 주에 채울 시간" /><i>시간</i>
          </label>
          <div className={p.set} title="행운 상자는 하루 3개가 상한이라, 한 번에 오래 있을수록 가는 날이 줄어 상자도 줄어든다">
            <span>한 번에</span>
            <button type="button" onClick={() => setSession((n) => Math.max(1, n - 1))} aria-label="한 번에 있는 시간 줄이기">−</button>
            <b>{session}</b>
            <button type="button" onClick={() => setSession((n) => Math.min(PCROOM_DAILY_MAX_HOURS, n + 1))} aria-label="한 번에 있는 시간 늘리기">+</button>
            <i>시간 · 주 {days}일</i>
          </div>
          <label className={p.set}>
            <span>시간당 요금</span>
            <input inputMode="numeric" value={feeText} onChange={(e) => setFeeText(onlyDigits(e.target.value))} aria-label="PC방 시간당 요금" /><i>원</i>
          </label>
          <div className={p.set}>
            <span>남은 주</span>
            <button type="button" onClick={() => setWeeks((w) => Math.max(1, w - 1))} aria-label="남은 주 줄이기">−</button>
            <b>{weeks}</b>
            <button type="button" onClick={() => setWeeks((w) => Math.min(PCROOM_WEEKS, w + 1))} aria-label="남은 주 늘리기">+</button>
          </div>
          <label className={p.set}>
            <span>이미 채운 누적</span>
            <input inputMode="numeric" value={doneText} placeholder="0" onChange={(e) => setDoneText(onlyDigits(e.target.value))} aria-label="이미 채운 누적 시간" /><i>시간</i>
          </label>
          <div className={`${pkg.resultRateInput} ${p.setRate}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src="/gold.webp" alt="골드" className={pkg.resultRateIcon} />
            <span className={pkg.resultRateFixed}>100</span>
            <span className={pkg.resultRateSep}>:</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img loading="lazy" decoding="async" src="/royal.webp" alt="로얄 크리스탈" className={pkg.resultRateIcon} />
            <input type="number" className={pkg.resultRateNumber} value={rateText} onChange={(e) => setRateText(e.target.value)} min={1} step="any" aria-label="100골드당 원화 환율" />
          </div>
        </section>

        {/* 주간 — 막대를 끌어 주당 시간을 고른다. 닿은 눈금의 보상이 켜진다 */}
        <section className={`${vp.panel} ${p.lane}`}>
          <div className={p.laneHead}>
            <h2>주간</h2>
            <span className={p.laneNote}>× {weeks}주</span>
            <Gold value={plan.weeklyGold} className={p.laneGold} />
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

        {/* 행운 상자 — 간 날마다 3개. 23종 중 하나가 확률대로 나온다: 그림 아래에 확률 · 그 줄의 가치. 누르면 값의 근거와 직접 입력 */}
        <section className={`${vp.panel} ${p.lane}`}>
          <div className={p.laneHead}>
            <h2>행운 상자</h2>
            <span className={p.laneNote}>하루 {PCROOM_LUCKY_PER_DAY}개 × 주 {days}일 × {weeks}주 = {fmt(plan.luckyBoxes)}개</span>
            <Gold value={plan.luckyGold} className={p.laneGold} />
          </div>
          <div className={p.luckyEv}>
            <span>1개 기댓값</span>
            <Gold value={lucky.ev} />
            <small>하루 {PCROOM_LUCKY_PER_DAY}개가 상한 · 주 {fmt(hours)}시간을 한 번에 {session}시간씩 = 주 {days}일</small>
          </div>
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
                    <img src={it.icon} alt="" />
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
