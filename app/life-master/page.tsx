'use client';

import { Container, Row, Col } from 'react-bootstrap';
import LifeCraftCalculator from '@/components/life-master/LifeCraftCalculator';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';

export default function LifeMasterPage() {
  return (
    <div style={{ minHeight: '100vh', paddingBottom: '3rem' }}>
      <Container fluid className="mt-3 mt-md-4" style={{ maxWidth: '2100px', margin: '0 auto', padding: '0 1rem' }}>
        <Row className="justify-content-center">
          <Col xl={12} lg={12} md={12}>
            {/* 제목(h1)은 계산기 머리줄 안에 있다 — 시세 갱신 버튼과 한 줄 */}
            <LifeCraftCalculator />

            {/* 모바일 광고는 LifeCraftCalculator 안쪽(제작 창 아래) 한 자리 — 2026-12-24 "2부 생활 변경" 글을 빼면서
                그 아래 있던 모바일 둘째 광고도 같이 뺐다(사이에 본문 없이 광고 두 칸이 맞붙는다). */}
            <DesktopBannerAd />
          </Col>
        </Row>

      </Container>
    </div>
  );
}
