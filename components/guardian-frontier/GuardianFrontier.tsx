import Image from 'next/image';
import styles from './GuardianFrontier.module.css';
import GuardianFrontierRewards from './GuardianFrontierRewards';

// 가디언 프론티어(/guardian-frontier) 본문 — 머리 · 설명(서버) + 단계별 보상(브라우저, GuardianFrontierRewards).
// 모양은 성장 페이지 팔레트(회색 바탕 · 흰 판 · 가는 선 · 검정 강조)를 사이트 변수로 따른다.
// initialPrices — 서버(ISR)가 미리 읽은 시세. 있으면 주간 보상의 골드 가치까지 HTML 에 실린다.

const STAGE_MAX = 15;

const FACTS = [
  { label: '진행', value: '동료와만 입장' },
  { label: '단계', value: `가디언별 ${STAGE_MAX}단계` },
  { label: '보상 주기', value: '주간 · 캐릭터' },
  { label: '랭킹', value: '2월 추가' },
];

const SECTIONS = [
  {
    heading: '가디언 프론티어 진행 방식',
    items: [
      '파티원 대신 동료와 함께만 들어갈 수 있습니다.',
      '내 전투력과 동료 성장도를 끝까지 끌어올리는 콘텐츠로, 모든 콘텐츠 중 가장 높은 성장을 요구합니다.',
      '시즌 동안 가디언 세 마리를 처치하며 단계를 올립니다. 기존 가디언의 아종도 등장합니다.',
    ],
  },
  {
    heading: '가디언 프론티어 보상 주기와 랭킹',
    items: [
      '캐릭터 단위 주간 콘텐츠라 캐릭터마다 보상을 받습니다.',
      '랭킹은 2월에 추가되며, 클래스가 아닌 직업 각인별로 따로 순위를 매깁니다. 서포터는 따로 집계합니다.',
    ],
  },
];

export default function GuardianFrontier({ initialPrices }: { initialPrices?: Record<string, number> }) {
  return (
    <div className={styles.page}>
      <div className={styles.wrap}>
        {/* 머리 — 그림 · 제목 · 한 줄 요약 */}
        <section className={styles.hero}>
          <div className={styles.heroImg}>
            <Image
              src="/content/guardian-frontier.webp"
              alt="로아 가디언 프론티어 보상 정리 - 로스트아크 2부 가디언 프론티어"
              fill
              sizes="(max-width: 700px) 100vw, 240px"
              priority
            />
          </div>
          <div className={styles.heroBody}>
            <div className={styles.tags}>
              <span className={styles.tagOn}>2026.12.23 출시</span>
              <span className={styles.tag}>주간</span>
              <span className={styles.tag}>캐릭터 단위</span>
              <span className={styles.tag}>동료 전용</span>
              <span className={styles.tag}>시즌제</span>
            </div>
            <h1 className={styles.title}>로아 가디언 프론티어 보상 정리</h1>
            <p className={styles.lead}>
              동료와 함께만 들어가는 캐릭터 주간 콘텐츠입니다. 시즌 동안 가디언 세 마리를 상대로 단계를 올리며, 모든 콘텐츠 중 가장 높은 성장을 요구합니다.
            </p>
            <dl className={styles.facts}>
              {FACTS.map((f) => (
                <div key={f.label} className={styles.fact}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <GuardianFrontierRewards initialPrices={initialPrices} />

        {SECTIONS.map((s) => (
          <section key={s.heading} className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>{s.heading}</h2>
            </div>
            <ul className={styles.list}>
              {s.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </section>
        ))}

        <p className={styles.source}>보상은 2026.12.28 인게임 표기 기준 · 골드 가치는 거래소 시세 기준(광휘의 보석은 7레벨 시세를 1레벨로 나눈 값, 조율석은 교환 환산가) · 진행 방식은 2026.12.19 윈터 쇼케이스 발표 기준</p>
      </div>
    </div>
  );
}
