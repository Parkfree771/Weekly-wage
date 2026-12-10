import SeonghwiIcon from './SeonghwiIcon';
import type { GemStep } from './gemData';
import styles from './Gem.module.css';

// 광휘는 사이트에 있던 광휘 아이콘, 성휘는 공식 그림 공개 전까지 자체 SVG
export default function GemIcon({ step, size = 44 }: { step: GemStep; size?: number }) {
  return (
    <span className={styles.icon} style={{ width: size, height: size }}>
      {step.kind === 'gwanghwi' ? (
        <img src="/gem-radiance-8.png" alt="" width={size} height={size} loading="lazy" decoding="async" />
      ) : (
        <SeonghwiIcon size={size} />
      )}
      <span className={`${styles.iconLv} ${step.kind === 'seonghwi' ? styles.iconLvStar : ''}`}>{step.level}</span>
    </span>
  );
}
