import HomeClient from './HomeClient';
import { loadHomePriceSnapshot } from '@/lib/home-price-snapshot';
import { TRACKED_ITEMS, getItemsByCategory, type ItemCategory } from '@/lib/items-to-track';
import { loadOnSalePackages } from '@/lib/home-packages';

// ISR: 추적 종목 전체의 현재가·등락을 서버에서 계산해 HTML 에 싣는다 — 아이템 버튼이 쓴다.
// 시세는 크론이 시간당 한 번 올리므로 시간으로 재생성하지 않고, 크론(collect-prices 의 :20 회차·heal)이
// 업로드 직후 revalidatePath('/') 로 다시 만들게 한다. 3600 은 크론이 멈췄을 때의 백스톱이다.
// (300초였을 땐 시세가 그대로인데도 5분마다 재생성돼 함수 호출만 늘었다 — 2026-10-10)
export const revalidate = 3600;

// 시세 종목 이름 목록 — 화면은 고른 카테고리(기본 성장 재료)의 종목만 그려서, 젬 · 각인서 · 보석 · 1부 종목 이름은
// 버튼을 눌러야 나오고 검색 봇이 받는 본문에는 없었다. 이름만 싣는다(가격은 종목이 많아 뺀다).
// 화면에는 보이지 않는 목록이다 — 화면 낭독기와 검색 봇이 읽는다. 내용은 카테고리 버튼을 누르면 나오는 것과 같다.
const ITEM_NAME_GROUPS: { category: ItemCategory; label: string }[] = [
  { category: 'refine', label: '성장 재료 시세' },
  { category: 'gem', label: '젬 시세' },
  { category: 'engraving', label: '유물 각인서 시세' },
  { category: 'jewel', label: '보석 시세' },
  { category: 'archive', label: '1부 시세' },
];

export default async function Home() {
  // 맨 위 띠의 판매 중 패키지 — 최근 글 10건만 읽는다(재생성 1회당 10건, 방문자 수와 무관)
  const [snapshot, packages] = await Promise.all([
    loadHomePriceSnapshot(TRACKED_ITEMS.map((i) => i.id)),
    loadOnSalePackages(),
  ]);
  return (
    <>
      <HomeClient initialQuotes={snapshot?.prices} packages={packages} />
      <nav className="visually-hidden" aria-label="로스트아크 거래소 시세 종목">
        {ITEM_NAME_GROUPS.map(({ category, label }) => (
          <section key={category}>
            <h2>로아 {label}</h2>
            <ul>
              {getItemsByCategory(category).map((item) => (
                <li key={item.id}>{item.name}{category === 'engraving' ? ' 유물 각인서' : ''}</li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </>
  );
}
