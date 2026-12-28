'use client';

// 아제나 · 아르케의 축복 [28일] — 2부(2026-12-23) 구성 기준 가치 페이지 (/package/azena-blessing).
// 일반 패키지 글과 달리 꾸준히 사는 기간제라, 내 전투력(보상 단계)을 넣어 보는 한 장짜리 계산 페이지다.
// 계산은 lib/blessing-value.ts — DB 를 쓰지 않고 시세만 받아 그린다. 설명 글은 줄이고 그림 + 숫자로 보여 준다.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Container } from 'react-bootstrap';
import { fetchLatestPrices } from '@/lib/price-history-client';
import { getGoldValueAt } from '@/lib/gold-value';
import { rewardGradeOf } from '@/lib/weekly-rewards';
import { TICKET_GRADE } from '@/lib/hell-reward-calc';
import {
  BLESSING_GRADES, AZENA_BLESSING_PRICE_WON, ARKE_BLESSING_PRICE_WON, ARKE_DEFAULT_CHARS, ARKE_MAX_CHARS,
  AZENA_EXCLUDED, ARKE_EXCLUDED,
  BLESSING_DAYS, BLESSING_WEEKS, FRAGMENT_RATE, AZENA_BOX_PER_WEEK,
  AZENA_REVIEW_TEXT, ARKE_PENDING_TEXT,
  QUEST_DEFAULT_OFF, getQuestRewardValues, questExpectedValue, calcAzenaBlessing, calcArkeBlessing, getFragmentOutcomes, getAzenaBoxOutcomes, getAzenaDailyOptions,
  type FragmentOutcome,
} from '@/lib/blessing-value';
import SharePie from '@/components/package/SharePie';
import { ICON_TINTS } from '@/lib/package-icon-tints';
import pkg from '@/app/package/package.module.css';
import s from './AzenaBlessingValue.module.css';

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
const todayKst = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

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
  const [powerText, setPowerText] = useState('');
  const [chars, setChars] = useState(ARKE_DEFAULT_CHARS);
  const [rateText, setRateText] = useState(() => String(getGoldValueAt(todayKst())));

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
  const arke = useMemo(() => calcArkeBlessing(questEV, chars, prices, goldPerWon, grade), [questEV, chars, prices, goldPerWon, grade]);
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

  // 전투력을 넣으면 그 구간의 보상 단계로 맞춘다
  const onPower = (text: string) => {
    const clean = text.replace(/[^0-9]/g, '');
    setPowerText(clean);
    if (clean !== '') setGrade(rewardGradeOf(Number(clean)) ?? 1);
  };
  const pct = (b: number | null) => (b == null || !loaded ? '' : `${b >= 0 ? '+' : ''}${b.toFixed(0)}%`);

  // 비중 원 — 값이 있는 구성만, 큰 순
  const shareRows = result.total > 0
    ? rows.filter((r) => r.gold > 0).map((r) => ({ key: r.key, name: r.name, icon: r.icon, sub: r.gold, pct: (r.gold / result.total) * 100, peon: false, tint: SHARE_TINTS[r.key] ?? ICON_TINTS[r.icon] ?? '#64748b' }))
    : [];

  // 구성 줄을 눌렀을 때 그 아래로 펼쳐지는 내용 — 선택 상자(고르기) · 편린 · 클리어 상자(확률 표)
  const [openRows, setOpenRows] = useState<Record<string, boolean>>({});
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
    return null;
  };

  return (
    <Container fluid style={{ maxWidth: '1100px' }}>
      <div className={s.page}>
        <Link href="/package" className={s.back}>‹ 패키지 효율</Link>

        {/* 헤더 — 축복 그림 + 제목 + 가격 (제목 · 메타 줄은 일반 패키지 상세와 같은 스타일) */}
        <header className={s.header}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cur.image} alt="" className={s.headerImg} />
          <div className={s.headerText}>
            <h1 className={pkg.detailTitle}>
              {cur.name} [28일]
              <span className={s.pendingChip}>{tab === 'arke' ? ARKE_PENDING_TEXT : AZENA_REVIEW_TEXT}</span>
            </h1>
            <div className={pkg.detailMetaRow}>
              <span>{cur.price.toLocaleString('ko-KR')}원</span>
              <span>{cur.unit}당 적용</span>
            </div>
          </div>
        </header>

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

        {/* 기준 — 전투력 · 보상 단계 · (아르케) 캐릭터 수. 환율은 계산 결과 칸 안(다른 패키지 상세와 같은 자리 · 같은 디자인) */}
        <section className={s.bar}>
          <div className={s.barRow}>
            <label className={s.power}>
              <span>전투력</span>
              <input inputMode="numeric" value={powerText} onChange={(e) => onPower(e.target.value)} placeholder="내 전투력" />
            </label>
            <div className={s.grades} role="group" aria-label="보상 단계">
              {BLESSING_GRADES.map((g) => (
                <button
                  key={g.grade}
                  type="button"
                  className={`${s.gradeBtn} ${grade === g.grade ? s.gradeOn : ''}`}
                  onClick={() => { setGrade(g.grade); setPowerText(''); }}
                  title={`전투력 ${g.powerMin.toLocaleString('ko-KR')} 이상`}
                >
                  <b>{g.grade}</b>
                  <span>{g.powerMin >= 1000 ? `${(g.powerMin / 1000).toFixed(1).replace(/\.0$/, '')}천` : g.powerMin}</span>
                </button>
              ))}
            </div>
          </div>
          {tab === 'arke' && (
          <div className={s.barRow}>
            {(
              <div className={s.stepper}>
                <span>캐릭터</span>
                <button type="button" onClick={() => setChars((c) => Math.max(1, c - 1))} aria-label="캐릭터 수 줄이기">−</button>
                <b>{chars}</b>
                <button type="button" onClick={() => setChars((c) => Math.min(ARKE_MAX_CHARS, c + 1))} aria-label="캐릭터 수 늘리기">+</button>
              </div>
            )}
          </div>
          )}
        </section>

        <div className={s.split}>
          {/* 계산 결과 — 큰 숫자 + 구성별 그림 줄 */}
          <section className={s.card}>
            <div className={s.hero}>
              <div className={s.heroMain}>
                <Gold v={result.total} big />
                {goldPerWon > 0 && (
                  <span className={s.heroSub}>
                    {cur.price.toLocaleString('ko-KR')}원 = <Gold v={result.priceGold} />
                  </span>
                )}
              </div>
              {/* 아르케는 효율을 내지 않고 '가치 산정 중' 만. 아제나는 효율 + 아래에 '검토 중' */}
              {tab === 'arke' ? (
                <b className={s.benefitPending}>{ARKE_PENDING_TEXT}</b>
              ) : result.benefit != null && loaded && (
                <span className={s.benefitBox}>
                  <b className={`${s.benefit} ${result.benefit >= 0 ? s.up : s.down}`}>{pct(result.benefit)}</b>
                  <small>{AZENA_REVIEW_TEXT}</small>
                </span>
              )}
            </div>
            {/* 환율 — 일반 패키지 상세의 환율 상자 그대로 */}
            <div className={`${pkg.resultRateBox} ${s.rateBox}`}>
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
            <ul className={s.rows}>
              {rows.map((r) => {
                const detail = tab === 'azena' ? rowDetail(r.key) : null;
                const open = detail != null && !!openRows[r.key];
                const inner = (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.icon} alt="" className={s.rowIcon} />
                    <div className={s.rowBody}>
                      <div className={s.rowTop}>
                        <span className={s.rowName}>
                          {r.name}
                          {detail != null && <i className={`${s.caret} ${open ? s.caretOpen : ''}`} aria-hidden="true" />}
                        </span>
                        <Gold v={r.gold} />
                      </div>
                      <div className={s.rowSub}>
                        <span>{r.count} × {fmt(r.unit)}</span>
                      </div>
                    </div>
                  </>
                );
                return (
                  <li key={r.key} className={s.row}>
                    {detail != null ? (
                      <button type="button" className={`${s.rowMain} ${s.rowMainBtn}`} aria-expanded={open} onClick={() => setOpenRows((prev) => ({ ...prev, [r.key]: !prev[r.key] }))}>
                        {inner}
                      </button>
                    ) : (
                      <div className={s.rowMain}>{inner}</div>
                    )}
                    {open && <div className={s.rowDetail}>{detail}</div>}
                  </li>
                );
              })}
              {/* 값을 매기지 못한 혜택 — 0골드가 아니라 '가치 모름' */}
              {cur.excluded.map((name) => (
                <li key={name} className={`${s.row} ${s.rowUnknown}`}>
                  <span className={s.rowIcon} aria-hidden="true">?</span>
                  <div className={s.rowTop}>
                    <span className={s.rowName}>{name}</span>
                    <span className={s.unknown}>가치 모름</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <div className={s.stack}>
          {/* 모험가 의뢰 1회 보상 — 그림 칸. 값을 모르는 보상은 흐리게 + '가치 모름' */}
          <section className={s.card}>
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
            <div className={s.tiles}>
              {questRows.map((r) => (
                <div key={r.key} className={`${s.tile} ${r.known && !r.off ? '' : s.tileDim}`} title={`${r.label} · ${r.amountText} · 등장 ${r.rate}%`}>
                  <span className={s.tileRate}>{r.rate}%</span>
                  {/* 체크 — 끄면 이 보상을 0골드로 친다 */}
                  <input
                    type="checkbox"
                    className={s.tileCheck}
                    checked={!r.off}
                    aria-label={`${r.label} 가치 계산에 넣기`}
                    onChange={() => setOffKeys((prev) => ({ ...prev, [r.key]: !prev[r.key] }))}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.image} alt={r.label} className={r.gold ? s.boundCoin : ''} />
                  <span className={s.tileAmount}>{r.amountText === '-' ? r.label : r.amountText}</span>
                  {/* 1회 가치 — 직접 고칠 수 있다. 비우면 시세 값으로 돌아간다 */}
                  <input
                    className={`${s.tileInput} ${r.edited ? s.tileInputEdited : ''}`}
                    inputMode="numeric"
                    aria-label={`${r.label} 1회 가치`}
                    value={r.edited ? valueEdits[editKey(r.key)] : (r.known ? String(Math.round(r.value)) : '')}
                    disabled={r.off}
                    placeholder="가치 모름"
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^0-9]/g, '');
                      setValueEdits((prev) => ({ ...prev, [editKey(r.key)]: clean }));
                    }}
                  />
                </div>
              ))}
            </div>
          </section>
          </div>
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
