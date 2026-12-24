import Image from 'next/image';
import styles from './GuardianFrontier.module.css';

// 가디언 프론티어(/guardian-frontier) 본문 — 단계별 클리어 보상 표.
// 서버 컴포넌트 — 본문이 HTML 에 그대로 실려 검색엔진이 읽는다.
// 모양은 성장 페이지 팔레트(회색 바탕 · 흰 판 · 가는 선 · 검정 강조)를 사이트 변수로 따른다.

type Reward = { name: string; qty: number; icon?: string };
type Stage = { stage: number; rewards: Reward[] };

const SILVER = { name: '실링', icon: '/shilling.webp' };
const ELIXIR = { name: '성장의 비약', icon: '/companion/growth-elixir.png' };
const TUNE_WEAPON = { name: '고대 무기 조율석', icon: '/growth/tune_weapon.png' };
const TUNE_ARMOR = { name: '고대 방어구 조율석', icon: '/growth/tune_blue.png' };
const BOUND_GOLD = { name: '귀속 골드', icon: '/gold-bound.webp' };

// [화면] 2026-12-25 인게임 상자 미리보기 "클리어 : 가디언 프론티어 N단계" (1 ~ 10단계).
// 귀속 골드는 금괴 1개의 액면(6단계 10,000 / 10단계 50,000). 11단계부터는 화면이 없다 — 확인되면 여기에 줄만 추가한다.
const STAGES: Stage[] = [
  { stage: 1, rewards: [{ ...SILVER, qty: 500000 }, { ...ELIXIR, qty: 300 }] },
  { stage: 2, rewards: [{ name: '생명의 파괴석', icon: '/growth/life_destruction.png', qty: 300 }, { name: '생명의 수호석', icon: '/growth/life_guardian.png', qty: 900 }] },
  { stage: 3, rewards: [{ ...SILVER, qty: 1000000 }, { name: '각인 비법서', icon: '/growth/engraving_recipe.png', qty: 30 }] },
  // 영웅 각성의 비약 — 사이트에 있는 각성의 비약 그림은 전설 등급(금색) 하나뿐이라 그것을 쓴다. 영웅(보라) 그림이 생기면 경로만 바꾼다
  { stage: 4, rewards: [{ ...ELIXIR, qty: 500 }, { name: '영웅 각성의 비약', icon: '/companion/awakening-elixir-legend.png', qty: 20 }] },
  { stage: 5, rewards: [{ ...TUNE_WEAPON, qty: 5 }, { ...TUNE_ARMOR, qty: 15 }] },
  { stage: 6, rewards: [{ ...BOUND_GOLD, qty: 10000 }, { ...ELIXIR, qty: 1000 }] },
  { stage: 7, rewards: [{ name: '보구 마력핵', icon: '/growth/core_relic.png', qty: 100 }, { name: '장신구 마력핵', icon: '/growth/core_acc.png', qty: 300 }] },
  { stage: 8, rewards: [{ ...SILVER, qty: 2000000 }, { name: '영웅 젬 선택 상자', icon: '/gem-hero.webp', qty: 3 }] },
  { stage: 9, rewards: [{ ...TUNE_WEAPON, qty: 10 }, { ...TUNE_ARMOR, qty: 30 }] },
  { stage: 10, rewards: [{ ...BOUND_GOLD, qty: 50000 }, { name: '루멘테르 융화 재료', icon: '/growth/fusion.png', qty: 50 }] },
];
const SEEN_MAX = STAGES[STAGES.length - 1].stage;
const STAGE_MAX = 15;

// 재료별 합계 — 처음 나온 순서대로
const TOTALS: Reward[] = [];
for (const s of STAGES) {
  for (const r of s.rewards) {
    const hit = TOTALS.find((t) => t.name === r.name);
    if (hit) hit.qty += r.qty;
    else TOTALS.push({ ...r });
  }
}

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

const fmt = (n: number) => n.toLocaleString('ko-KR');

function RewardIcon({ r, size }: { r: Reward; size: number }) {
  return r.icon
    ? <Image className={styles.icon} src={r.icon} alt="" width={size} height={size} />
    : <span className={`${styles.icon} ${styles.iconNone}`} aria-hidden="true" />;
}

export default function GuardianFrontier() {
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

        {/* 단계별 클리어 보상 — 한 줄 = 단계 · 보상 두 가지 */}
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>가디언 프론티어 단계별 클리어 보상</h2>
            <span>1 ~ {SEEN_MAX}단계</span>
          </div>
          <div className={styles.colHead} aria-hidden="true">
            <span>단계</span>
            <span>보상</span>
          </div>
          <ol className={styles.stages}>
            {STAGES.map((s) => (
              <li key={s.stage} className={styles.stage}>
                <div className={styles.stageNo}>
                  <b>{s.stage}</b>
                  <span>단계</span>
                </div>
                <div className={styles.stageRewards}>
                  {s.rewards.map((r) => (
                    <div key={r.name} className={styles.reward}>
                      <RewardIcon r={r} size={44} />
                      <span className={styles.rewardName}>{r.name}</span>
                      <b className={styles.rewardQty}>{fmt(r.qty)}</b>
                    </div>
                  ))}
                </div>
              </li>
            ))}
            <li className={`${styles.stage} ${styles.stagePending}`}>
              <div className={styles.stageNo}>
                <b>{SEEN_MAX + 1} ~ {STAGE_MAX}</b>
                <span>단계</span>
              </div>
              <p className={styles.pendingNote}>확인되는 대로 추가합니다</p>
            </li>
          </ol>
        </section>

        {/* 재료별 합계 */}
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>1 ~ {SEEN_MAX}단계 보상 합계</h2>
            <span>{SEEN_MAX}단계까지 모두 클리어했을 때</span>
          </div>
          <ul className={styles.totals}>
            {TOTALS.map((t) => (
              <li key={t.name} className={styles.total}>
                <RewardIcon r={t} size={40} />
                <span className={styles.totalName}>{t.name}</span>
                <b className={styles.totalQty}>{fmt(t.qty)}</b>
              </li>
            ))}
          </ul>
        </section>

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

        <p className={styles.source}>보상은 2026.12.25 인게임 상자 미리보기 기준 · 진행 방식은 2026.12.19 윈터 쇼케이스 발표 기준</p>
      </div>
    </div>
  );
}
