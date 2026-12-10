import { InfuseSimulator } from '@/components/growth/GrowthSimulator';
import InfoPanel from '@/components/InfoPanel';

// 마력 주입 — 공식 공지(1장 · 5장 · 6장) + 11/20 방송
const SYSTEM: string[] = [
  '대상: 오른쪽 장신구 8칸 — 목걸이 · 귀걸이 2 · 반지 2 · 팔찌 · 성물 · 인장 (왼쪽 8칸은 슬롯 재련)',
  '주입하면 옵션 3개가 나오고 원하는 것을 저장. 저장한 옵션은 다시 돌려도 유지',
  '주입할 때마다 포화도가 쌓여 위상이 오르고(1~7), 가끔 게이지를 다 채우지 않아도 다음 위상으로 넘어감',
  '위상이 오르면 저장한 옵션 수치가 올라감. 위상은 중기(1년 단위 확장), 옵션은 장기 성장 요소',
  '기존 팔찌 · 장신구 옵션 뽑기를 하나로 합친 시스템. 줄별 재굴림 재료는 매우 희귀',
];
const MIGRATION: string[] = [
  '고대 장신구(품질 67 이상, 유효 옵션 보유) → 같은 부위 마력 주입 주문서 1~6등급, 거래 횟수는 기존 장신구를 따름',
  '깨달음 포인트가 그 등급 최대치인 장신구도 교체 대상에 포함 (11/27 추가)',
  '유물 장신구는 품질 67 이상 서포터 상/상 목걸이 · 반지만 주문서',
  '유효 옵션 없음 · 품질 67 미만 → 영롱한 보석 파편(실링으로 교환 가능)',
  '팔찌는 가장 높은 성능 1개만 인장 마력 주입 주문서 1~21등급. 팔찌 효과 부여 · 승급 제거, 재변환권은 토큰으로',
  '품질 · 카르마 시스템 제거 — 성장 재료 교환용 토큰으로 지급',
  '신규 장비 · 장신구는 파괴 · 판매 · 거래 불가',
];
const SRC = '출처: 2부 주요 개편 사항 사전 안내(공식 공지, 12/8 수정) · 11/20 On-Air';

export default function ManaInfusionPage() {
  return (
    <div style={{ minHeight: '100vh', padding: '1rem 0 3rem' }}>
      <h1
        style={{
          textAlign: 'center',
          fontSize: 'clamp(1.3rem, 3vw, 1.6rem)',
          fontWeight: 700,
          color: 'var(--text-primary)',
          margin: '0 0 0.85rem',
        }}
      >
        마력 주입 시뮬레이터
      </h1>
      <div style={{ padding: '0 1rem' }}>
        <InfuseSimulator />
        <div style={{ maxWidth: 1000, margin: '1.25rem auto 0', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <InfoPanel title="마력 주입이란" items={SYSTEM} />
          <InfoPanel title="기존 장신구 · 팔찌 이관" items={MIGRATION} source={SRC} />
        </div>
      </div>
    </div>
  );
}
