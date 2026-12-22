'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Container, Row, Col, Card } from 'react-bootstrap';
import styles from '../cathedral/cathedral.module.css';
import g from '@/components/content-guide/ContentGuide.module.css';

// ─────────────────────────────────────────────────────────────────────────
// 샤르니에(그림자 레이드 3) — 세르카·벨가르딘과 같은 구성의 틀을 1/20 출시 전에 미리 깔아 둔다.
// 보상 수치가 공개되면 STAGES 의 gold·moreGold·clear·more 와 SHOP_ITEMS 를 채운다.
// 수치가 정해지면 data/rewardTable.ts(RAID_TABLE)로 옮겨 레이드 클골·숙제 체크와 같은 원본을 쓰게 할 것.
// 그때 광고(AdBanner·DesktopBannerAd)와 AdLayout RAIL_PAGES 도 같이 붙인다 — 수치가 비어 있는 동안은
// "제작 중 화면 광고 금지" 정책으로 넣지 않는다.
// 근거: docs/winter-showcase-2026-12-19 (입장 레벨, 1·2관문 소개, 축성, 정복전)
// ─────────────────────────────────────────────────────────────────────────

type Material = { name: string; itemId: string; amount: number; icon?: string };

type Gate = {
  gate: number;
  gold: number | null; // null = 미공개
  moreGold: number | null;
  clear: Material[];
  more: Material[];
};

type Stage = { name: string; level: number; gates: Gate[] };

const IMAGE = '/content/sharnier.webp';

const emptyGates = (): Gate[] => [
  { gate: 1, gold: null, moreGold: null, clear: [], more: [] },
  { gate: 2, gold: null, moreGold: null, clear: [], more: [] },
];

// 입장 레벨은 쇼케이스 발표 기준 — 2부부터 전투력 기준으로 바뀌어 리샤의 편지로 다시 안내된다.
const STAGES: Stage[] = [
  { name: '샤르니에 나이트메어', level: 1815, gates: emptyGates() },
  { name: '샤르니에 마스터', level: 1790, gates: emptyGates() },
  { name: '샤르니에 하드', level: 1765, gates: emptyGates() },
  { name: '샤르니에 노말', level: 1740, gates: emptyGates() },
];

// 관문 소개 — 쇼케이스 화면 문구 그대로
const GATE_INFO = [
  {
    gate: 1,
    lines: ['아름다운 선율 속 잔혹한 인형극', '손끝에서 엮어내는 죽음의 안무', '신규 기믹 : 실 끊기'],
  },
  {
    gate: 2,
    lines: ['인형극 너머 드러나는 실체', '전장을 넘나드는 긴박한 추격전', '신규 시스템 : 와이어 저지'],
  },
];

// 샤르니에 상점 교환 목록 — 공개 후 채운다 (형식은 세르카 SHOP_ITEMS 와 같게)
type ShopItem = { id: number; name: string; image: string; costs: { name: string; amount: number }[] };
const SHOP_ITEMS: ShopItem[] = [];

const PENDING = '미정';

export default function SharnierPage() {
  const [selectedStage, setSelectedStage] = useState<string | null>(STAGES[0].name);
  const [latestPrices, setLatestPrices] = useState<Record<string, number>>({});
  const [priceLoading, setPriceLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { fetchLatestPrices } = await import('@/lib/price-history-client');
        setLatestPrices(await fetchLatestPrices());
      } catch (e) {
        console.error('Failed to fetch prices:', e);
      } finally {
        setPriceLoading(false);
      }
    })();
  }, []);

  const matValue = (m: Material) => Math.round((latestPrices[m.itemId] || 0) * m.amount);
  const sumMats = (mats: Material[]) => mats.reduce((s, m) => s + matValue(m), 0);
  const fmt = (n: number | null) => (n == null ? PENDING : n.toLocaleString());

  const stage = STAGES.find((s) => s.name === selectedStage);

  const renderMaterials = (mats: Material[]) => (
    <table className={styles.materialTable}>
      <thead>
        <tr>
          <th>재료</th>
          <th>수량</th>
          <th>총가치</th>
        </tr>
      </thead>
      <tbody>
        {mats.length === 0 ? (
          <tr>
            <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '0.9rem 0' }}>
              재료 보상 공개 후 정리
            </td>
          </tr>
        ) : (
          mats.map((m) => (
            <tr key={m.itemId + m.name}>
              <td>
                <div className={styles.materialCell}>
                  {m.icon && <Image src={m.icon} alt={m.name} width={22} height={22} />}
                  <span>{m.name}</span>
                </div>
              </td>
              <td>{m.amount.toLocaleString()}</td>
              <td>{priceLoading ? '—' : matValue(m).toLocaleString()}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );

  return (
    <div className={styles.pageThemeSharnier} style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      <Container fluid className="mt-3 mt-md-4" style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 1rem' }}>
        <Row className="justify-content-center">
          <Col xl={12} lg={12} md={12}>
            {/* 타이틀 */}
            <div className="text-center mb-2">
              <h1
                style={{
                  fontSize: 'clamp(1.3rem, 3vw, 1.6rem)',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  marginTop: 0,
                  marginBottom: '0.5rem',
                }}
              >
                로아 샤르니에 보상 정리
              </h1>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                그림자 레이드 접목의 인형사, 샤르니에 · 2027.01.20 출시 · 클리어 보상과 상점 교환 효율
              </p>
            </div>

            {/* 난이도 카드 4장 */}
            <div className={styles.raidCardsGrid}>
              {STAGES.map((s, i) => {
                const isSelected = selectedStage === s.name;
                const known = s.gates.every((gt) => gt.gold != null);
                const total = known ? s.gates.reduce((sum, gt) => sum + (gt.gold ?? 0), 0) : null;
                return (
                  <div
                    key={s.name}
                    className={`${styles.raidCard} ${isSelected ? styles.selected : ''}`}
                    onClick={() => setSelectedStage(isSelected ? null : s.name)}
                  >
                    <div className={styles.imageWrapper}>
                      <Image
                        src={IMAGE}
                        alt={`로아 ${s.name} 보상`}
                        fill
                        className={styles.raidImage}
                        sizes="(max-width: 768px) 170px, 200px"
                        priority={i < 4}
                      />
                      <div className={styles.overlay} />
                    </div>
                    <div className={styles.cardContent}>
                      <h3 className={styles.raidName}>{s.name}</h3>
                      <p className={styles.raidLevel}>Lv. {s.level}</p>
                      <div className={styles.goldBadge}>{total == null ? '보상 1/20 공개' : `${total.toLocaleString()}G`}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 선택한 난이도 상세 */}
            {stage && (
              <div className={styles.rewardWide}>
                <Card className={styles.detailCard}>
                  <Card.Header className={styles.detailHeader}>{stage.name} 클리어 보상</Card.Header>
                  <Card.Body className={styles.detailBody}>
                    <div className={styles.sectionTitle}>기본 클리어 보상</div>
                    <div className={styles.gatesGrid}>
                      {stage.gates.map((gt) => (
                        <div key={`basic-${gt.gate}`} className={styles.gateSection}>
                          <div className={styles.gateHeader}>
                            <span className={styles.gateName}>{gt.gate}관문</span>
                          </div>
                          <div className={`${styles.infoRow} ${styles.goldRow}`}>
                            <div className={styles.infoLabel}>
                              <Image src="/gold.webp" alt="골드" width={18} height={18} />
                              <span>클리어 골드</span>
                            </div>
                            <div className={styles.goldValue}>{fmt(gt.gold)}</div>
                          </div>
                          {renderMaterials(gt.clear)}
                          <div
                            className={styles.gateTotalRow}
                            style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.5rem 0', fontWeight: 700 }}
                          >
                            <span>{gt.gate}관문 합계</span>
                            <span>{gt.gold == null ? PENDING : (gt.gold + sumMats(gt.clear)).toLocaleString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className={styles.sectionTitle} style={{ marginTop: '1.5rem' }}>
                      더보기 보상
                    </div>
                    <div className={styles.gatesGrid}>
                      {stage.gates.map((gt) => {
                        const profit = gt.moreGold == null ? null : sumMats(gt.more) - gt.moreGold;
                        return (
                          <div key={`more-${gt.gate}`} className={styles.gateSection}>
                            <div className={styles.gateHeader}>
                              <span className={styles.gateName}>{gt.gate}관문 더보기</span>
                            </div>
                            <div className={`${styles.infoRow} ${styles.costRow}`}>
                              <div className={styles.infoLabel}>
                                <Image src="/gold.webp" alt="골드" width={18} height={18} />
                                <span>더보기 비용</span>
                              </div>
                              <div className={styles.costValue}>{gt.moreGold == null ? PENDING : `-${gt.moreGold.toLocaleString()}`}</div>
                            </div>
                            {renderMaterials(gt.more)}
                            <div
                              className={styles.gateTotalRow}
                              style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.5rem 0', fontWeight: 700 }}
                            >
                              <span>더보기 손익</span>
                              <span style={profit == null ? undefined : { color: profit >= 0 ? '#27ae60' : '#c0392b' }}>
                                {profit == null ? PENDING : `${profit >= 0 ? '+' : ''}${profit.toLocaleString()}`}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className={styles.finalSection}>
                      <div className={styles.finalTitle}>더보기 포함 총 가치</div>
                      <div className={styles.finalGrid}>
                        {['클리어 골드', '기본 재료 가치', '더보기 재료 가치', '더보기 비용'].map((label) => (
                          <div key={label} className={styles.finalGridItem}>
                            <div className={styles.finalLabel}>{label}</div>
                            <div className={styles.finalItemValue}>{PENDING}</div>
                          </div>
                        ))}
                        <div
                          className={styles.finalGridItem}
                          style={{ gridColumn: '1 / -1', borderTop: '2px solid rgba(201, 168, 76, 0.3)', paddingTop: '0.75rem', marginTop: '0.25rem' }}
                        >
                          <div className={styles.finalLabel}>총 가치</div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                            <Image src="/gold.webp" alt="골드" width={24} height={24} />
                            <span className={styles.finalItemValue} style={{ color: '#c9a84c', fontSize: '1.15rem' }}>
                              {PENDING}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card.Body>
                </Card>
              </div>
            )}

            {/* 샤르니에 상점 */}
            <div style={{ marginTop: 'clamp(2rem, 4vw, 2.5rem)' }}>
              <Card className={styles.shopCard}>
                <Card.Header className={styles.shopCardHeader}>
                  <h3 className={styles.shopCardTitle}>샤르니에 상점</h3>
                </Card.Header>
                <Card.Body className="p-0">
                  <div className={styles.shopContainer}>
                    <div className={styles.shopList}>
                      <div className={styles.shopListHeader}>샤르니에 교환 목록</div>
                      {SHOP_ITEMS.length === 0 && (
                        <div style={{ padding: '1.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                          교환 목록 1/20 공개
                        </div>
                      )}
                    </div>
                    <div className={styles.shopDetail}>
                      <div className={styles.shopDetailEmpty}>아이템을 선택하면 교환 비용과 효율을 확인할 수 있습니다</div>
                    </div>
                  </div>
                </Card.Body>
              </Card>
            </div>

            {/* 관문 소개 · 파밍 · 정복전 — 검색 본문 */}
            <div style={{ marginTop: 'clamp(2rem, 4vw, 2.5rem)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <section className={g.card}>
                <h2 className={g.h2}>샤르니에 관문 정보</h2>
                <dl className={g.facts}>
                  {GATE_INFO.map((gi) => (
                    <div key={gi.gate} className={g.fact}>
                      <dt>{gi.gate}관문</dt>
                      {gi.lines.map((l) => (
                        <dd key={l} style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                          {l}
                        </dd>
                      ))}
                    </div>
                  ))}
                </dl>
              </section>

              <section className={g.card}>
                <h2 className={g.h2}>샤르니에 입장 레벨</h2>
                <ul className={g.list}>
                  <li>노말 1740 · 하드 1765 · 마스터 1790 · 나이트메어 1815 (발표 기준).</li>
                  <li>2부부터 보상 단계가 전투력 기준으로 바뀌어, 정확한 입장 기준은 리샤의 편지로 다시 안내됩니다.</li>
                  <li>4인 그림자 레이드입니다.</li>
                </ul>
              </section>

              <section className={g.card}>
                <h2 className={g.h2}>샤르니에 파밍과 축성</h2>
                <ul className={g.list}>
                  <li>샤르니에에서 5티어 장신구와 성서를 파밍합니다.</li>
                  <li>성서에는 신규 성장 축성을 시도합니다. 창 7개 중 4개가 먼저 켜지면 성공, 4개가 먼저 꺼지면 실패입니다.</li>
                  <li>상위 단계에서 한 번도 못 켜고 4회 연속 실패하면 성서가 파괴되고, 이 단계의 성서는 거래할 수 있습니다.</li>
                  <li>축성은 골드 소모처로 설계되어 골드가 많이 들어갈 예정입니다.</li>
                </ul>
              </section>

              <section className={g.card}>
                <h2 className={g.h2}>샤르니에 정복전</h2>
                <ul className={g.list}>
                  <li>1월 20일 샤르니에 출시와 함께 정복전이 진행됩니다.</li>
                  <li>정복전 일정 · 조건 · 보상은 공지가 나오면 이 페이지에 정리합니다.</li>
                </ul>
              </section>

              <p className={g.source}>2026.12.19 윈터 쇼케이스 발표 기준 · 보상 수치는 1/20 업데이트 후 정리합니다</p>
            </div>
          </Col>
        </Row>
      </Container>
    </div>
  );
}
