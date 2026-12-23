import Image from 'next/image';
import styles from './ContentGuide.module.css';

// 2부 신규 콘텐츠(월드보스·가디언 프론티어·샤르니에) 보상 정리 페이지 공통 틀.
// 서버 컴포넌트 — 본문이 HTML 에 그대로 실려 검색엔진이 읽는다.
// 보상 수치는 업데이트 노트·인게임 확인 후 rewards[].value 에 채운다(비어 있으면 '공개 후 정리').
// 광고 없음: 보상 수치가 비어 있는 동안은 "제작 중 화면 광고 금지" 정책(AdLayout RAIL_PAGES 주석)에 따라
// 본문 광고·레일 모두 넣지 않는다. 수치를 채우면 AdBanner·DesktopBannerAd·RAIL_PAGES 를 같이 붙인다.

export type GuideFact = { label: string; value: string };
// icon = 그 항목에 드는 재료 그림(있을 때만)
export type GuideReward = { name: string; desc: string; value?: string; icon?: string };
export type GuideSection = { heading: string; items: string[] };

type Props = {
  title: string;
  lead: string;
  image: string;
  imageAlt: string;
  tall?: boolean; // 세로 이미지(샤르니에)
  release: string; // 예: '2026.12.23'
  tags: string[];
  facts: GuideFact[];
  rewardHeading: string;
  rewards: GuideReward[];
  sections: GuideSection[];
  source: string;
  children?: React.ReactNode; // 상단 요약 바로 아래에 놓는 계산 도구 등
};

export default function ContentGuide({
  title,
  lead,
  image,
  imageAlt,
  tall,
  release,
  tags,
  facts,
  rewardHeading,
  rewards,
  sections,
  source,
  children,
}: Props) {
  return (
    <div className={styles.page}>
      <div className={styles.wrap}>
        <section className={styles.hero}>
          <div className={`${styles.heroImg} ${tall ? styles.heroImgTall : ''}`}>
            <Image src={image} alt={imageAlt} fill sizes="(max-width: 700px) 100vw, 320px" priority />
          </div>
          <div className={styles.heroBody}>
            <div className={styles.release}>
              <span className={styles.releaseLabel}>출시</span>
              <span className={styles.releaseDate}>{release}</span>
            </div>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.lead}>{lead}</p>
            <div className={styles.tags}>
              {tags.map((t) => (
                <span key={t} className={styles.tag}>
                  {t}
                </span>
              ))}
            </div>
            <dl className={styles.facts}>
              {facts.map((f) => (
                <div key={f.label} className={styles.fact}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {children}

        {rewards.length > 0 && (
        <section className={styles.card}>
          <h2 className={styles.h2}>{rewardHeading}</h2>
          <ul className={styles.rewards}>
            {rewards.map((r) => (
              <li key={r.name} className={styles.reward}>
                {r.icon && <Image className={styles.rewardIcon} src={r.icon} alt="" width={44} height={44} />}
                <div className={styles.rewardText}>
                  <span className={styles.rewardName}>{r.name}</span>
                  <span className={styles.rewardDesc}>{r.desc}</span>
                </div>
                <span className={r.value ? styles.rewardValue : styles.rewardPending}>
                  {r.value ?? '공개 후 정리'}
                </span>
              </li>
            ))}
          </ul>
        </section>
        )}

        {sections.map((s) => (
          <section key={s.heading} className={styles.card}>
            <h2 className={styles.h2}>{s.heading}</h2>
            <ul className={styles.list}>
              {s.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </section>
        ))}

        <p className={styles.source}>{source}</p>
      </div>
    </div>
  );
}
