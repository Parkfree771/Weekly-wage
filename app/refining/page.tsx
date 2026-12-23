import GrowthBoard from '@/components/refining/GrowthBoard';

// 재련 페이지 — 연마 / 재련 / 마력 주입을 이 주소 하나에서 다룬다(2026-12-23, 2부).
// 예전 /growth · /mana-infusion · /wangap · /gem 은 여기로 301(netlify.toml).
export default function RefiningPage() {
  return <GrowthBoard />;
}
