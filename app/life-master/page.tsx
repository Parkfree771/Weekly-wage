'use client';

import { Container, Row, Col } from 'react-bootstrap';
import LifeCraftCalculator from '@/components/life-master/LifeCraftCalculator';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';

// 2부 생활 변경 — 11/25 공식 공지 9장 + 11/20 방송(100레벨 · 포인트 두 종류). 2부 수치가 나오면 계산기를 생명의 결정 기준으로 바꾼다.
const PART2_LIFE: string[] = [
  '6종 생활 레벨이 하나로 통합 (경험치 합산, 100레벨까지)',
  "모든 생활 재료가 '생명의 결정'으로 통합 (거래소 환산 기준, 원정대 귀속 · 거래 가능 두 종류)",
  '생활 티어 제거 — 일반 지역 채집물은 생명의 결정, 영지 농장은 생명의 결정(귀속)',
  '생활 도구 제거 — 전설 · 유물 도구는 대상별 1개만 골드로 교체',
  '생활 스킬 간소화, 일부 미니게임 · 생활 재료 제작 레시피 제거',
  '생활 부적 · 부적 상자는 같은 등급 신규 카드로',
];

export default function LifeMasterPage() {
  return (
    <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      <Container fluid className="mt-3 mt-md-4" style={{ maxWidth: '2100px', margin: '0 auto', padding: '0 1rem' }}>
        <Row className="justify-content-center">
          <Col xl={12} lg={12} md={12}>
            {/* 헤더 - 재련 페이지와 동일한 구조 */}
            <div className="text-center mb-3" style={{ marginTop: 0 }}>
              <h1
                style={{
                  fontSize: 'clamp(1.3rem, 3vw, 1.6rem)',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  marginTop: 0,
                  marginBottom: '0.5rem'
                }}
              >
                생활 제작
              </h1>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                아비도스 융화재료 제작 손익 계산
              </p>

            </div>


            {/* 컨텐츠 */}
            <LifeCraftCalculator />

            <section
              style={{
                maxWidth: 900,
                margin: '1.25rem auto 0',
                padding: '0.9rem 1rem',
                background: 'var(--card-bg)',
                border: '1.5px solid var(--color-primary)',
                borderRadius: 14,
              }}
            >
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', textAlign: 'center', margin: '0 0 0.6rem' }}>
                2부 생활 변경
              </h2>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                {PART2_LIFE.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </section>

            {/* 계산기 ↔ 가이드 경계 광고 — 손익을 다 본 뒤 읽을거리로 넘어가는 자리.
                LifeCraftCalculator 안쪽 자리가 index 없는 단일 단위를 쓰므로 여기는 index 0 이어야 한다
                (같은 단위를 한 페이지에 두 번 넣으면 애드핏이 첫 자리만 채운다). */}
            <div className="d-block d-lg-none my-3">
              <AdBanner />
            </div>
            <DesktopBannerAd />
          </Col>
        </Row>

      </Container>
    </div>
  );
}
