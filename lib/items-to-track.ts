// 추적할 아이템 목록

export type ItemType = 'market' | 'auction';

export type TrackedItem = {
  id: string; // 거래소는 itemId, 경매장은 고유 식별자
  name: string; // 표시 이름
  type: ItemType; // market(거래소) 또는 auction(경매장)
  displayName?: string; // 차트 상단에 표시될 상세 이름
  searchName?: string; // 경매장 검색용 이름
  categoryCode?: number; // 거래소 검색 카테고리 코드 (경매장 종목은 경매장 코드) — 거래 0건일 때 등록 최저가 조회에 쓴다
  icon?: string; // 아이템 아이콘 이미지 경로
  iconBorderColor?: string; // 아이콘 테두리 색상
  // 아직 게임에 없는 아이템(거래소 ID 미공개) — 목록·빈 차트에는 보이고 수집 크론은 건너뛴다.
  // 출시되면 id 를 실제 거래소 ID 로 바꾸고 이 표시를 지운다.
  pending?: boolean;
  // 거래소에서 내려간 아이템(1부 재료, 2026-12-23) — 차트·수집에서 빠진다.
  // 패키지 내역이 이름·아이콘을 여기서 찾아서 항목 자체는 남겨 둔다.
  delisted?: boolean;
  // 경매장 고급 필터 옵션
  filters?: {
    ItemGrade?: string; // 아이템 등급 (고대, 유물 등)
    ItemTier?: number; // 아이템 티어
    ItemGradeQuality?: number; // 품질 (0~100)
    ItemLevelMin?: number; // 최소 아이템 레벨
    ItemLevelMax?: number; // 최대 아이템 레벨
    ItemUpgradeLevel?: number; // 연마 단계 (1~3)
    // 연마 효과 필터 (EtcOptions)
    EtcOptions?: Array<{
      FirstOption: number; // 7 = 연마 효과 (성장효과)
      SecondOption: number; // 41 = 추가 피해, 42 = 적 피해증가 등
      MinValue: number; // 실제값 * 100 (1.6% = 160, 2.0% = 200)
      MaxValue: number | null;
    }>;
  };
};

// 카테고리 타입
export type ItemCategory = 'refine' | 'gem' | 'refine_additional' | 'engraving' | 'jewel';

// 재련 추가 재료 서브카테고리 타입
export type RefineAdditionalSubCategory = 'weapon' | 'armor';

// 계승 재련 재료 → 일반 재련 재료 매핑 (5:1 교환 비율)
// 아비도스 제외
export const SUCCESSION_TO_NORMAL_MATERIAL_MAP: Record<string, { normalId: string; ratio: number; normalIcon: string }> = {
  '66102007': { normalId: '66102006', ratio: 5, normalIcon: '/destiny-destruction-stone.webp' },  // 파괴석 결정 → 파괴석
  '66102107': { normalId: '66102106', ratio: 5, normalIcon: '/destiny-guardian-stone.webp' },    // 수호석 결정 → 수호석
  '66110226': { normalId: '66110225', ratio: 5, normalIcon: '/destiny-breakthrough-stone.webp' } // 위대한 돌파석 → 돌파석
};

// 가격 기록을 이어 붙일 이전 종목 — 2부에서 티어 4 겁화가 같은 레벨 광휘로 교체됐다(2026-12-23, 경매장 → 거래소).
// 차트는 이전 종목의 기록 뒤에 새 종목의 기록을 이어 그린다. 같은 날짜가 겹치면 새 종목 값을 쓴다.
export const HISTORY_PREDECESSOR: Record<string, string> = {
  '65043080': 'auction_gem_fear_8',
  '65043090': 'auction_gem_fear_9',
  '65043100': 'auction_gem_fear_10',
};

// 계승 재련 재료 데이터 시작일 (2025-01-07, 세르카 업데이트)
export const SUCCESSION_MATERIAL_START_DATE = '2025-01-07';

// 서브카테고리 정보
export const REFINE_ADDITIONAL_SUBCATEGORIES: Record<RefineAdditionalSubCategory, { label: string; ids: string[] }> = {
  weapon: {
    label: '무기 보조 재료',
    // 1부 야금술·용암의 숨결은 2026-12-23 거래소에서 내려감
    ids: []
  },
  armor: {
    label: '방어구 보조 재료',
    // 1부 재봉술·빙하의 숨결은 2026-12-23 거래소에서 내려감
    ids: []
  }
};

// 추적할 아이템 목록
export const TRACKED_ITEMS: TrackedItem[] = [
  // === 0. 성장 재료 (2부) — 2026-12-23 신규. ID는 거래소 API 조회로 확인 ===
  {
    id: '66420011',
    name: '생명의 파괴석',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/life_destruction.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  {
    id: '66420012',
    name: '생명의 수호석',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/life_guardian.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  {
    id: '66420015',
    name: '루멘테르 융화 재료',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/fusion.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  // 마력 주입 재료 — 보구(성물·인장) / 장신구(목걸이·귀걸이2·반지2·팔찌)
  {
    id: '66420003',
    name: '보구 마력핵',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/core_relic.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  {
    id: '66420001',
    name: '장신구 마력핵',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/core_acc.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  // 재련 보조(선택) 재료 — 불씨 = 무기·완갑 / 바늘 = 방어구
  {
    id: '66420013',
    name: '위대한 불씨',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/great_ember.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  {
    id: '66420014',
    name: '위대한 바늘',
    type: 'market',
    categoryCode: 50000,
    icon: '/growth/great_needle.png',
    iconBorderColor: '#4F63D2' // 블루
  },
  // 2부 생활 재료 통합. 거래소 묶음 100개 기준 가격
  {
    id: '6899001',
    name: '생명의 결정',
    type: 'market',
    categoryCode: 90000,
    icon: '/life-crystal.png',
    iconBorderColor: '#4F63D2' // 블루
  },

  // === 0-0. 재련 재료 (1부 계승) ===
  {
    id: '66150010',
    name: '에스더의 기운',
    type: 'market',
    icon: '/dptmej.webp',
    iconBorderColor: '#4F63D2' // 블루 (재련 재료)
  },
  {
    id: '6861013',
    name: '상급 아비도스 융화 재료',
    type: 'market',
    icon: '/abidos-fusion2.webp?v=3',
    iconBorderColor: '#4F63D2', // 블루 (재련 재료)
    delisted: true
  },
  {
    id: '66102007',
    name: '운명의 파괴석 결정',
    type: 'market',
    icon: '/top-destiny-destruction-stone5.webp',
    iconBorderColor: '#4F63D2', // 블루 (재련 재료)
    delisted: true
  },
  {
    id: '66102107',
    name: '운명의 수호석 결정',
    type: 'market',
    icon: '/top-destiny-guardian-stone5.webp',
    iconBorderColor: '#4F63D2', // 블루 (재련 재료)
    delisted: true
  },
  {
    id: '66110226',
    name: '위대한 운명의 돌파석',
    type: 'market',
    icon: '/destiny-breakthrough-stone2.webp?v=3',
    iconBorderColor: '#4F63D2', // 블루 (재련 재료)
    delisted: true
  },

  // === 0-1. 재련 재료 (일반) ===
  {
    id: '6861012',
    name: '아비도스 융화 재료',
    type: 'market',
    icon: '/abidos-fusion.webp?v=4',
    iconBorderColor: '#4F63D2', // 블루
    delisted: true
  },
  {
    id: '66130143',
    name: '운명의 파편 주머니(대)',
    type: 'market',
    icon: '/destiny-shard-bag-large.webp',
    iconBorderColor: '#4F63D2', // 블루
    delisted: true
  },
  {
    id: '66102006',
    name: '운명의 파괴석',
    type: 'market',
    icon: '/destiny-destruction-stone.webp',
    iconBorderColor: '#4F63D2', // 블루
    delisted: true
  },
  {
    id: '66102106',
    name: '운명의 수호석',
    type: 'market',
    icon: '/destiny-guardian-stone.webp',
    iconBorderColor: '#4F63D2', // 블루
    delisted: true
  },
  {
    id: '66110225',
    name: '운명의 돌파석',
    type: 'market',
    icon: '/destiny-breakthrough-stone.webp',
    iconBorderColor: '#4F63D2', // 블루
    delisted: true
  },

  // === 2. 재련 추가 재료 ===
  {
    id: '66112555',
    name: '강화 야금술 : 업화 [19-20] (무기)',
    type: 'market',
    icon: '/metallurgy-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112556',
    name: '강화 재봉술 : 업화 [19-20] (방어구)',
    type: 'market',
    icon: '/tailoring-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112553',
    name: '야금술 : 업화 [19-20] (무기)',
    type: 'market',
    icon: '/metallurgy-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112551',
    name: '야금술 : 업화 [15-18] (무기)',
    type: 'market',
    icon: '/metallurgy-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112543',
    name: '야금술 : 업화 [11-14] (무기)',
    type: 'market',
    icon: '/metallurgy-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  // 전율 — 벨가르딘 업데이트 신규 보조 재료 (ID는 거래소 API 조회로 확인)
  {
    id: '66112561',
    name: '야금술 : 전율 [12-15] (무기)',
    type: 'market',
    icon: '/metallurgy-thrill.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112562',
    name: '야금술 : 전율 [16-19] (무기)',
    type: 'market',
    icon: '/metallurgy-thrill.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112554',
    name: '재봉술 : 업화 [19-20] (방어구)',
    type: 'market',
    icon: '/tailoring-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112552',
    name: '재봉술 : 업화 [15-18] (방어구)',
    type: 'market',
    icon: '/tailoring-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112564',
    name: '재봉술 : 전율 [12-15] (방어구)',
    type: 'market',
    icon: '/tailoring-thrill.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112565',
    name: '재봉술 : 전율 [16-19] (방어구)',
    type: 'market',
    icon: '/tailoring-thrill.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112546',
    name: '재봉술 : 업화 [11-14] (방어구)',
    type: 'market',
    icon: '/tailoring-karma.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112718',
    name: '장인의 재봉술 : 4단계 (방어구)',
    type: 'market',
    icon: '/master-tailoring-4.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112716',
    name: '장인의 재봉술 : 3단계 (방어구)',
    type: 'market',
    icon: '/master-tailoring-3.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112714',
    name: '장인의 재봉술 : 2단계 (방어구)',
    type: 'market',
    icon: '/master-tailoring-2.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112712',
    name: '장인의 재봉술 : 1단계 (방어구)',
    type: 'market',
    icon: '/master-tailoring-1.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112717',
    name: '장인의 야금술 : 4단계 (무기)',
    type: 'market',
    icon: '/master-metallurgy-4.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112715',
    name: '장인의 야금술 : 3단계 (무기)',
    type: 'market',
    icon: '/master-metallurgy-3.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112713',
    name: '장인의 야금술 : 2단계 (무기)',
    type: 'market',
    icon: '/master-metallurgy-2.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66112711',
    name: '장인의 야금술 : 1단계 (무기)',
    type: 'market',
    icon: '/master-metallurgy-1.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66111131',
    name: '용암의 숨결',
    type: 'market',
    icon: '/breath-lava.webp',
    iconBorderColor: '#059669',
    delisted: true
  },
  {
    id: '66111132',
    name: '빙하의 숨결',
    type: 'market',
    icon: '/breath-glacier.webp',
    iconBorderColor: '#059669',
    delisted: true
  },

  // === 3. 젬 ===
  {
    id: '67400003',
    name: '질서의 젬 : 안정',
    type: 'market',
    icon: '/gem-order-stable.webp?v=3',
    iconBorderColor: '#4B0082' // 보라색
  },
  {
    id: '67400103',
    name: '질서의 젬 : 견고',
    type: 'market',
    icon: '/gem-order-solid.webp?v=3',
    iconBorderColor: '#4B0082' // 보라색
  },
  {
    id: '67400203',
    name: '질서의 젬 : 불변',
    type: 'market',
    icon: '/gem-order-immutable.webp?v=3',
    iconBorderColor: '#4B0082' // 보라색
  },
  {
    id: '67410303',
    name: '혼돈의 젬 : 침식',
    type: 'market',
    icon: '/gem-chaos-erosion.webp?v=3',
    iconBorderColor: '#4B0082' // 보라색
  },
  {
    id: '67410403',
    name: '혼돈의 젬 : 왜곡',
    type: 'market',
    icon: '/gem-chaos-distortion.webp?v=3',
    iconBorderColor: '#4B0082' // 보라색
  },
  {
    id: '67410503',
    name: '혼돈의 젬 : 붕괴',
    type: 'market',
    icon: '/gem-chaos-collapse.webp?v=3',
    iconBorderColor: '#4B0082' // 보라색
  },

  // === 4. 유물 각인서 (거래소) ===
  {
    id: '65203905',
    name: '아드레날린',
    displayName: '유물 각인서: 아드레날린',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48' // 주황색
  },
  {
    id: '65200505',
    name: '원한',
    displayName: '유물 각인서: 원한',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65203305',
    name: '돌격대장',
    displayName: '유물 각인서: 돌격대장',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65201005',
    name: '예리한 둔기',
    displayName: '유물 각인서: 예리한 둔기',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65203505',
    name: '질량 증가',
    displayName: '유물 각인서: 질량 증가',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65202805',
    name: '저주받은 인형',
    displayName: '유물 각인서: 저주받은 인형',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65203005',
    name: '기습의 대가',
    displayName: '유물 각인서: 기습의 대가',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65203705',
    name: '타격의 대가',
    displayName: '유물 각인서: 타격의 대가',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65203405',
    name: '각성',
    displayName: '유물 각인서: 각성',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65204105',
    name: '전문의',
    displayName: '유물 각인서: 전문의',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65200605',
    name: '슈퍼차지',
    displayName: '유물 각인서: 슈퍼차지',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65201505',
    name: '결투의 대가',
    displayName: '유물 각인서: 결투의 대가',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },
  {
    id: '65204005',
    name: '속전속결',
    displayName: '유물 각인서: 속전속결',
    type: 'market',
    icon: '/engraving2.webp',
    iconBorderColor: '#E11D48'
  },

  // === 7. 보석 ===
  // 2부 성휘 — 2026-12-23 업데이트부터 거래소 거래 (ID는 거래소 API 조회로 확인)
  {
    id: '65043110',
    name: '11레벨 성휘의 보석',
    type: 'market',
    categoryCode: 210000,
    icon: '/gem-seonghwi-11.webp',
    iconBorderColor: '#C71585' // 보석
  },
  {
    id: '65043120',
    name: '12레벨 성휘의 보석',
    type: 'market',
    categoryCode: 210000,
    icon: '/gem-seonghwi-12.webp',
    iconBorderColor: '#C71585' // 보석
  },
  // 2부 광휘 — 2026-12-23 부터 거래소 거래 (ID는 거래소 API 조회로 확인)
  {
    id: '65043070',
    name: '7레벨 광휘의 보석',
    type: 'market',
    categoryCode: 210000,
    icon: '/gem-radiance-7.png',
    iconBorderColor: '#C71585' // 보석
  },
  {
    id: '65043080',
    name: '8레벨 광휘의 보석',
    type: 'market',
    categoryCode: 210000,
    icon: '/gem-radiance-8.png',
    iconBorderColor: '#C71585' // 보석
  },
  {
    id: '65043090',
    name: '9레벨 광휘의 보석',
    type: 'market',
    categoryCode: 210000,
    icon: '/gem-radiance-9.png',
    iconBorderColor: '#C71585' // 보석
  },
  {
    id: '65043100',
    name: '10레벨 광휘의 보석',
    type: 'market',
    categoryCode: 210000,
    icon: '/gem-radiance-10.png',
    iconBorderColor: '#C71585' // 보석
  }
];

// 수집 크론이 거래소에서 가격을 받아 오는 종목 — 아직 ID 가 없는 것(pending)과 거래소에서 내려간 것(delisted)은 뺀다.
// 수집 · 자동 복구 · 누락 수습이 전부 이 목록 하나를 쓴다.
export const COLLECTED_ITEMS: TrackedItem[] = TRACKED_ITEMS.filter((item) => item.type === 'market' && !item.pending && !item.delisted);

// 재련 추가 재료 서브카테고리별 아이템 필터 함수
export function getItemsBySubCategory(subCategory: RefineAdditionalSubCategory): TrackedItem[] {
  const ids = REFINE_ADDITIONAL_SUBCATEGORIES[subCategory]?.ids || [];
  const itemsById = TRACKED_ITEMS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<string, TrackedItem>);

  return ids.map(id => itemsById[id]).filter((item): item is TrackedItem => !!item);
}

// 카테고리별 아이템 필터 함수
export function getItemsByCategory(category: ItemCategory): TrackedItem[] {
  const categoryMap: Record<ItemCategory, string[]> = {
    refine: ['66420011', '66420012', '66420015', '66420013', '66420014', '66420003', '66420001', '66150010', '6899001'],
    gem: ['67400003', '67400103', '67400203', '67410303', '67410403', '67410503'],
    refine_additional: [], // 2부에서는 종목 없음 — 불씨 · 바늘은 성장 재료에 둔다
    engraving: ['65203905', '65200505', '65203305', '65201005', '65203505', '65202805', '65203005', '65203705', '65203405', '65204105', '65200605', '65201505', '65204005'],
    jewel: ['65043070', '65043080', '65043090', '65043100', '65043110', '65043120']
  };

  const ids = categoryMap[category] || [];
  const itemsById = TRACKED_ITEMS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<string, TrackedItem>);

  return ids.map(id => itemsById[id]).filter((item): item is TrackedItem => !!item);
}

// 아이템 ID로 아이템과 카테고리 찾기
export function findItemById(itemId: string): { item: TrackedItem; category: ItemCategory; subCategory?: RefineAdditionalSubCategory } | null {
  const categoryMap: Record<ItemCategory, string[]> = {
    refine: ['66420011', '66420012', '66420015', '66420013', '66420014', '66420003', '66420001', '66150010', '6899001'],
    gem: ['67400003', '67400103', '67400203', '67410303', '67410403', '67410503'],
    refine_additional: [], // 2부에서는 종목 없음 — 불씨 · 바늘은 성장 재료에 둔다
    engraving: ['65203905', '65200505', '65203305', '65201005', '65203505', '65202805', '65203005', '65203705', '65203405', '65204105', '65200605', '65201505', '65204005'],
    jewel: ['65043070', '65043080', '65043090', '65043100', '65043110', '65043120']
  };

  const item = TRACKED_ITEMS.find(i => i.id === itemId);
  if (!item) return null;

  for (const [category, ids] of Object.entries(categoryMap)) {
    if (ids.includes(itemId)) {
      // 재련 추가 재료인 경우 서브카테고리도 찾기
      if (category === 'refine_additional') {
        for (const [subCat, subInfo] of Object.entries(REFINE_ADDITIONAL_SUBCATEGORIES)) {
          if (subInfo.ids.includes(itemId)) {
            return { item, category: category as ItemCategory, subCategory: subCat as RefineAdditionalSubCategory };
          }
        }
      }
      return { item, category: category as ItemCategory };
    }
  }

  return null;
}
