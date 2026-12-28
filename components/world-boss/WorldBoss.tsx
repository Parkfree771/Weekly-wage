import Image from 'next/image';
import g from '@/components/guardian-frontier/GuardianFrontier.module.css';
import WorldBossRewards from './WorldBossRewards';

// 월드보스(/world-boss) 본문 — 머리(서버) + 보상 계산(브라우저, WorldBossRewards).
// 머리 · 판 모양은 가디언 프론티어 모듈(g)을 그대로 쓴다.
// initialPrices — 서버(ISR)가 미리 읽은 시세. 있으면 골드 가치까지 HTML 에 실린다.

const FACTS = [
  { label: '입장 요일', value: '금 · 일 · 화' },
  { label: '입장 시간', value: '요일마다 16타임' },
  { label: '보상 횟수', value: '주 1회 (원정대)' },
  { label: '참가 단위', value: '개인 · 길드' },
];

export default function WorldBoss({ initialPrices }: { initialPrices?: Record<string, number> }) {
  return (
    <div className={g.page}>
      <div className={g.wrap}>
        {/* 머리 — 그림 · 제목 · 한 줄 요약 */}
        <section className={g.hero}>
          <div className={g.heroImg}>
            <Image
              src="/content/world-boss.webp"
              alt="로아 월드보스 보상 정리 - 로스트아크 2부 월드보스"
              fill
              sizes="(max-width: 700px) 100vw, 240px"
              priority
            />
          </div>
          <div className={g.heroBody}>
            <div className={g.tags}>
              <span className={g.tagOn}>2026.12.23 출시</span>
              <span className={g.tag}>주간</span>
              <span className={g.tag}>원정대 단위</span>
              <span className={g.tag}>전 서버</span>
              <span className={g.tag}>팀 DPS 경쟁</span>
            </div>
            <h1 className={g.title}>로아 월드보스 보상 정리</h1>
            <p className={g.lead}>
              월드보스(월보)는 필드보스가 진화한 2부 원정대 주간 콘텐츠입니다. 입장한 인원끼리 팀이 되어 전 서버가 함께 하나의 보스를 잡고, 팀 DPS 순위에 따라 보상이 2배 · 5배로 늘어납니다.
            </p>
            <dl className={g.facts}>
              {FACTS.map((f) => (
                <div key={f.label} className={g.fact}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <WorldBossRewards initialPrices={initialPrices} />

        <p className={g.source}>
          전투력별 보상은 2026.12.28 인게임 표기 기준 · 2배 · 5배는 유저 제보 기준 · 골드 가치는 거래소 시세 기준(광휘의 보석은 7레벨 시세를 1레벨로 나눈 값, 유물 각인서는 43종 평균)
        </p>
      </div>
    </div>
  );
}
