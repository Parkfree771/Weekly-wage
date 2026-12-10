import GemPage from '@/components/gem/GemPage';

export default function GemRoute() {
  return (
    <div style={{ minHeight: '100vh', padding: '1rem 0 3rem' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: '0 1rem' }}>
        <h1
          style={{
            textAlign: 'center',
            fontSize: 'clamp(1.3rem, 3vw, 1.6rem)',
            fontWeight: 700,
            color: 'var(--text-primary)',
            margin: '0 0 0.85rem',
          }}
        >
          광휘 · 성휘 보석
        </h1>
        <GemPage />
      </div>
    </div>
  );
}
