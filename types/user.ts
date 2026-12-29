// 사용자 데이터 타입 정의
import { raids } from '@/data/raids';
import { RAID_CARD_IMAGES } from '@/data/rewardTable';
import { carryQuestRest, type QuestRestBase } from '@/lib/quest-rest';

// 주간 골드 기록
export type WeeklyGoldRecord = {
  weekStart: string;      // "2026-02-05" (수요일 시작)
  weekLabel: string;      // "2월 1주차"
  totalGold: number;      // 총 골드
  raidGold: number;       // 레이드 골드
  additionalGold: number; // 추가 골드
  commonGold?: number;    // 공통 컨텐츠 골드 (복주머니, 카오스게이트 등)
  characterCount: number; // 캐릭터 수
  // 유통/귀속 분리 (앱과 공유 — 없는 옛 기록은 차트에서 단일 막대)
  freeGold?: number;
  boundGold?: number;
};

// 캐릭터 정보
export type Character = {
  name: string;
  server: string;
  class: string;
  itemLevel: number;
  combatLevel?: number;
  /** 전투력 — 캐릭터 프로필을 받을 때 같이 저장한다. 숙제 카드의 레이드 기본 난이도에 쓴다(없으면 아이템 레벨 기준) */
  combatPower?: number;
  imageUrl: string;
  lastUpdated: string;
  /** 골드 획득 캐릭터(원정대당 최대 6) — 없으면 앞 6명. 지정 밖은 레이드 골드 전부 귀속 (lib/gold-chars.ts) */
  gold?: boolean;
};

// 원정대 공통 컨텐츠 체크 상태
export type CommonContentState = {
  date: string;  // "2026-02-16"
  checks: { [contentName: string]: boolean };
  /** 월드 보스 보상 배수 — 1(기본) · 2(같은 색 팀 1등) · 5(1등 팀). 없으면 1. 주간 초기화 때 checks 와 같이 비워진다 */
  worldBossMult?: number;
  /** 황금 나침반 원정대 보상에서 고른 것 — '보상 키:n|s', 최대 2개. 주간 초기화 때 checks 와 같이 비워진다 */
  compassPicks?: string[];
};

// 레이드 체크 상태
export type RaidCheckState = {
  [raidName: string]: boolean[];  // 관문별 체크 상태
};

// 레이드별 더보기 비용 제외 설정
export type RaidMoreGoldExclude = {
  [raidName: string]: boolean;  // true = 더보기 비용 제외, false = 더보기 비용 포함
};

// 레이드별 골드 수령 설정
export type RaidGoldReceive = {
  [raidName: string]: boolean;  // true = 골드 수령, false = 골드 미수령
};

// 일일 컨텐츠 상태 (카던/가토)
export type DailyContentState = {
  checks: number[];  // 7일: 수목금토일월화, 0=미체크, 1=x1, 2=x2, 3=x3, 4=x4
};

// 난이도 수동 선택의 판 번호. 2026-12-28 — 기본 난이도 규칙이 '전투력으로 갈 수 있는 가장 높은 난이도'로 바뀌어,
// 그 전에 저장된 선택(판 번호 없음)은 전부 버리고 이때부터 고른 것만 기억한다. 규칙이 또 바뀌면 숫자를 올린다
export const RAID_DIFFICULTY_REV = 2;
/** 지금 판에서 고른 난이도만 돌려준다 — 예전에 저장된 선택은 없는 것으로 본다 */
export const raidDifficultyPicks = (cs: { raidDifficultyOverride?: { [groupName: string]: string }; raidDifficultyRev?: number } | undefined): { [groupName: string]: string } =>
  cs?.raidDifficultyRev === RAID_DIFFICULTY_REV ? (cs.raidDifficultyOverride || {}) : {};

// 캐릭터별 주간 체크리스트
export type CharacterWeeklyState = {
  raids: RaidCheckState;
  additionalGold: number;  // 추가 골드 수익
  paradise?: boolean;      // 낙원
  sandOfTime?: boolean;    // 할의 모래시계
  chaosDungeon?: DailyContentState;  // 카오스 던전
  guardianRaid?: DailyContentState;  // 가디언 토벌
  adventureQuest?: DailyContentState; // 모험가 의뢰 — 요일별 그날 한 횟수 (questPicks 의 합, 하루 5회 · 추가 1회까지 6)
  questPicks?: { [dayIdx: string]: { [rewardKey: string]: number } }; // 모험가 의뢰에서 고른 보상 — 요일(0 = 수) → 보상 키 → 횟수
  questRest?: QuestRestBase;          // 모험가 의뢰 휴식 보너스 기준점 — 이번 주 day 번째 날 06시에 value 개 (lib/quest-rest.ts). 주간 초기화 때 이어 넘긴다
  guardianFrontier?: boolean;         // 가디언 프론티어 (캐릭터 주간)
  goldenCompass?: boolean;            // 황금 나침반 보상 확인 (캐릭터 주간, 주간 초기화 때 풀린다)
  compassPicks?: string[];            // 황금 나침반 캐릭터 보상에서 고른 것 — '보상 키:n|s' (lib/blessing-value compassPickKey), 최대 2개. 주간 초기화 때 비워진다
  guardianFrontierStage?: number;     // 가디언 프론티어 — 이번 주 완료한 단계(1 ~ 15, 없으면 1). 주간 수급량 계산용, 주간 초기화 때 유지
  guardianFrontierFirst?: number;     // 가디언 프론티어 — 최초 완료 보상을 이미 받은 단계(없으면 0). 체크한 주가 끝나면 그 주 단계로 올라간다
  guardianFrontierPick?: 'gear' | 'acc'; // 가디언 프론티어 주간 보상의 재료 택1 (장비 재료 / 장신구 재료, 없으면 장비). 주간 초기화 때 유지
  excludeMoreGold?: boolean; // 전체 더보기 비용 골드 제외 (기본 true) - deprecated
  raidMoreGoldExclude?: RaidMoreGoldExclude; // 레이드별 더보기 비용 제외 설정
  raidGoldReceive?: RaidGoldReceive; // 레이드별 골드 수령 설정
  sandOfTimeLevel?: number; // 할의 모래시계 보상강화 레벨 (0~5, 기본 0=미설정)
  raidDifficultyOverride?: { [groupName: string]: string }; // 사용자가 톱니바퀴로 수동 선택한 난이도 (그룹명 → raid 풀네임)
  raidDifficultyRev?: number; // 난이도 수동 선택의 판 — RAID_DIFFICULTY_REV 와 같을 때만 raidDifficultyOverride 를 쓴다 (그 전에 저장된 선택은 버린다)
};

// 전체 주간 체크리스트
export type WeeklyChecklist = {
  [characterName: string]: CharacterWeeklyState;
};

// 동의 항목
export type ConsentItem = {
  agreed: boolean;
  agreedAt: any;  // Firestore Timestamp
};

// 동의 내역
export type UserConsents = {
  privacyPolicy: ConsentItem;      // 개인정보 처리방침
  emailCollection: ConsentItem;    // 이메일 수집
  profileCollection: ConsentItem;  // 프로필(사진) 수집
  characterData: ConsentItem;      // 캐릭터 데이터 수집
};

// 축복 켜짐 상태 — 주간 초기화와 무관하게 유지된다(끌 때까지). 아르케는 원정대 전체, 아제나는 캐릭터마다
export type BlessingState = {
  arke?: boolean;
  azena?: { [charName: string]: boolean };
};

// 원정대 데이터 (원정대 2, 3용)
export type ExpeditionData = {
  characters: Character[];
  allCharacters?: Character[];
  mainCharacter?: string;
  weeklyChecklist: WeeklyChecklist;
  commonContent?: CommonContentState;
  blessings?: BlessingState;
  weeklyGoldHistory?: WeeklyGoldRecord[];
  lastWeeklyReset?: string;
};

// 매수가 한 건 — 아이템 하나에 대한 내 평단
export type BuyOrder = {
  price: number;   // 개당 매수가 (G) — 시세와 같은 개당 기준
  qty?: number;    // 수량 (개수. 없으면 1)
  at?: string;     // 마지막 수정 시각 (ISO)
};

// 사용자 프로필
export type UserProfile = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  nickname?: string;
  // 동의 내역
  consents?: UserConsents;
  // 로스트아크 계정 정보 (원정대 1 - 기본)
  mainCharacter?: string;  // 대표 캐릭터 이름
  characters: Character[];  // 선택된 캐릭터 (최대 6개)
  allCharacters?: Character[];  // 전체 원정대 캐릭터 목록
  // 원정대 공통 컨텐츠
  commonContent?: CommonContentState;
  // 축복(아르케 · 아제나) 켜짐 상태
  blessings?: BlessingState;
  // 주간 체크리스트
  weeklyChecklist: WeeklyChecklist;
  lastWeeklyReset?: string;  // 마지막 주간 초기화 시간 (ISO string)
  // 주간 골드 기록 (차트용)
  weeklyGoldHistory?: WeeklyGoldRecord[];
  // 원정대 2, 3 (선택)
  expedition2?: ExpeditionData;
  expedition3?: ExpeditionData;
  // 숙제 활동 달력 백업 — 앱이 쓰는 압축 문자열. 웹은 2026-12-28 달력을 없애 읽지도 쓰지도 않는다
  appActivityLog?: string;
  // 시세 매수가 — 아이템 코드 → 내가 산 가격(개당). 홈 매수가 보드가 현재가와 비교해 손익을 낸다.
  // 게임 내부는 최저가로 체결되지만 우리 시세는 거래 평균가라 자동 채움 없이 직접 입력·수정한다.
  buyOrders?: Record<string, BuyOrder>;
  // UI 설정
  uiSettings?: {
    priceOrder?: string[];
    chartItems?: string[];
    theme?: 'light' | 'dark';
  };
  // 메타 정보
  createdAt?: any;
  lastLoginAt?: any;
};

// 레이드 그룹 카드 그림 — 단일 원본 테이블(RAID_CARD_IMAGES)을 그대로 쓴다.
// (여기 따로 적어 둔 경로가 2026-12-19 public 이미지 정리 때 옮겨진 파일을 가리켜 그림이 깨졌었다)
export const raidGroupImages: { [key: string]: string } = RAID_CARD_IMAGES;

// 레이드 그룹 줄임말 (사이드바 재료 표시 등)
export const raidGroupShortNames: { [key: string]: string } = {
  '지평의 성당': '성심당',
};

// 두 단어 이상인 레이드 그룹명 목록
const multiWordGroups = ['지평의 성당'];

// 레이드 그룹명 추출
export function getRaidGroupName(raidName: string): string {
  for (const group of multiWordGroups) {
    if (raidName.startsWith(group)) return group;
  }
  return raidName.split(' ')[0];
}

// 캐릭터 레벨에 맞는 레이드 필터링
export function getRaidsForLevel(itemLevel: number) {
  return raids.filter(raid => itemLevel >= raid.level);
}

// 특정 그룹의 모든 레이드 가져오기 (난이도 선택용)
export function getRaidsInGroup(groupName: string, itemLevel: number) {
  return raids
    .filter(raid => getRaidGroupName(raid.name) === groupName && itemLevel >= raid.level)
    .sort((a, b) => b.level - a.level);
}

// 빈 주간 체크리스트 생성
export function createEmptyWeeklyState(itemLevel: number): CharacterWeeklyState {
  const availableRaids = getRaidsForLevel(itemLevel);
  const raidState: RaidCheckState = {};

  availableRaids.forEach(raid => {
    raidState[raid.name] = new Array(raid.gates.length).fill(false);
  });

  return {
    raids: raidState,
    additionalGold: 0,
  };
}

// 이번 주 수요일 06:00 KST 시간 가져오기
export function getThisWeekWednesday6AM(): Date {
  const now = new Date();
  // KST 기준 현재 시간
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(now.getTime() + kstOffset);

  // 현재 KST 요일 (0=일, 3=수)
  const kstDay = kstNow.getUTCDay();

  // 이번 주 수요일까지 남은 일수 계산
  let daysToWednesday = 3 - kstDay;
  if (daysToWednesday < 0) {
    // 이미 수요일이 지났으면 이번 주 수요일은 과거
    daysToWednesday += 7;
  }

  // 이번 주 수요일 00:00 KST
  const wednesday = new Date(kstNow);
  wednesday.setUTCDate(wednesday.getUTCDate() + daysToWednesday);
  wednesday.setUTCHours(6, 0, 0, 0); // 06:00 KST (UTC 기준으로 설정했으므로)

  // 만약 오늘이 수요일이고 06시 이전이면, 지난 수요일이 아니라 오늘 06시
  // 만약 오늘이 수요일이고 06시 이후면, 오늘 06시가 이번 주 초기화 시점
  if (kstDay === 3) {
    const kstHour = kstNow.getUTCHours();
    if (kstHour >= 6) {
      // 오늘 수요일 06시가 초기화 시점
      wednesday.setUTCDate(kstNow.getUTCDate());
    } else {
      // 아직 06시 전이면 지난주 수요일이 마지막 초기화
      wednesday.setUTCDate(kstNow.getUTCDate() - 7);
    }
  } else if (daysToWednesday > 0) {
    // 아직 수요일이 안 왔으면, 지난주 수요일이 마지막 초기화
    wednesday.setUTCDate(wednesday.getUTCDate() - 7);
  }

  // UTC 시간으로 변환 (KST - 9시간)
  return new Date(wednesday.getTime() - kstOffset);
}

// 주간 초기화가 필요한지 체크
export function needsWeeklyReset(lastResetTime: string | undefined): boolean {
  const lastWednesday6AM = getThisWeekWednesday6AM();

  if (!lastResetTime) {
    // 한 번도 초기화된 적 없으면 초기화 필요
    return true;
  }

  const lastReset = new Date(lastResetTime);
  // 마지막 초기화가 이번 주 수요일 06시 이전이면 초기화 필요
  return lastReset < lastWednesday6AM;
}

// 주 라벨 생성 (예: "2월 1주차")
export function getWeekLabel(date: Date): string {
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstDate = new Date(date.getTime() + kstOffset);

  const month = kstDate.getUTCMonth() + 1;
  const day = kstDate.getUTCDate();

  // 해당 월의 몇 번째 주인지 계산 (1일 기준)
  const weekOfMonth = Math.ceil(day / 7);

  return `${month}월 ${weekOfMonth}주차`;
}

// 현재 주의 시작일 (수요일) 가져오기
export function getCurrentWeekStart(): string {
  const wednesday = getThisWeekWednesday6AM();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstDate = new Date(wednesday.getTime() + kstOffset);

  const year = kstDate.getUTCFullYear();
  const month = String(kstDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kstDate.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}


// 주간 체크리스트 초기화 (레이드 체크, 추가 골드만 - 캐릭터 정보 유지)
export function resetWeeklyChecklist(
  weeklyChecklist: WeeklyChecklist,
  characters: Character[],
): WeeklyChecklist {
  const newChecklist: WeeklyChecklist = {};

  characters.forEach(char => {
    const existingState = weeklyChecklist[char.name];
    // 레이드 체크 상태만 초기화 (레이드 난이도 설정은 유지)
    const raidState: RaidCheckState = {};

    if (existingState?.raids) {
      // 기존에 설정된 레이드들의 체크만 false로
      Object.keys(existingState.raids).forEach(raidName => {
        const raid = raids.find(r => r.name === raidName);
        if (raid) {
          raidState[raidName] = new Array(raid.gates.length).fill(false);
        }
      });
    } else {
      // 레이드 설정이 없으면 새로 생성
      const availableRaids = getRaidsForLevel(char.itemLevel);
      availableRaids.forEach(raid => {
        raidState[raid.name] = new Array(raid.gates.length).fill(false);
      });
    }

    newChecklist[char.name] = {
      raids: raidState,
      additionalGold: 0,  // 추가 골드 초기화
      paradise: false,    // 낙원 초기화
      sandOfTime: false,  // 모래시계 초기화
      chaosDungeon: { checks: new Array(7).fill(0) },
      guardianRaid: { checks: new Array(7).fill(0) },
      // 더보기 비용 설정은 유지
      raidMoreGoldExclude: existingState?.raidMoreGoldExclude || {},
      // 골드 수령 설정은 유지
      raidGoldReceive: existingState?.raidGoldReceive || {},
      // 모래시계 보상강화 레벨 유지
      sandOfTimeLevel: existingState?.sandOfTimeLevel || 0,
      // 가디언 프론티어 단계 · 재료 택1 유지 (지난 주에 고른 값에서 이어 간다)
      ...(existingState?.guardianFrontierStage ? { guardianFrontierStage: existingState.guardianFrontierStage } : {}),
      ...(existingState?.guardianFrontierPick ? { guardianFrontierPick: existingState.guardianFrontierPick } : {}),
      // 최초 완료 보상 — 지난 주에 프론티어를 체크했으면 그 단계까지는 받은 것으로 넘긴다 (다음 주에 또 더하지 않게)
      ...((): { guardianFrontierFirst?: number } => {
        const first = Math.max(
          existingState?.guardianFrontierFirst || 0,
          existingState?.guardianFrontier ? (existingState.guardianFrontierStage || 1) : 0,
        );
        return first > 0 ? { guardianFrontierFirst: first } : {};
      })(),
      // 난이도 수동 선택 유지 (앱 resetWeeklyChecklist와 동일)
      raidDifficultyOverride: existingState?.raidDifficultyOverride || {},
      ...(existingState?.raidDifficultyRev ? { raidDifficultyRev: existingState.raidDifficultyRev } : {}),
      // 모험가 의뢰 휴식 보너스 — 지난 주에 쓰고 남은 값을 넘긴다 (자동 충전 없음)
      questRest: carryQuestRest(
        existingState?.questRest,
        // 휴게 보너스는 하루 5회짜리 의뢰만 센다 (축복 추가분 제외)
        Array.from({ length: 7 }, (_, d) => Object.values(existingState?.questPicks?.[d] || {}).reduce((sum, n) => sum + (Number(n) || 0), 0)),
      ),
    };
  });

  return newChecklist;
}
