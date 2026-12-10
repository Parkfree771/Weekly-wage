import styles from './InfoPanel.module.css';

// 공식 공지 · 방송 근거의 변경 사항 목록 패널 (보석 · 마력 주입 페이지 공용)
export default function InfoPanel({ title, items, source }: { title: string; items: string[]; source?: string }) {
  return (
    <section className={styles.panel}>
      <h2 className={styles.title}>{title}</h2>
      <ul className={styles.list}>
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
      {source && <p className={styles.source}>{source}</p>}
    </section>
  );
}
