'use client';

import { questRestTimeline, QUEST_REST_MAX, QUEST_REST_STEP } from '@/lib/quest-rest';
import { useState, useEffect, useCallback, useRef, useMemo, Fragment } from 'react';
import { Container, Card, Button, Spinner, Alert, Modal } from 'react-bootstrap';
import { createPortal } from 'react-dom';
import NextImage from 'next/image';
import { AppleStoreBadge, GooglePlayBadge } from '@/components/StoreBadges';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/lib/app-download-config';
import { memo } from 'react';

// 작은 정적 아이콘용 (재화 아이콘 등 - 최적화 API 호출 생략)
const StaticIcon = memo(function StaticIcon({ src, alt, width, height, className, style }: { src: string; alt: string; width: number; height: number; className?: string; style?: React.CSSProperties }) {
  return <NextImage src={src} alt={alt} width={width} height={height} className={className} style={style} unoptimized loading="lazy" />;
});

// fill 모드 카드 이미지용 (레이드/가토/균열 카드 배경)
const CardBgImage = memo(function CardBgImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return <NextImage src={src} alt={alt} fill className={className} sizes="180px" loading="lazy" unoptimized />;
});

// 숙제 체크 전용 창 — 부트스트랩 Modal 을 쓰지 않는다. body 에 zoom 이 걸려 있어 부트스트랩 백드롭(100vw × 100vh)이
// 화면 일부만 덮었다. 여기서는 바탕(shade)을 fixed + inset 0 으로 깔아 배율과 상관없이 화면 전체를 덮는다.
function Sheet({ open, onClose, title, meta, wide, footer, children }: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  meta?: React.ReactNode;      // 제목 옆 작은 정보
  wide?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className={styles.sheetShade} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`${styles.sheet} ${wide ? styles.sheetWide : ''}`} role="dialog" aria-modal="true">
        <div className={styles.sheetHead}>
          <div className={styles.sheetTitle}>{title}</div>
          {meta && <div className={styles.sheetMeta}>{meta}</div>}
          <button type="button" className={styles.sheetClose} onClick={onClose} aria-label="닫기">×</button>
        </div>
        <div className={styles.sheetBody}>{children}</div>
        {footer && <div className={styles.sheetFoot}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// 하위 호환용 alias
const Image = NextImage;
import { useAuth } from '@/contexts/AuthContext';
import { refreshCharacter, updateCharacterImages } from '@/lib/user-service';
import NicknameModal from '@/components/auth/NicknameModal';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import { raids, upcomingRaids, getRaidNewLabel } from '@/data/raids';
import { raidClearRewards } from '@/data/raidClearRewards';
import { DEMO_CHARACTERS, DEMO_WEEKLY_CHECKLIST, DEMO_GOLD_HISTORY, DEMO_COMMON_CONTENT, DEMO_MAIN_CHARACTER } from '@/data/demoMypage';

// raids 배열을 Map으로 변환 (O(1) 조회용)
const raidMap = new Map(raids.map(r => [r.name, r]));

// 귀속 골드 시각 구분: gold.webp 이미지에 hue-rotate 필터 적용
const BOUND_GOLD_FILTER = 'hue-rotate(280deg) saturate(1.0)';
const BOUND_GOLD_TEXT = '#e879f9'; // fuchsia-400

// 캐릭터별 골드 split 계산: 더보기 비용은 귀속 골드에서 우선 차감 후 일반 골드에서 차감
// allBound: 골드 지정 6명 밖 캐릭터 — 클리어 골드 전부 귀속 (lib/gold-chars.ts)
function calcCharRaidGoldSplit(
  state: { raids: Record<string, boolean[]>; raidGoldReceive?: Record<string, boolean>; raidMoreGoldExclude?: Record<string, boolean> },
  allBound = false,
): { total: number; free: number; bound: number } {
  let total = 0;
  let bound = 0;
  Object.entries(state.raids).forEach(([raidName, gates]) => {
    const raid = raidMap.get(raidName);
    if (!raid) return;
    const receiveGold = state.raidGoldReceive?.[raidName] !== false;
    const buyMore = state.raidMoreGoldExclude?.[raidName] === true;
    let raidGold = 0;
    let raidBound = 0;
    let raidMoreCost = 0;
    gates.forEach((checked, i) => {
      if (!checked || !raid.gates[i]) return;
      if (receiveGold) {
        raidGold += raid.gates[i].gold;
        raidBound += allBound ? raid.gates[i].gold : raid.gates[i].boundGold;
      }
      if (buyMore) {
        raidMoreCost += raid.gates[i].moreGold;
      }
    });
    const baseFree = raidGold - raidBound;
    const boundDeduct = Math.min(raidBound, raidMoreCost);
    const finalBound = raidBound - boundDeduct;
    const finalFree = baseFree - (raidMoreCost - boundDeduct);
    total += finalFree + finalBound;
    bound += finalBound;
  });
  return { total, free: total - bound, bound };
}

import { raidRewards, MATERIAL_IDS } from '@/data/raidRewards';
import {
  Character,
  WeeklyChecklist,
  WeeklyGoldRecord,
  CommonContentState,
  getRaidGroupName,
  raidGroupImages,
  createEmptyWeeklyState,
  needsWeeklyReset,
  resetWeeklyChecklist,
  getWeekLabel,
  getCurrentWeekStart,
  getThisWeekWednesday6AM,
  RAID_DIFFICULTY_REV, raidDifficultyPicks,
} from '@/types/user';
// 콘텐츠 수치·라벨은 전부 단일 원본 테이블(data/rewardTable.ts) 파생을 쓴다
import {
  getRaidDifficultyLabel,
  EXPEDITION_CONTENTS, QUEST_LABEL, FRONTIER_LABEL, FRONTIER_IMAGE, COMPASS_LABEL, COMPASS_IMAGE,
  QUEST_REWARDS, QUEST_DAILY, questPickTotal, rewardGradeOf, calcQuestSupply,
  questNormalCounts, QUEST_DAILY_MAX,
} from '@/lib/weekly-rewards';
import { getCompassRewards, compassSupply, compassPickKey, COMPASS_PICK_MAX } from '@/lib/blessing-value';
import {
  FRONTIER_STAGE_MAX, FRONTIER_PICKS, WORLD_BOSS_RANKS, frontierWeeklySupply, frontierFirstSupply, worldBossSupply,
  type FrontierPick,
} from '@/data/part2-weekly-rewards';
import dynamic from 'next/dynamic';
const WeeklyGoldChart = dynamic(() => import('@/components/WeeklyGoldChart'), { ssr: false });
import styles from './mypage.module.css';
import { getGoldCharNames, GOLD_CHAR_MAX } from '@/lib/gold-chars';
import { GOLD_RAID_LIMIT } from '@/lib/gold-projection';

// 원정대 등록 시 자동 선택 수 · 카드 기본 노출 수 (더 있으면 더보기)
const AUTO_SELECT_COUNT = 10;
const CARD_SHOW_COUNT = 10;

// 2부부터 레이드는 3종이고 입장 기준이 전투력이다(data/rewardTable.ts 의 power).
// 카드에는 캐릭터와 무관하게 3종 · 전 난이도를 다 열어 둔다 — 전투력이 돼도 낮은 난이도를 가는 경우가 있어 고르는 건 사용자 몫.
// 전투력은 아무것도 안 골랐을 때 처음 잡히는 기본 난이도에만 쓴다.

// 그룹의 전체 난이도 — 입장 전투력 높은 순
function getAllDifficulties(groupName: string) {
  return raids
    .filter(raid => getRaidGroupName(raid.name) === groupName)
    .sort((a, b) => b.power - a.power);
}

// 기본 난이도 — 전투력으로 갈 수 있는 가장 높은 난이도. 전투력을 아직 못 받은 캐릭터는 아이템 레벨로 고르고,
// 어느 난이도도 안 되면 가장 낮은 난이도를 보여 준다
function getDefaultDifficulty(groupName: string, char: { itemLevel: number; combatPower?: number }) {
  const diffs = getAllDifficulties(groupName);
  const power = char.combatPower;
  const open = power != null ? diffs.filter(d => power >= d.power) : diffs.filter(d => char.itemLevel >= d.level);
  return open[0] || diffs[diffs.length - 1];
}

// 카드 레이드 편집 모달용 전체 그룹 목록 (데이터 순서 = 높은 레벨 순)
type RaidDef = (typeof raids)[number];
const RAID_EDIT_GROUPS: { group: string; entries: RaidDef[] }[] = (() => {
  const m = new Map<string, RaidDef[]>();
  raids.forEach(r => {
    const g = getRaidGroupName(r.name);
    if (!m.has(g)) m.set(g, []);
    m.get(g)!.push(r);
  });
  return Array.from(m.entries()).map(([group, entries]) => ({
    group,
    entries: [...entries].sort((a, b) => b.power - a.power),
  }));
})();

// 카드에 까는 레이드 그룹 — 캐릭터와 무관하게 전부
const ALL_RAID_GROUPS = RAID_EDIT_GROUPS.map(g => g.group);

// 2부 이전 2줄 카드 id — 저장된 카드 구성에 남아 있으면 그 구성은 쓰지 않는다
const LEGACY_ROW2_IDS = new Set(['chaos', 'guardian', 'sand']);

// 출시 예정(비활성) 레이드 그룹 — 레이드 목록에 비활성 카드로만 노출 (골드/코어 계산 제외)
const UPCOMING_RAID_GROUPS = Array.from(
  upcomingRaids.reduce((m, r) => {
    const g = getRaidGroupName(r.name);
    if (!m.has(g)) m.set(g, { label: r.releaseLabel, image: r.image });
    return m;
  }, new Map<string, { label: string; image: string }>())
).map(([group, info]) => ({ group, label: info.label, image: info.image }));

// 축복 그림 (2026-12-26 받은 원본을 176px 로 줄임)
const ARKE_IMAGE = '/content/blessing-arke.webp';
const AZENA_IMAGE = '/content/blessing-azena.webp';

// JS dayOfWeek → 주간 인덱스 (수=0 ~ 화=6)
const WEEKLY_DAY_MAP: Record<number, number> = { 3: 0, 4: 1, 5: 2, 6: 3, 0: 4, 1: 5, 2: 6 };
// 주간 인덱스 순서의 요일 이름 (수요일 06시 초기화 기준 한 주)
const WEEK_DAY_NAMES = ['수', '목', '금', '토', '일', '월', '화'];

// KST 06:00 기준 현재 게임 요일 (JS getDay 기준 0=일 ~ 6=토). 06시 이전은 전날로 취급.
// SSR HTML 이 날짜와 무관해야 페이지를 CDN 캐시할 수 있으므로,
// 렌더에서 직접 부르지 말고 마운트 후 상태(gameDayOfWeek)를 통해서만 쓴다.
function getGameDayOfWeek(): number {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kst = new Date(now.getTime() + kstOffset);
  let gameDay = kst.getUTCDay(); // 0=일 ~ 6=토
  if (kst.getUTCHours() < 6) {
    gameDay = (gameDay + 6) % 7;
  }
  return gameDay;
}

// 현재 휴식게이지 계산 (지나간 미체크 날 +10 자동 누적)

// KST 기준 현재 주 시작일(수요일 06시 기준) 및 요일 구하기
function getKSTWeekInfo() {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kst = new Date(now.getTime() + kstOffset);
  const dayOfWeek = kst.getUTCDay();
  return { weekStart: getCurrentWeekStart(), dayOfWeek };
}

export default function MyPage() {
  const { user, userProfile, loading, refreshUserProfile, signInWithGoogle, signInWithApple } = useAuth();

  // 데모 모드 (비로그인 시)
  const isDemo = !user && !loading;

  // 원정대 탭 (1, 2, 3)
  const [activeExpedition, setActiveExpedition] = useState<1 | 2 | 3>(1);

  // 상태 - 초기값을 DEMO 로 두어 SSR HTML 에 본문 콘텐츠가 박히도록 함 (SEO).
  // 로그인 사용자는 onAuthStateChanged 후 loadExpeditionData 가 실제 데이터로 덮어씀.
  const [characters, setCharacters] = useState<Character[]>(DEMO_CHARACTERS);
  // 골드 획득 캐릭터 (최대 6) — 나머지는 레이드 골드 전부 귀속
  const goldCharNames = useMemo(() => getGoldCharNames(characters), [characters]);
  const [weeklyChecklist, setWeeklyChecklist] = useState<WeeklyChecklist>(DEMO_WEEKLY_CHECKLIST);
  const [weeklyGoldHistory, setWeeklyGoldHistory] = useState<WeeklyGoldRecord[]>(DEMO_GOLD_HISTORY);
  const [commonContent, setCommonContent] = useState<CommonContentState>(DEMO_COMMON_CONTENT);

  // 게임 요일 (KST 06시 경계) — SSR/캐시 HTML 은 null 로 날짜 무관하게 렌더되고,
  // 마운트 후 채워지면 오늘 배지·공통 컨텐츠 활성화가 붙는다.
  const [gameDayOfWeek, setGameDayOfWeek] = useState<number | null>(null);
  useEffect(() => { setGameDayOfWeek(getGameDayOfWeek()); }, []);

  // 데모 로그인 유도 모달
  const [demoLoginPrompt, setDemoLoginPrompt] = useState(false);
  // 모험가 의뢰 보상 선택창을 연 캐릭터 이름
  const [showAllCharacters, setShowAllCharacters] = useState(false);
  // 모바일 — 휴게 보너스 칸(물약 그림)을 눌러 − + 조절 창을 연 캐릭터 이름
  const [restOpenChar, setRestOpenChar] = useState<string | null>(null);
  // 황금 나침반 보상 고르기 창 — 어느 캐릭터 카드의 어느 보상(캐릭터 / 원정대)인지
  const [compassOpen, setCompassOpen] = useState<{ charName: string; part: 'character' | 'roster' } | null>(null);
  // 모바일 — 오늘 받은 의뢰 보상의 순서(캐릭터별). 오늘 요일 칸을 누르면 마지막에 받은 것부터 취소한다(화면을 떠나면 잊는다)
  const questPickOrderRef = useRef<Record<string, string[]>>({});
  // 모험가 의뢰 — 캐릭터마다 보고 있는 요일(0 = 수). 없으면 오늘. 지난 요일을 누르면 그날 받은 보상이 나오고, 뒤늦게 그날 것으로 넣을 수 있다
  const [questDaySel, setQuestDaySel] = useState<Record<string, number>>({});
  const [hasChanges, setHasChanges] = useState(false);
  // 축복 상태를 DB(프로필)에서 이미 받아 왔는지 — 받아 왔으면 기기 저장값으로 덮지 않는다
  const blessingsFromDbRef = useRef(false);
  // 프로필 로드 이펙트가 미저장 변경을 덮어쓰지 않도록 하는 최신값 참조 (deps 추가 없이 읽음)
  const hasChangesRef = useRef(false);
  hasChangesRef.current = hasChanges;
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loadingImages, setLoadingImages] = useState(false);
  const imageLoadAttempted = useRef(false);
  // 주간 초기화를 이미 수행한 원정대 (세션 내). 리셋 후 userProfile(컨텍스트)의
  // lastWeeklyReset이 갱신되지 않아 탭을 오가면 같은 리셋이 다시 돌면서
  // 중복 쓰기 + 저장 전 체크 유실이 발생하는 것을 막는다.
  const weeklyResetApplied = useRef<Set<number>>(new Set());
  // 현재 활성 원정대의 마지막 리셋 시각 (visibilitychange 재검사용)
  const lastResetRef = useRef<string | undefined>(undefined);

  // 원정대 이미지 줄 → 누르면 해당 캐릭터 카드 위치로 스크롤 (앱 scrollToChar와 동일)
  const charCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollToChar = (name: string) => {
    const el = charCardRefs.current[name];
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 76;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  // 캐릭터 등록 모달 (2단계)
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerStep, setRegisterStep] = useState<1 | 2>(1);
  const [registerName, setRegisterName] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [allSiblings, setAllSiblings] = useState<Character[]>([]);
  const [selectedCharNames, setSelectedCharNames] = useState<Set<string>>(new Set());
  const [selectedCharOrder, setSelectedCharOrder] = useState<string[]>([]); // 선택 순서
  const [selectedRepChar, setSelectedRepChar] = useState<string>(''); // 대표 캐릭터
  const [selectedGoldNames, setSelectedGoldNames] = useState<Set<string>>(new Set()); // 골드 획득 캐릭터 (최대 6)
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  // 원정대 편집 모달
  const [showEditModal, setShowEditModal] = useState(false);

  // 갱신 중인 캐릭터
  const [refreshingChar, setRefreshingChar] = useState<string | null>(null);

  // 캐릭터별 마지막 갱신 시간 (5분 제한용)
  const [lastRefreshTime, setLastRefreshTime] = useState<Record<string, number>>({});

  // 레이드 확장 패널 열린 캐릭터
  const [, setExpandedRaidChar] = useState<string | null>(null);



  // 레이드 스크롤 인덱스 (캐릭터별)
  const [raidScrollIndex, setRaidScrollIndex] = useState<Record<string, number>>({});

  // 난이도 설정 열린 레이드 (캐릭터명-그룹명)
  const [difficultyOpenKey, setDifficultyOpenKey] = useState<string | null>(null);

  // 캐릭터별 카드 레이드 구성 (표시 레이드·난이도·순서) — 기기 저장(localStorage), DB 미저장
  // 첫 렌더는 서버와 같은 빈 값으로 그리고, 마운트 뒤에 저장값을 읽는다.
  // (초기값에서 바로 localStorage 를 읽으면 서버 HTML(기본 난이도)과 첫 클라이언트 렌더(저장 난이도)가 달라 hydration 오류)
  const [cardRaidConfig, setCardRaidConfig] = useState<Record<string, string[]>>({});
  // 캐릭터별 2줄(일일·주간) 구성 — 동일하게 기기 저장
  const [cardRow2Config, setCardRow2Config] = useState<Record<string, string[]>>({});
  useEffect(() => {
    try {
      // 2026-12-28 — 기본 난이도 규칙이 바뀌어 예전 키(mypage-cardRaids)에 저장된 난이도는 버린다
      localStorage.removeItem('mypage-cardRaids');
      const raids = localStorage.getItem('mypage-cardRaids-v2');
      if (raids) setCardRaidConfig(JSON.parse(raids));
      const row2 = localStorage.getItem('mypage-cardRow2');
      if (row2) setCardRow2Config(JSON.parse(row2));
    } catch {}
  }, []);
  const [raidEditChar, setRaidEditChar] = useState<Character | null>(null);
  const [raidEditList, setRaidEditList] = useState<string[]>([]);
  const [row2EditList, setRow2EditList] = useState<string[]>([]);

  const persistCardRaidConfig = (charName: string, raidNames: string[] | null) => {
    setCardRaidConfig(prev => {
      const next = { ...prev };
      if (raidNames === null) delete next[charName];
      else next[charName] = raidNames;
      try { localStorage.setItem('mypage-cardRaids-v2', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const persistCardRow2Config = (charName: string, ids: string[] | null) => {
    setCardRow2Config(prev => {
      const next = { ...prev };
      if (ids === null) delete next[charName];
      else next[charName] = ids;
      try { localStorage.setItem('mypage-cardRow2', JSON.stringify(next)); } catch {}
      return next;
    });
  };

  // 캐릭터의 2줄 구성 가능 항목 — 카드 row2Cards 구성 규칙과 동일해야 한다
  // 모험 섬 · 월드 보스는 원정대 공통이라 대표 캐릭터 카드에만 있다
  const getRow2Defs = (char: Character): { id: string; label: string }[] => {
    const isRep = char.name === representativeChar;
    const [island, worldBoss] = EXPEDITION_CONTENTS;
    const defs: { id: string; label: string }[] = [{ id: 'quest', label: QUEST_LABEL }];
    if (isRep) defs.push({ id: `common-${island.name}`, label: island.name });
    if (isRep) defs.push({ id: `common-${worldBoss.name}`, label: worldBoss.name });
    defs.push({ id: 'frontier', label: FRONTIER_LABEL });
    defs.push({ id: 'compass', label: COMPASS_LABEL });
    defs.push({ id: 'paradise', label: '낙원' });
    return defs;
  };

  // 자동 구성 (카드 기본 노출 규칙과 동일: 체크된 난이도 > 톱니 선택 > 전투력 기본 난이도)
  const buildAutoRaidList = (char: Character): string[] => {
    const charState = weeklyChecklist[char.name];
    return ALL_RAID_GROUPS
      .map(g => {
        const diffs = getAllDifficulties(g);
        const checked = diffs.find(d => charState?.raids?.[d.name]?.some(v => v));
        const overrideName = raidDifficultyPicks(charState)[g];
        const chosen = checked || diffs.find(d => d.name === overrideName) || getDefaultDifficulty(g, char);
        return chosen?.name || '';
      })
      .filter(Boolean);
  };

  const openRaidEditor = (char: Character) => {
    const existing = cardRaidConfig[char.name]?.filter(n => raidMap.has(n));
    setRaidEditList(existing?.length ? existing : buildAutoRaidList(char));
    const availableRow2 = getRow2Defs(char).map(d => d.id);
    const existingRow2 = cardRow2Config[char.name]?.filter(id => availableRow2.includes(id));
    setRow2EditList(existingRow2?.length ? existingRow2 : availableRow2);
    setRaidEditChar(char);
  };

  // 편집 변경은 즉시 저장·카드 반영
  const applyRaidEditList = (charName: string, next: string[]) => {
    setRaidEditList(next);
    persistCardRaidConfig(charName, next);
  };

  const applyRow2EditList = (charName: string, next: string[]) => {
    setRow2EditList(next);
    persistCardRow2Config(charName, next);
  };

  // 일일 컨텐츠 휴게 설정 열림 (charName-field)
  // 데스크톱 여부 (레이드 표시 개수 분기)
  // 대표 캐릭터 이름
  const representativeChar = useMemo(() => {
    if (isDemo) return DEMO_MAIN_CHARACTER;
    if (activeExpedition === 1) return userProfile?.mainCharacter || characters[0]?.name || '';
    const expKey = activeExpedition === 2 ? 'expedition2' : 'expedition3';
    return (userProfile as any)?.[expKey]?.mainCharacter || characters[0]?.name || '';
  }, [isDemo, userProfile, activeExpedition, characters]);

  const [isDesktop, setIsDesktop] = useState(true);
  const [row2ScrollIndex, setRow2ScrollIndex] = useState<Record<string, number>>({});
  // 모바일 "주간 수급량" 상세 펼침 상태 — 앱과 동일하게 기본 접힘, 캐릭터별 토글
  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth > 900);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);


  // 원정대별 데이터 추출 헬퍼
  const getExpeditionData = useCallback((profile: typeof userProfile, expIdx: 1 | 2 | 3) => {
    if (!profile) return { chars: [], checklist: {}, goldHistory: [], saved: undefined, blessings: undefined, allChars: [], lastReset: undefined };
    if (expIdx === 1) {
      return {
        chars: profile.characters || [],
        checklist: profile.weeklyChecklist || {},
        goldHistory: profile.weeklyGoldHistory || [],
        saved: profile.commonContent,
        blessings: profile.blessings,
        allChars: profile.allCharacters || [],
        lastReset: profile.lastWeeklyReset,
      };
    }
    const expKey = expIdx === 2 ? 'expedition2' : 'expedition3';
    const exp = profile[expKey];
    if (!exp) return { chars: [], checklist: {}, goldHistory: [], saved: undefined, blessings: undefined, allChars: [], lastReset: undefined };
    return {
      chars: exp.characters || [],
      checklist: exp.weeklyChecklist || {},
      goldHistory: exp.weeklyGoldHistory || [],
      saved: exp.commonContent,
      blessings: exp.blessings,
      allChars: exp.allCharacters || [],
      lastReset: exp.lastWeeklyReset,
    };
  }, []);

  // 원정대 데이터 로드 함수
  const loadExpeditionData = useCallback((profile: typeof userProfile, expIdx: 1 | 2 | 3) => {
    const { chars, checklist, goldHistory, saved, blessings, allChars } = getExpeditionData(profile, expIdx);
    // 축복(아르케 · 아제나) — DB 에 저장된 값이 있으면 그걸 쓴다. 없으면(저장한 적 없는 계정) 이 기기에 남은 값을 그대로 둔다
    if (blessings) {
      blessingsFromDbRef.current = true;
      setArkeOn(!!blessings.arke);
      setAzenaOn(blessings.azena || {});
    }

    // characters 중복 제거 (이름 기준, 높은 레벨 유지)
    const charMap = new Map<string, typeof chars[0]>();
    chars.forEach(c => {
      const ex = charMap.get(c.name);
      if (!ex || c.itemLevel > ex.itemLevel) charMap.set(c.name, c);
    });
    const cleanChars = Array.from(charMap.values());
    setCharacters(cleanChars);
    setWeeklyChecklist(checklist);
    setWeeklyGoldHistory(goldHistory);

    // DB에 중복이 있었으면 자동 정리 저장
    if (cleanChars.length < chars.length && profile) {
      (async () => {
        try {
          const { doc, updateDoc } = await import('firebase/firestore');
          const { db } = await import('@/lib/firebase-firestore');
          const uid = (profile as any).uid;
          if (!uid) return;
          const userRef = doc(db, 'users', uid);
          const prefix = expIdx === 1 ? '' : expIdx === 2 ? 'expedition2.' : 'expedition3.';
          await updateDoc(userRef, { [`${prefix}characters`]: cleanChars });
        } catch { /* 실패해도 무시 - 다음 저장 시 정리됨 */ }
      })();
    }

    // 공통 컨텐츠 로드 (주간 초기화 - 수요일 06시 기준)
    const { weekStart } = getKSTWeekInfo();
    if (saved && saved.date === weekStart) {
      setCommonContent(saved);
    } else {
      setCommonContent({ date: weekStart, checks: {} });
    }

    // 전체 원정대 목록도 로드 (이름 기준 중복 제거 + DB 자동 정리)
    if (allChars.length > 0) {
      const bestByName = new Map<string, typeof allChars[0]>();
      allChars.forEach(c => {
        const existing = bestByName.get(c.name);
        if (!existing || c.itemLevel > existing.itemLevel) bestByName.set(c.name, c);
      });
      const cleanAll = Array.from(bestByName.values());
      setAllSiblings(cleanAll);
      if (cleanAll.length < allChars.length && userProfile) {
        (async () => {
          try {
            const { doc, updateDoc } = await import('firebase/firestore');
            const { db } = await import('@/lib/firebase-firestore');
            const uid = userProfile.uid;
            if (!uid) return;
            const userRef = doc(db, 'users', uid);
            const prefix = activeExpedition === 1 ? '' : activeExpedition === 2 ? 'expedition2.' : 'expedition3.';
            await updateDoc(userRef, { [`${prefix}allCharacters`]: cleanAll });
          } catch { /* 다음 저장 시 정리됨 */ }
        })();
      }
    } else {
      setAllSiblings([]);
    }
  }, [getExpeditionData]);

  // 원정대 탭 전환
  const switchExpedition = useCallback((expIdx: 1 | 2 | 3) => {
    if (expIdx === activeExpedition) return;
    if (hasChanges) {
      const confirmed = window.confirm('저장하지 않은 변경사항이 있습니다. 탭을 전환하시겠습니까?');
      if (!confirmed) return;
    }
    setActiveExpedition(expIdx);
    setHasChanges(false);
    setExpandedRaidChar(null);
    setDifficultyOpenKey(null);
    setShowAllCharacters(false);
    imageLoadAttempted.current = false;
    loadExpeditionData(userProfile, expIdx);
  }, [activeExpedition, hasChanges, userProfile, loadExpeditionData]);

  // Firestore 필드 prefix (원정대별)
  const getFirestorePrefix = useCallback((expIdx: 1 | 2 | 3) => {
    if (expIdx === 1) return '';
    return expIdx === 2 ? 'expedition2.' : 'expedition3.';
  }, []);

  // 프로필 데이터 로드 + 주간 초기화 체크
  useEffect(() => {
    if (!userProfile || !user) return;
    // 미저장 변경이 있으면 프로필 재로드로 로컬 상태를 덮어쓰지 않는다 —
    // 이미지 갱신 등 백그라운드 refreshUserProfile()이 편집 중인 체크를 되돌리고,
    // 그 상태로 저장하면 되돌아간 데이터가 DB에 기록되는 유실을 막는다.
    // (주간 초기화 검사도 함께 미뤄지며, 저장 → 프로필 새로고침 때 다시 수행된다)
    if (hasChangesRef.current) return;

    const { chars, checklist, goldHistory, saved, blessings, allChars, lastReset } = getExpeditionData(userProfile, activeExpedition);
    if (blessings) {
      blessingsFromDbRef.current = true;
      setArkeOn(!!blessings.arke);
      setAzenaOn(blessings.azena || {});
    }

    setCharacters(chars);
    setWeeklyChecklist(checklist);
    setWeeklyGoldHistory(goldHistory);

    // 공통 컨텐츠 로드 (주간 초기화 - 수요일 06시 기준)
    const { weekStart } = getKSTWeekInfo();
    if (saved && saved.date === weekStart) {
      setCommonContent(saved);
    } else {
      setCommonContent({ date: weekStart, checks: {} });
    }

    // 전체 원정대 목록도 로드 (이름 기준 중복 제거 + DB 자동 정리)
    if (allChars.length > 0) {
      const bestByName = new Map<string, typeof allChars[0]>();
      allChars.forEach(c => {
        const existing = bestByName.get(c.name);
        if (!existing || c.itemLevel > existing.itemLevel) bestByName.set(c.name, c);
      });
      const cleanAll = Array.from(bestByName.values());
      setAllSiblings(cleanAll);
      if (cleanAll.length < allChars.length && userProfile) {
        (async () => {
          try {
            const { doc, updateDoc } = await import('firebase/firestore');
            const { db } = await import('@/lib/firebase-firestore');
            const uid = userProfile.uid;
            if (!uid) return;
            const userRef = doc(db, 'users', uid);
            const prefix = activeExpedition === 1 ? '' : activeExpedition === 2 ? 'expedition2.' : 'expedition3.';
            await updateDoc(userRef, { [`${prefix}allCharacters`]: cleanAll });
          } catch { /* 다음 저장 시 정리됨 */ }
        })();
      }
    } else {
      setAllSiblings([]);
    }

    // visibilitychange 재검사용 최신값
    lastResetRef.current = lastReset;

    // 주간 초기화 체크 (수요일 06:00 KST) - 현재 활성 원정대만.
    // 스냅샷·주차 키·보관량은 앱 applyWeeklyReset(WeeklyScreen.tsx)과 동일 규칙 — 웹·앱이 같은 기록을 만든다.
    if (chars.length > 0 && needsWeeklyReset(lastReset) && !weeklyResetApplied.current.has(activeExpedition)) {
      weeklyResetApplied.current.add(activeExpedition);
      console.log(`[주간 초기화] 원정대${activeExpedition} 수요일 06시 지남, 체크리스트 초기화 시작`);

      // 1. 리셋 직전 골드 스냅샷 — 레이드(유통/귀속 분리) + 추가 골드
      let raidGold = 0;
      let additionalGold = 0;
      let freeGold = 0;
      let boundGold = 0;
      const resetGoldNames = getGoldCharNames(chars);
      chars.forEach(char => {
        const cs = checklist[char.name];
        if (!cs) return;
        const split = calcCharRaidGoldSplit(cs, !resetGoldNames.has(char.name));
        raidGold += split.total;
        freeGold += split.free;
        boundGold += split.bound;
        additionalGold += cs.additionalGold || 0;
        // 모험가 의뢰로 받은 귀속 골드도 그 주 기록에 들어간다 (카드 주간 수급량과 같은 값)
        const questGold = calcQuestSupply(cs.questPicks, rewardGradeOf(char.combatPower)).gold;
        raidGold += questGold;
        boundGold += questGold;
        // 가디언 프론티어 최초 완료 보상의 귀속 골드
        const firstGold = frontierFirstSupply(cs).gold;
        raidGold += firstGold;
        boundGold += firstGold;
        // 황금 나침반 캐릭터 보상에서 고른 귀속 골드
        const compassGold = compassSupply('character', rewardGradeOf(char.combatPower), cs.compassPicks).gold;
        raidGold += compassGold;
        boundGold += compassGold;
      });

      // 2. 골드 기록 정돈 (형식 검증 + 중복 제거 + 정렬) 후 지난 주 스냅샷 append
      const byWeek = new Map<string, WeeklyGoldRecord>();
      goldHistory.forEach(h => {
        if (h && typeof h.weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.weekStart)) byWeek.set(h.weekStart, h);
      });
      const updatedHistory = Array.from(byWeek.values()).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
      if (lastReset && raidGold + additionalGold > 0) {
        const prevWednesday = new Date(getThisWeekWednesday6AM().getTime() - 7 * 24 * 60 * 60 * 1000);
        const kst = new Date(prevWednesday.getTime() + 9 * 60 * 60 * 1000);
        const lastWeekStart = `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(2, '0')}-${String(kst.getUTCDate()).padStart(2, '0')}`;
        if (!updatedHistory.some(h => h.weekStart === lastWeekStart)) {
          const newGoldRecord: WeeklyGoldRecord = {
            weekStart: lastWeekStart,
            weekLabel: getWeekLabel(prevWednesday),
            totalGold: raidGold + additionalGold,
            raidGold,
            additionalGold,
            characterCount: chars.length,
            freeGold: freeGold + additionalGold, // 추가 골드는 유통으로 합산
            boundGold,
          };
          updatedHistory.push(newGoldRecord);
          console.log('[주간 골드 저장]', newGoldRecord);
          while (updatedHistory.length > 120) updatedHistory.shift(); // 월/년/전체 차트용 약 2년 보관
        }
      }

      // 3. 초기화 (더보기/골드수령/모래시계레벨/난이도 설정은 유지 — resetWeeklyChecklist)
      const resetChecklist = resetWeeklyChecklist(checklist, chars);
      const resetCommon: CommonContentState = { date: getCurrentWeekStart(), checks: {} };
      const now = new Date().toISOString();

      // Firestore 업데이트
      const prefix = getFirestorePrefix(activeExpedition);
      (async () => {
        try {
          const { doc, updateDoc } = await import('firebase/firestore');
          const { db } = await import('@/lib/firebase-firestore');
          const userRef = doc(db, 'users', user.uid);

          await updateDoc(userRef, {
            [`${prefix}weeklyChecklist`]: resetChecklist,
            [`${prefix}weeklyGoldHistory`]: updatedHistory,
            [`${prefix}commonContent`]: resetCommon,
            [`${prefix}lastWeeklyReset`]: now,
          });

          setWeeklyChecklist(resetChecklist);
          setWeeklyGoldHistory(updatedHistory);
          setCommonContent(resetCommon);
          lastResetRef.current = now;
          console.log(`[주간 초기화] 원정대${activeExpedition} 완료`);
          // 컨텍스트 userProfile의 lastWeeklyReset을 최신화 — 이게 낡은 채 남으면
          // 페이지 리마운트 시(ref 초기화) 같은 리셋이 또 돌아 골드 기록이 중복 저장된다
          refreshUserProfile();
        } catch (error) {
          console.error('[주간 초기화] 실패:', error);
          // 저장 실패 시 가드 해제 — 다음 로드/탭 전환에서 재시도
          weeklyResetApplied.current.delete(activeExpedition);
        }
      })();
    }
  }, [userProfile, user, activeExpedition, getExpeditionData, getFirestorePrefix]);

  // 마이페이지 진입 시 프로필 1회 재조회 — SPA 이동으로 AuthContext 프로필이 낡아 있거나
  // 앱(같은 계정)에서 저장한 변경이 있을 수 있다. 미저장 변경 보호는 위 로드 이펙트 가드가 담당.
  const profileRefetchedRef = useRef(false);
  useEffect(() => {
    if (!user || profileRefetchedRef.current) return;
    profileRefetchedRef.current = true;
    // refreshUserProfile은 AuthProvider 렌더마다 재생성되므로 deps에 넣으면 무한 재조회가 된다
    refreshUserProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // 탭이 다시 활성화될 때 주간 초기화 재검사 — 페이지를 켜둔 채 수요일 06시를 넘긴 경우
  // (앱의 AppState 포그라운드 리스너와 동일한 역할)
  useEffect(() => {
    if (isDemo || !user) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!needsWeeklyReset(lastResetRef.current)) return;
      weeklyResetApplied.current.delete(activeExpedition);
      refreshUserProfile(); // 프로필 재로드 → 위 주간 초기화 이펙트가 다시 실행됨
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isDemo, user, activeExpedition, refreshUserProfile]);

  // 데모 모드 데이터 초기화
  const demoInitialized = useRef(false);
  useEffect(() => {
    if (isDemo && !demoInitialized.current) {
      demoInitialized.current = true;
      setCharacters(DEMO_CHARACTERS);
      setWeeklyChecklist(DEMO_WEEKLY_CHECKLIST);
      setWeeklyGoldHistory(DEMO_GOLD_HISTORY);
      setCommonContent(DEMO_COMMON_CONTENT);
    }
    if (!isDemo) {
      demoInitialized.current = false;
    }
  }, [isDemo]);

  // 이미지 없는 캐릭터들의 이미지 로드
  useEffect(() => {
    if (!user || !userProfile || imageLoadAttempted.current) return;

    const { chars } = getExpeditionData(userProfile, activeExpedition);
    // 이미지나 전투력이 비어 있는 캐릭터 — 전투력은 2부 이전에 등록한 캐릭터에 없어서 여기서 한 번 채운다
    const charsWithoutImage = chars.filter(c => !c.imageUrl || c.combatPower == null);

    if (charsWithoutImage.length === 0) return;

    imageLoadAttempted.current = true;
    // 이미지 로딩 안내는 이미지가 없는 캐릭터가 있을 때만
    if (chars.some(c => !c.imageUrl)) setLoadingImages(true);

    // 메모리의 userProfile을 넘겨 같은 문서 재조회를 생략하고,
    // 실제로 이미지가 갱신된 경우에만 프로필을 다시 읽는다
    updateCharacterImages(user.uid, charsWithoutImage.map(c => c.name), activeExpedition, userProfile)
      .then(result => {
        if (result.success && result.updated) {
          refreshUserProfile();
        }
      })
      .finally(() => {
        setLoadingImages(false);
      });
  }, [user, userProfile, refreshUserProfile, activeExpedition, getExpeditionData]);

  // 로그인 체크 - 로그인 프롬프트를 표시하므로 리다이렉트 불필요

  // 창 닫을 때 변경사항 경고 (데모 모드 제외)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasChanges && !isDemo) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasChanges, isDemo]);

  // 원정대 검색 (1단계)
  const handleSearchSiblings = async () => {
    if (!registerName.trim()) return;

    setIsSearching(true);
    setRegisterError(null);

    try {
      // 등록 조회는 명시적 액션 — refresh=1로 라우트가 캐시 없이 최신을 반환
      const response = await fetch(`/api/lostark?characterName=${encodeURIComponent(registerName.trim())}&refresh=1`);

      if (!response.ok) {
        if (response.status === 404) {
          setRegisterError('캐릭터를 찾을 수 없습니다.');
        } else {
          setRegisterError('캐릭터 정보를 가져오는데 실패했습니다.');
        }
        setIsSearching(false);
        return;
      }

      const data = await response.json();
      const siblings = data.siblings;

      if (!siblings || !Array.isArray(siblings) || siblings.length === 0) {
        setRegisterError('캐릭터 정보를 찾을 수 없습니다.');
        setIsSearching(false);
        return;
      }

      // 캐릭터 목록 생성
      const chars: Character[] = siblings.map((char: any) => ({
        name: char.CharacterName || '',
        server: char.ServerName || '',
        class: char.CharacterClassName || '',
        itemLevel: parseFloat(char.ItemAvgLevel?.replace(/,/g, '') || '0'),
        combatLevel: char.CharacterLevel || 0,
        imageUrl: '',
        lastUpdated: new Date().toISOString(),
      })).sort((a: Character, b: Character) => b.itemLevel - a.itemLevel);

      // 이름 기준 중복 제거 (높은 레벨 유지)
      const bestMap = new Map<string, Character>();
      chars.forEach(c => { const ex = bestMap.get(c.name); if (!ex || c.itemLevel > ex.itemLevel) bestMap.set(c.name, c); });
      const dedupedChars = Array.from(bestMap.values());

      setAllSiblings(dedupedChars);
      // 상위 10개 자동 선택 (1640 이상만) — 골드 캐릭터는 그중 앞 6명
      const topNames = dedupedChars.filter(c => c.itemLevel >= 1640).slice(0, AUTO_SELECT_COUNT).map(c => c.name);
      setSelectedCharNames(new Set(topNames));
      setSelectedCharOrder(topNames);
      setSelectedGoldNames(new Set(topNames.slice(0, GOLD_CHAR_MAX)));
      setSelectedRepChar(topNames[0] || '');
      setRegisterStep(2);
    } catch {
      setRegisterError('검색 중 오류가 발생했습니다.');
    }

    setIsSearching(false);
  };

  // 캐릭터 선택 토글
  const toggleCharacterSelection = (charName: string) => {
    if (selectedCharNames.has(charName)) {
      setSelectedCharNames(prev => { const s = new Set(prev); s.delete(charName); return s; });
      setSelectedCharOrder(prev => prev.filter(n => n !== charName));
      setSelectedGoldNames(prev => { const s = new Set(prev); s.delete(charName); return s; });
      if (selectedRepChar === charName) setSelectedRepChar('');
    } else {
      setSelectedCharNames(prev => new Set([...prev, charName]));
      // 골드 칸이 남아 있으면 새로 넣은 캐릭터도 골드 캐릭터로
      setSelectedGoldNames(prev => (prev.size < GOLD_CHAR_MAX ? new Set([...prev, charName]) : prev));
      setSelectedCharOrder(prev => {
        if (prev.includes(charName)) return prev;
        return [...prev, charName];
      });
    }
  };

  // 골드 획득 캐릭터 지정 토글 (최대 6)
  const toggleGoldChar = (name: string) => {
    setSelectedGoldNames(prev => {
      const s = new Set(prev);
      if (s.has(name)) s.delete(name);
      else if (s.size < GOLD_CHAR_MAX) s.add(name);
      return s;
    });
  };

  // 순서 변경 (위/아래)
  const moveCharOrder = (name: string, direction: -1 | 1) => {
    setSelectedCharOrder(prev => {
      const filtered = prev.filter(n => selectedCharNames.has(n));
      const idx = filtered.indexOf(name);
      if (idx < 0) return prev;
      const newIdx = idx + direction;
      if (newIdx < 0 || newIdx >= filtered.length) return prev;
      [filtered[idx], filtered[newIdx]] = [filtered[newIdx], filtered[idx]];
      return filtered;
    });
  };


  // 캐릭터 등록 (2단계)
  const handleRegister = async () => {
    if (!user || selectedCharNames.size === 0) return;

    setIsRegistering(true);
    setRegisterError(null);

    try {
      // 사용자 순서대로 정렬
      const orderedNames = selectedCharOrder.filter(n => selectedCharNames.has(n));
      const selectedChars = orderedNames
        .map(name => allSiblings.find(c => c.name === name)!)
        .filter(Boolean)
        .map(c => ({ ...c, gold: selectedGoldNames.has(c.name) }));

      const repChar = selectedRepChar || selectedChars[0]?.name || '';

      const newChecklist: WeeklyChecklist = {};
      selectedChars.forEach(char => {
        newChecklist[char.name] = weeklyChecklist[char.name] || createEmptyWeeklyState(char.itemLevel);
      });

      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase-firestore');
      const userRef = doc(db, 'users', user.uid);

      const prefix = getFirestorePrefix(activeExpedition);
      await updateDoc(userRef, {
        [`${prefix}characters`]: selectedChars,
        [`${prefix}allCharacters`]: allSiblings,
        [`${prefix}mainCharacter`]: repChar,
        [`${prefix}weeklyChecklist`]: newChecklist,
        lastUpdated: new Date().toISOString(),
      });

      setCharacters(selectedChars);
      setWeeklyChecklist(newChecklist);
      closeRegisterModal();
      imageLoadAttempted.current = false;
      await refreshUserProfile();
    } catch {
      setRegisterError('등록에 실패했습니다.');
    }

    setIsRegistering(false);
  };

  // 모달 닫기
  const closeRegisterModal = () => {
    setShowRegisterModal(false);
    setRegisterStep(1);
    setRegisterName('');
    setAllSiblings([]);
    setSelectedCharNames(new Set());
    setRegisterError(null);
  };

  // 원정대 갱신 (편집 모달) — 게임에서 지운 캐릭터·새로 만든 캐릭터를 원정대 목록에 반영.
  // 등록 때 받아 둔 allCharacters 는 그대로 굳어 있으므로, 지금 원정대 캐릭터 이름으로 다시 조회한다.
  // 첫 이름이 지워진 캐릭터면 404 이므로 다음 이름으로 차례로 시도.
  const [isRefreshingRoster, setIsRefreshingRoster] = useState(false);
  const [rosterMessage, setRosterMessage] = useState<string | null>(null);
  const handleRefreshRoster = async () => {
    const tryNames = [...new Set([...selectedCharOrder, ...characters.map(c => c.name), ...allSiblings.map(c => c.name)])];
    if (tryNames.length === 0) return;
    setIsRefreshingRoster(true);
    setRosterMessage(null);
    try {
      let siblings: any[] | null = null;
      for (const name of tryNames) {
        const res = await fetch(`/api/lostark?characterName=${encodeURIComponent(name)}&refresh=1`);
        if (res.status === 404) continue;
        if (!res.ok) break;
        const data = await res.json();
        if (Array.isArray(data.siblings) && data.siblings.length > 0) { siblings = data.siblings; break; }
      }
      if (!siblings) {
        setRosterMessage('원정대 정보를 가져오지 못했습니다. 잠시 후 다시 시도해주세요.');
        return;
      }
      const prevByName = new Map(allSiblings.map(c => [c.name, c]));
      const bestMap = new Map<string, Character>();
      siblings.forEach((char: any) => {
        // 원정대 목록에는 전투력이 없다 — 받아 둔 값을 그대로 이어 간다
        const prevPower = characters.find(x => x.name === char.CharacterName)?.combatPower ?? prevByName.get(char.CharacterName)?.combatPower;
        const c: Character = {
          name: char.CharacterName || '',
          server: char.ServerName || '',
          class: char.CharacterClassName || '',
          itemLevel: parseFloat(char.ItemAvgLevel?.replace(/,/g, '') || '0'),
          combatLevel: char.CharacterLevel || 0,
          ...(prevPower != null ? { combatPower: prevPower } : {}),
          imageUrl: prevByName.get(char.CharacterName)?.imageUrl || characters.find(x => x.name === char.CharacterName)?.imageUrl || '',
          lastUpdated: new Date().toISOString(),
        };
        const ex = bestMap.get(c.name);
        if (!ex || c.itemLevel > ex.itemLevel) bestMap.set(c.name, c);
      });
      const fresh = Array.from(bestMap.values()).sort((a, b) => b.itemLevel - a.itemLevel);
      const alive = new Set(fresh.map(c => c.name));
      const removed = selectedCharOrder.filter(n => selectedCharNames.has(n) && !alive.has(n));
      const added = fresh.filter(c => !prevByName.has(c.name)).length;

      setAllSiblings(fresh);
      setSelectedCharNames(prev => new Set([...prev].filter(n => alive.has(n))));
      setSelectedCharOrder(prev => prev.filter(n => alive.has(n)));
      setSelectedGoldNames(prev => new Set([...prev].filter(n => alive.has(n))));
      if (selectedRepChar && !alive.has(selectedRepChar)) setSelectedRepChar('');

      const parts: string[] = [];
      if (removed.length > 0) parts.push(`삭제된 캐릭터 ${removed.length}명 제외(${removed.join(', ')})`);
      if (added > 0) parts.push(`새 캐릭터 ${added}명 추가`);
      setRosterMessage(parts.length > 0 ? `${parts.join(' · ')} — 저장을 눌러야 반영됩니다.` : '원정대 목록이 최신입니다. (레벨 갱신됨)');
    } catch {
      setRosterMessage('원정대 정보를 가져오지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      setIsRefreshingRoster(false);
    }
  };

  // 원정대 편집 열기
  const openEditModal = () => {
    setRosterMessage(null);
    const uniqueNames = [...new Set(characters.map(c => c.name))];
    setSelectedCharNames(new Set(uniqueNames));
    setSelectedCharOrder(uniqueNames);
    setSelectedGoldNames(new Set(goldCharNames));
    // 기존 대표 캐릭터 또는 첫 번째
    const expData = getExpeditionData(userProfile, activeExpedition);
    const currentMain = activeExpedition === 1 ? userProfile?.mainCharacter : expData.chars[0]?.name;
    setSelectedRepChar(currentMain || characters[0]?.name || '');
    setShowEditModal(true);
  };

  // 원정대 편집 저장
  const handleEditSave = async () => {
    if (!user) return;

    setIsRegistering(true);

    try {
      const orderedNames = selectedCharOrder.filter(n => selectedCharNames.has(n));
      const selectedChars = orderedNames
        .map(name => allSiblings.find(c => c.name === name)!)
        .filter(Boolean)
        .map(c => ({ ...c, gold: selectedGoldNames.has(c.name) }));

      const repChar = selectedRepChar || selectedChars[0]?.name || '';

      const newChecklist: WeeklyChecklist = {};
      selectedChars.forEach(char => {
        newChecklist[char.name] = weeklyChecklist[char.name] || createEmptyWeeklyState(char.itemLevel);
      });

      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase-firestore');
      const userRef = doc(db, 'users', user.uid);

      const prefix = getFirestorePrefix(activeExpedition);
      await updateDoc(userRef, {
        [`${prefix}characters`]: selectedChars,
        [`${prefix}allCharacters`]: allSiblings,
        [`${prefix}mainCharacter`]: repChar,
        [`${prefix}weeklyChecklist`]: newChecklist,
      });

      setCharacters(selectedChars);
      setWeeklyChecklist(newChecklist);
      setShowEditModal(false);
      await refreshUserProfile();
    } catch (error) {
      console.error('편집 저장 실패:', error);
    }

    setIsRegistering(false);
  };

  // 원정대 삭제
  const handleDeleteExpedition = async () => {
    if (!user) return;

    const confirmMsg = activeExpedition === 1
      ? '원정대 1의 모든 캐릭터와 체크리스트가 삭제됩니다. 계속하시겠습니까?'
      : `원정대 ${activeExpedition}의 모든 데이터가 삭제됩니다. 계속하시겠습니까?`;

    if (!window.confirm(confirmMsg)) return;

    setIsRegistering(true);

    try {
      const { doc, updateDoc, deleteField } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase-firestore');
      const userRef = doc(db, 'users', user.uid);

      if (activeExpedition === 1) {
        // 원정대 1은 필드를 빈 값으로 초기화
        await updateDoc(userRef, {
          characters: [],
          allCharacters: [],
          mainCharacter: '',
          weeklyChecklist: {},
          commonContent: deleteField(),
          blessings: deleteField(),
          weeklyGoldHistory: [],
          lastWeeklyReset: deleteField(),
        });
      } else {
        // 원정대 2/3은 필드 자체를 삭제
        const expKey = activeExpedition === 2 ? 'expedition2' : 'expedition3';
        await updateDoc(userRef, {
          [expKey]: deleteField(),
        });
      }

      setCharacters([]);
      setAllSiblings([]);
      setWeeklyChecklist({});
      setWeeklyGoldHistory([]);
      setCommonContent({ date: '', checks: {} });
      setShowEditModal(false);
      setHasChanges(false);
      await refreshUserProfile();
    } catch (error) {
      console.error('원정대 삭제 실패:', error);
    }

    setIsRegistering(false);
  };

  // 캐릭터 갱신 (5분 제한)
  const canRefresh = (characterName: string) => {
    const lastTime = lastRefreshTime[characterName];
    if (!lastTime) return true;
    const fiveMinutes = 5 * 60 * 1000;
    return Date.now() - lastTime >= fiveMinutes;
  };

  const getRemainingCooldown = (characterName: string) => {
    const lastTime = lastRefreshTime[characterName];
    if (!lastTime) return 0;
    const fiveMinutes = 5 * 60 * 1000;
    const remaining = fiveMinutes - (Date.now() - lastTime);
    return Math.max(0, Math.ceil(remaining / 1000));
  };

  const handleRefresh = async (characterName: string) => {
    if (!user || !canRefresh(characterName)) return;

    setRefreshingChar(characterName);
    const result = await refreshCharacter(characterName);

    if (result.success && result.character) {
      const updatedChar = result.character;

      // 로컬 상태 업데이트 (순서 유지). 기존 값 위에 덮어쓴다 — 프로필 응답에 없는 값(골드 캐릭터 지정,
      // 전투력을 못 받았을 때의 예전 전투력)이 갱신으로 지워지지 않게
      setCharacters(prev => prev.map(c =>
        c.name === characterName ? { ...c, ...updatedChar, imageUrl: updatedChar.imageUrl || c.imageUrl } : c
      ));

      // allSiblings도 갱신 (편집 모달에 반영)
      setAllSiblings(prev => prev.map(c =>
        c.name === characterName ? { ...c, ...updatedChar, imageUrl: c.imageUrl || updatedChar.imageUrl } : c
      ));

      setLastRefreshTime(prev => ({ ...prev, [characterName]: Date.now() }));
      setHasChanges(true);
    }

    setRefreshingChar(null);
  };

  // 레이드 전체 토글 (레이드 클릭 시)
  const toggleRaid = (charName: string, raidName: string) => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      let currentRaidState = charState.raids[raidName] || [];
      if (currentRaidState.length === 0) {
        const raidData = raidMap.get(raidName);
        if (raidData) {
          currentRaidState = new Array(raidData.gates.length).fill(false);
        }
      }
      const allChecked = currentRaidState.length > 0 && currentRaidState.every(v => v);
      const willCheck = !allChecked;
      const newRaidState = currentRaidState.map(() => willCheck);

      // 골드 수령 + 더보기 자동 관리
      const currentReceive = { ...(charState.raidGoldReceive || {}) };
      const currentMore = { ...(charState.raidMoreGoldExclude || {}) };
      if (willCheck) {
        // 현재 체크된 다른 레이드 중 골드 수령 중인 개수 (undefined = 골드 수령)
        const checkedGoldCount = Object.entries(charState.raids).filter(([name, gates]) => {
          if (name === raidName) return false;
          if (!gates.some(v => v)) return false;
          return currentReceive[name] !== false;
        }).length;
        // 골드를 받는 레이드 수(2부부터 캐릭터당 2개)까지만 골드+더보기 활성화, 그 뒤로 체크하는 레이드는 재료만
        const withinLimit = checkedGoldCount < GOLD_RAID_LIMIT;
        currentReceive[raidName] = withinLimit;
        currentMore[raidName] = withinLimit;
      } else {
        delete currentReceive[raidName];
        delete currentMore[raidName];
      }

      return {
        ...prev,
        [charName]: {
          ...charState,
          raids: {
            ...charState.raids,
            [raidName]: newRaidState,
          },
          raidGoldReceive: currentReceive,
          raidMoreGoldExclude: currentMore,
        },
      };
    });
    setHasChanges(true);
  };

  // 가디언 프론티어 / 낙원 토글 (캐릭터 주간)
  const toggleExtra = (charName: string, field: 'paradise' | 'guardianFrontier' | 'goldenCompass') => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      return {
        ...prev,
        [charName]: {
          ...charState,
          [field]: !charState[field],
        },
      };
    });
    setHasChanges(true);
  };

  // 모험가 의뢰 — 그날 받은 보상을 하나 더하거나 뺀다. max = 그 캐릭터의 하루 칸 수(기본 5, 축복을 켜면 6 · 7)
  const changeQuestPick = (charName: string, dayIdx: number, rewardKey: string, delta: 1 | -1, max: number = QUEST_DAILY) => {
    const applyPick = (picks: Record<string, number> | undefined): Record<string, number> | null => {
      const cur = picks?.[rewardKey] || 0;
      if (delta > 0 && questPickTotal(picks) >= Math.min(max, QUEST_DAILY_MAX)) return null;
      if (delta < 0 && cur <= 0) return null;
      const next = { ...(picks || {}) };
      if (cur + delta > 0) next[rewardKey] = cur + delta;
      else delete next[rewardKey];
      return next;
    };

    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      const next = applyPick(charState.questPicks?.[dayIdx]);
      if (!next) return prev;
      const checks = charState.adventureQuest && typeof charState.adventureQuest === 'object'
        ? [...charState.adventureQuest.checks]
        : new Array(7).fill(0);
      checks[dayIdx] = questPickTotal(next);
      return {
        ...prev,
        [charName]: {
          ...charState,
          questPicks: { ...(charState.questPicks || {}), [dayIdx]: next },
          adventureQuest: { checks },
        },
      };
    });
    setHasChanges(true);
  };

  // 축복 — 켜면 그 캐릭터의 하루 의뢰 칸이 한 칸씩 늘어난다 (5 → 6 → 7).
  // 저장하면 체크와 같이 DB 에 올라가고(원정대별 blessings), 주간 초기화와 무관하게 끌 때까지 유지된다.
  // 기기에도 같이 적어 둔다 — 로그인 전 예시 화면이나, DB 에 아직 값이 없는 계정이 쓴다.
  // 아르케의 축복은 원정대 단위라 어느 캐릭터 카드에서 눌러도 전체가 같이 켜지고, 아제나의 축복은 캐릭터마다 따로 켠다.
  const [arkeOn, setArkeOn] = useState(false);
  const [azenaOn, setAzenaOn] = useState<Record<string, boolean>>({});
  useEffect(() => {
    // 프로필(DB) 값이 먼저 들어왔으면 기기 값으로 덮지 않는다
    if (blessingsFromDbRef.current) return;
    try {
      setArkeOn(localStorage.getItem('mypage-arke') === '1');
      const saved = localStorage.getItem('mypage-azena');
      if (saved) setAzenaOn(JSON.parse(saved));
    } catch {}
  }, []);
  const toggleArke = () => {
    setArkeOn(v => {
      try { localStorage.setItem('mypage-arke', v ? '0' : '1'); } catch {}
      return !v;
    });
    setHasChanges(true);
  };
  const toggleAzena = (charName: string) => {
    setAzenaOn(prev => {
      const next = { ...prev };
      if (next[charName]) delete next[charName];
      else next[charName] = true;
      try { localStorage.setItem('mypage-azena', JSON.stringify(next)); } catch {}
      return next;
    });
    setHasChanges(true);
  };

  // 모험가 의뢰 휴식 보너스 — "지금 남은 개수"를 직접 맞춘다 (게임 값과 다를 때). 오늘을 기준점으로 다시 잡는다.
  const setQuestRestNow = (charName: string, dayIdx: number, remaining: number) => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      const counts = questNormalCounts(charState.questPicks);
      const doneToday = Math.min(QUEST_DAILY, counts[dayIdx]);
      const usedToday = questRestTimeline(charState.questRest, counts).used[dayIdx];
      // 오늘 이미 쓴 만큼을 더해 오늘 06시 값으로 되돌려 저장 — 이후 의뢰를 체크하면 여기서부터 다시 줄어든다
      const value = Math.max(0, Math.min(QUEST_REST_MAX, remaining)) + Math.min(doneToday, Math.max(usedToday, 0));
      return { ...prev, [charName]: { ...charState, questRest: { day: dayIdx, value } } };
    });
    setHasChanges(true);
  };

  // 가디언 프론티어 — 완료한 단계 · 재료 택1 (주간 수급량 계산용, 주간 초기화 때 유지)
  const setFrontierOption = (charName: string, patch: { guardianFrontierStage?: number; guardianFrontierPick?: FrontierPick }) => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      return { ...prev, [charName]: { ...charState, ...patch } };
    });
    setHasChanges(true);
  };

  // 월드 보스 보상 배수 — 1(기본) · 2(같은 색 팀 1등) · 5(1등 팀)
  const setWorldBossMult = (mult: number) => {
    setCommonContent(prev => ({ ...prev, worldBossMult: mult }));
    setHasChanges(true);
  };

  // 황금 나침반 — 받은 보상을 고른다(최대 2개, 넘치면 먼저 고른 것부터 빠진다). 하나라도 고르면 체크된다
  const nextCompassPicks = (cur: string[] | undefined, key: string): string[] => {
    const list = cur || [];
    return list.includes(key) ? list.filter(k => k !== key) : [...list, key].slice(-COMPASS_PICK_MAX);
  };
  const ROSTER_COMPASS = EXPEDITION_CONTENTS[2].name;
  const rosterCompassDoneKey = (checks: CommonContentState['checks']) => Object.keys(checks).find(k => checks[k] === true && k.endsWith(`-${ROSTER_COMPASS}`));
  const pickCompass = (part: 'character' | 'roster', charName: string, key: string) => {
    if (part === 'character') {
      setWeeklyChecklist(prev => {
        const charState = prev[charName] || createEmptyWeeklyState(characters.find(c => c.name === charName)?.itemLevel || 0);
        const picks = nextCompassPicks(charState.compassPicks, key);
        return { ...prev, [charName]: { ...charState, compassPicks: picks, goldenCompass: picks.length > 0 ? true : charState.goldenCompass } };
      });
    } else {
      setCommonContent(prev => {
        const picks = nextCompassPicks(prev.compassPicks, key);
        const checks = picks.length > 0 && !rosterCompassDoneKey(prev.checks) && gameDayOfWeek !== null
          ? { ...prev.checks, [`${gameDayOfWeek}-${ROSTER_COMPASS}`]: true }
          : prev.checks;
        return { ...prev, checks, compassPicks: picks };
      });
    }
    setHasChanges(true);
  };
  // 체크만 켜고 끈다. 끌 때는 고른 보상도 비운다
  const setCompassDone = (part: 'character' | 'roster', charName: string, done: boolean) => {
    if (part === 'character') {
      setWeeklyChecklist(prev => {
        const charState = prev[charName] || createEmptyWeeklyState(characters.find(c => c.name === charName)?.itemLevel || 0);
        return { ...prev, [charName]: { ...charState, goldenCompass: done, compassPicks: done ? (charState.compassPicks || []) : [] } };
      });
    } else {
      setCommonContent(prev => {
        const checks = { ...prev.checks };
        Object.keys(checks).forEach(k => { if (k.endsWith(`-${ROSTER_COMPASS}`)) checks[k] = false; });
        if (done && gameDayOfWeek !== null) checks[`${gameDayOfWeek}-${ROSTER_COMPASS}`] = true;
        return { ...prev, checks, compassPicks: done ? (prev.compassPicks || []) : [] };
      });
    }
    setHasChanges(true);
  };

  // 공통 컨텐츠 토글 (key: "요일번호-컨텐츠명")
  const toggleCommonContent = (day: number, contentName: string) => {
    const key = `${day}-${contentName}`;

    setCommonContent(prev => {
      const currentChecked = prev.checks[key] === true;

      // 체크 해제는 항상 가능
      if (currentChecked) {
        return { ...prev, checks: { ...prev.checks, [key]: false } };
      }

      return { ...prev, checks: { ...prev.checks, [key]: true } };
    });
    setHasChanges(true);
  };

  // 추가 골드 변경
  const updateAdditionalGold = (charName: string, value: number) => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      return {
        ...prev,
        [charName]: {
          ...charState,
          additionalGold: value,
        },
      };
    });
    setHasChanges(true);
  };

  // 레이드 난이도 변경 (그룹 내에서 다른 난이도로 교체)
  const changeRaidDifficulty = (charName: string, oldRaidName: string, newRaidName: string) => {
    if (oldRaidName === newRaidName) return;

    const newRaid = raidMap.get(newRaidName);
    if (!newRaid) return;

    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );

      // 기존 레이드 체크 상태 가져오기
      const wasChecked = charState.raids[oldRaidName]?.every(v => v) || false;

      // 기존 레이드 제거하고 새 레이드 추가
      const newRaids = { ...charState.raids };
      delete newRaids[oldRaidName];

      // 새 레이드 추가 (체크 상태 유지)
      newRaids[newRaidName] = new Array(newRaid.gates.length).fill(wasChecked);

      // 더보기 설정도 이전
      const newMoreGoldExclude = { ...(charState.raidMoreGoldExclude || {}) };
      if (oldRaidName in newMoreGoldExclude) {
        newMoreGoldExclude[newRaidName] = newMoreGoldExclude[oldRaidName];
        delete newMoreGoldExclude[oldRaidName];
      }

      // 수동 선택 저장 (체크 없이 갱신해도 보존되도록)
      const groupName = getRaidGroupName(newRaidName);
      const newOverride = { ...raidDifficultyPicks(charState), [groupName]: newRaidName };

      return {
        ...prev,
        [charName]: {
          ...charState,
          raids: newRaids,
          raidMoreGoldExclude: newMoreGoldExclude,
          raidDifficultyOverride: newOverride,
          raidDifficultyRev: RAID_DIFFICULTY_REV,
        },
      };
    });
    setHasChanges(true);
  };

  // 레이드별 더보기 구매 토글 (체크 = 더보기 구매 = 골드 차감)
  const toggleRaidMoreGoldExclude = (charName: string, raidName: string) => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      const currentExclude = charState.raidMoreGoldExclude || {};
      // 기본값은 false (체크 안됨 = 더보기 안 함 = 풀 골드)
      const currentValue = currentExclude[raidName] === true;

      return {
        ...prev,
        [charName]: {
          ...charState,
          raidMoreGoldExclude: {
            ...currentExclude,
            [raidName]: !currentValue,
          },
        },
      };
    });
    setHasChanges(true);
  };

  // 골드 수령 토글
  const toggleRaidGoldReceive = (charName: string, raidName: string) => {
    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      const currentReceive = charState.raidGoldReceive || {};
      const currentValue = currentReceive[raidName] !== false; // 기본 true

      return {
        ...prev,
        [charName]: {
          ...charState,
          raidGoldReceive: {
            ...currentReceive,
            [raidName]: !currentValue,
          },
        },
      };
    });
    setHasChanges(true);
  };

  // 체크된 레이드 중 골드 수령 개수 계산

  // 체크된 레이드 목록 가져오기

  // 저장 (캐릭터 정보 + 주간 체크리스트)
  const handleSave = async () => {
    if (!user) return;

    setIsSaving(true);
    setSaveMessage(null);

    try {
      const { doc, updateDoc } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase-firestore');
      const userRef = doc(db, 'users', user.uid);

      // allSiblings에 갱신된 캐릭터 레벨 반영 + 중복 제거
      const sibMap = new Map<string, typeof allSiblings[0]>();
      allSiblings.forEach(s => {
        const updated = characters.find(c => c.name === s.name);
        const merged = updated
          ? { ...s, itemLevel: updated.itemLevel, imageUrl: updated.imageUrl || s.imageUrl, ...(updated.combatPower != null ? { combatPower: updated.combatPower } : {}) }
          : s;
        const ex = sibMap.get(merged.name);
        if (!ex || merged.itemLevel > ex.itemLevel) sibMap.set(merged.name, merged);
      });
      const updatedSiblings = Array.from(sibMap.values());
      setAllSiblings(updatedSiblings);

      // characters 중복 제거
      const charMap = new Map<string, typeof characters[0]>();
      characters.forEach(c => { const ex = charMap.get(c.name); if (!ex || c.itemLevel > ex.itemLevel) charMap.set(c.name, c); });
      const cleanChars = Array.from(charMap.values());

      const prefix = getFirestorePrefix(activeExpedition);
      const payload: Record<string, any> = {
        [`${prefix}characters`]: cleanChars,
        [`${prefix}allCharacters`]: updatedSiblings,
        [`${prefix}weeklyChecklist`]: weeklyChecklist,
        [`${prefix}commonContent`]: commonContent,
        [`${prefix}blessings`]: { arke: arkeOn, azena: azenaOn },
      };
      await updateDoc(userRef, payload);

      setHasChanges(false);
      setSaveMessage({ type: 'success', text: '저장되었습니다.' });
      setTimeout(() => setSaveMessage(null), 3000);
      // 컨텍스트 프로필 최신화 — 안 하면 SPA 이동 후 재방문·원정대 탭 전환 시
      // 낡은 userProfile로 화면이 되돌아가고, 그 상태에서 재저장하면 방금 저장분이 유실된다
      await refreshUserProfile();
    } catch (error) {
      console.error('저장 오류:', error);
      setSaveMessage({ type: 'error', text: '저장에 실패했습니다.' });
    }

    setIsSaving(false);
  };

  // 총 골드 계산 (useMemo로 값 캐싱 — 매 렌더마다 재계산 방지)
  const totalGoldSplit = useMemo(() => {
    let total = 0;
    let bound = 0;

    characters.forEach(char => {
      const state = weeklyChecklist[char.name];
      if (!state) return;
      const { total: charTotal, bound: charBound } = calcCharRaidGoldSplit(state, !goldCharNames.has(char.name));
      total += charTotal;
      bound += charBound;
      // 추가 골드는 일반 골드(원하는 곳에 자유롭게 사용)
      total += state.additionalGold || 0;
      // 모험가 의뢰로 받은 귀속 골드
      const questGold = calcQuestSupply(state.questPicks, rewardGradeOf(char.combatPower)).gold;
      total += questGold;
      bound += questGold;
      const firstGold = frontierFirstSupply(state).gold;
      total += firstGold;
      bound += firstGold;
      const compassGold = compassSupply('character', rewardGradeOf(char.combatPower), state.compassPicks).gold;
      total += compassGold;
      bound += compassGold;
    });

    return { total, free: total - bound, bound };
  }, [characters, goldCharNames, weeklyChecklist]);

  const totalGold = totalGoldSplit.total;

  // 모바일 원정대 선택 토글 — 1/2/3 을 가로로 늘어놓지 않고 버튼 하나로 접는다.
  const [expSelectOpen, setExpSelectOpen] = useState(false);
  const expSelectRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expSelectOpen) return;
    const onDown = (e: MouseEvent) => {
      if (expSelectRef.current?.contains(e.target as Node)) return;
      setExpSelectOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpSelectOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [expSelectOpen]);

  // 골드 레벨 바를 누르면 열리는 골드 기록 차트 팝오버 (데스크톱 전용).
  // 바깥을 누르거나 ESC 를 누르면 닫히고, 팝오버 안쪽 클릭은 그대로 통과시킨다.
  const [goldChartOpen, setGoldChartOpen] = useState(false);
  const goldChartWrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!goldChartOpen) return;
    const onDown = (e: MouseEvent) => {
      // 래퍼(= 바 + 팝오버) 안쪽이면 무시 — 차트 조작이 닫힘으로 먹히지 않게 한다
      if (goldChartWrapRef.current?.contains(e.target as Node)) return;
      setGoldChartOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setGoldChartOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [goldChartOpen]);

  // 주간 재화 합산 데이터 (레이드 + 카던 + 가토)
  // itemId → 이미지/이름 직접 매핑 (카던 짧은 이름 문제 방지)
  const itemIdInfoRef: Record<number, { name: string; image: string }> = {
    [MATERIAL_IDS.FATE_DESTRUCTION_STONE_CRYSTAL]: { name: '운명의 파괴석 결정', image: '/top-destiny-destruction-stone5.webp' },
    [MATERIAL_IDS.FATE_GUARDIAN_STONE_CRYSTAL]: { name: '운명의 수호석 결정', image: '/top-destiny-guardian-stone5.webp' },
    [MATERIAL_IDS.GREAT_FATE_BREAKTHROUGH_STONE]: { name: '위대한 운명의 돌파석', image: '/top-destiny-breakthrough-stone5.webp' },
    [MATERIAL_IDS.FATE_DESTRUCTION_STONE]: { name: '운명의 파괴석', image: '/destiny-destruction-stone5.webp' },
    [MATERIAL_IDS.FATE_GUARDIAN_STONE]: { name: '운명의 수호석', image: '/destiny-guardian-stone5.webp' },
    [MATERIAL_IDS.FATE_BREAKTHROUGH_STONE]: { name: '운명의 돌파석', image: '/destiny-breakthrough-stone5.webp' },
    [MATERIAL_IDS.FATE_FRAGMENT]: { name: '운명의 파편', image: '/destiny-shard-bag-large5.webp' },
    [MATERIAL_IDS.LIFE_DESTRUCTION_STONE]: { name: '생명의 파괴석', image: '/growth/life_destruction.png' },
    [MATERIAL_IDS.LIFE_GUARDIAN_STONE]: { name: '생명의 수호석', image: '/growth/life_guardian.png' },
  };


  // 레이드 체크 여부 확인
  const isRaidChecked = (charName: string, raidName: string) => {
    const charState = weeklyChecklist[charName];
    if (!charState?.raids[raidName]) return false;
    const gates = charState.raids[raidName];
    return gates.length > 0 && gates.every(v => v);
  };

  // 로딩 중 - 로그인 사용자 데이터 로드 중일 때만 스피너.
  // SSR / 비로그인 시점에는 데모 콘텐츠를 그대로 노출하여 SEO 본문 확보.
  if (loading && user) {
    return (
      <div className={styles.pageWrapper}>
        <Container className="py-5 text-center">
          <Spinner animation="border" />
        </Container>
      </div>
    );
  }

  const displayCharacters = showAllCharacters ? characters : characters.slice(0, CARD_SHOW_COUNT);

  // 캐릭터별 일일 컨텐츠 펼침/닫힘

  // 원정대 탭 + 등록·편집·저장 — 데스크톱과 모바일에서 놓이는 자리가 달라 노드로 만들어 재사용한다.
  const expeditionRowNode = (
    <>
    <h1 className={styles.pageTitle}>숙제 체크</h1>
    <div className={styles.expeditionRow}>
      {/* 왼쪽 열 — 캐릭터 카드와 같은 폭(flex:2). 버튼은 이 열의 오른쪽 끝, 즉 카드 오른쪽 변에 맞는다 */}
      <div className={styles.expeditionMain}>
      {isDesktop ? (
      <div className={styles.expeditionTabs}>
      {isDemo ? (
        <button className={`${styles.expeditionTab} ${styles.activeTab}`}>
          원정대 1
          <span className={styles.tabBadge}>({characters.length})</span>
        </button>
      ) : ([1, 2, 3] as const).map(idx => {
        const expData = getExpeditionData(userProfile, idx);
        const hasData = expData.chars.length > 0;
        return (
          <button
            key={idx}
            className={`${styles.expeditionTab} ${activeExpedition === idx ? styles.activeTab : ''}`}
            onClick={() => switchExpedition(idx)}
          >
            원정대 {idx}
            {hasData && <span className={styles.tabBadge}>({expData.chars.length})</span>}
          </button>
        );
      })}
      </div>
      ) : (
      /* 모바일 — 1/2/3 을 가로로 늘어놓지 않고 현재 원정대 버튼 하나로 접는다. 기본은 원정대 1 */
      <div className={styles.expSelect} ref={expSelectRef}>
        <button
          type="button"
          className={styles.expSelectBtn}
          onClick={() => !isDemo && setExpSelectOpen(o => !o)}
          aria-expanded={expSelectOpen}
          aria-haspopup={!isDemo || undefined}
        >
          <span>원정대 {isDemo ? 1 : activeExpedition}</span>
          <span className={styles.tabBadge}>({characters.length})</span>
          {!isDemo && <span className={styles.expSelectCaret} aria-hidden="true">▾</span>}
        </button>
        {expSelectOpen && !isDemo && (
          <div className={styles.expSelectMenu} role="menu">
            {([1, 2, 3] as const).map(idx => {
              const expData = getExpeditionData(userProfile, idx);
              const hasData = expData.chars.length > 0;
              return (
                <button
                  key={idx}
                  type="button"
                  role="menuitem"
                  className={`${styles.expSelectItem} ${activeExpedition === idx ? styles.expSelectItemOn : ''}`}
                  onClick={() => { switchExpedition(idx); setExpSelectOpen(false); }}
                >
                  원정대 {idx}
                  {hasData && <span className={styles.tabBadge}>({expData.chars.length})</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* 오른쪽 — 레벨 바 2개(데스크톱) + 스토어 배지(모바일) + 캐릭터 등록·편집·저장 */}
      <div className={styles.expeditionRight}>
        {/* 누적 골드 · 누적 보석 — 캐릭터 등록 버튼 왼쪽에 나란히.
            골드 바를 누르면 아래로 골드 기록 차트 팝오버가 열린다. */}
        {/* 이번 주 골드 요약 — 동전 + 합계, 옆에 유통 · 귀속. 누르면 골드 기록 차트가 아래로 열린다 */}
        {isDesktop && characters.length > 0 && (
          <div className={styles.goldSummaryWrap} ref={goldChartWrapRef}>
            <button
              type="button"
              className={styles.goldSummary}
              onClick={() => setGoldChartOpen(o => !o)}
              aria-expanded={goldChartOpen}
              title="이번 주 예상 골드 — 눌러서 골드 기록 차트 보기"
            >
              <span className={styles.goldSummaryLabel}>이번 주</span>
              <Image src="/gold.webp" alt="" width={20} height={20} />
              <b className={styles.goldSummaryTotal}>{totalGold.toLocaleString()}</b>
              <span className={styles.goldSummarySplit}>
                유통 {totalGoldSplit.free.toLocaleString()}
                <i aria-hidden="true">·</i>
                <span style={{ color: BOUND_GOLD_TEXT }}>귀속 {totalGoldSplit.bound.toLocaleString()}</span>
              </span>
              <span className={styles.goldSummaryCaret} aria-hidden="true">{goldChartOpen ? '▴' : '▾'}</span>
            </button>
            {goldChartOpen && (
              <div className={styles.chartPopover}>
                <WeeklyGoldChart
                  history={weeklyGoldHistory}
                  currentWeek={{ total: totalGold, free: totalGoldSplit.free, bound: totalGoldSplit.bound }}
                />
              </div>
            )}
          </div>
        )}
        <div className={styles.expeditionBtns}>
        {isDemo ? (
          <>
            <button className={styles.registerBtn} onClick={() => setDemoLoginPrompt(true)}>
              + 캐릭터 등록
            </button>
            <button
              className={`${styles.saveButton} ${hasChanges ? styles.hasChanges : ''}`}
              onClick={() => setDemoLoginPrompt(true)}
            >
              저장
            </button>
          </>
        ) : (
          <>
            <button className={styles.registerBtn} onClick={() => setShowRegisterModal(true)}>
              + 캐릭터 등록
            </button>
            {characters.length > 0 && (
              <button className={styles.editBtn} onClick={openEditModal}>편집</button>
            )}
            <button
              className={`${styles.saveButton} ${hasChanges ? styles.hasChanges : ''}`}
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
            >
              {isSaving ? <Spinner animation="border" size="sm" /> : '저장'}
            </button>
          </>
        )}
      </div>
      </div>
      </div>

    </div>
    </>
  );

  return (
    <div className={styles.pageWrapper}>
      <Container fluid className={styles.container}>
        {/* 데모 안내 */}
        {isDemo && (
          <div className={styles.demoCta}>
            <div className={styles.demoCtaInner}>
              <h3 className={styles.demoCtaTitle}>일간 / 주간 숙제 체크리스트</h3>
              <p className={styles.demoCtaDesc}>
                아래는 예시 화면입니다. 로그인하면 체크·골드 기록이 내 계정에 저장되고,
                매주 수요일 6시 초기화 후에도 지난 골드는 히스토리에 남습니다.
              </p>
              <div className={styles.demoCtaBtns}>
                <button onClick={signInWithGoogle} className={styles.darkLoginBtn}>
                  <svg width="18" height="18" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                  </svg>
                  Google 로그인
                </button>
                <button onClick={signInWithApple} className={styles.darkLoginBtn}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                    <path d="M16.365 1.43c0 1.14-.462 2.033-1.11 2.72-.7.744-1.85 1.32-2.79 1.24-.13-1.09.45-2.24 1.09-2.95.71-.8 1.96-1.4 2.81-1.01Zm4.14 16.53c-.55 1.26-.81 1.83-1.52 2.94-.99 1.55-2.39 3.48-4.12 3.5-1.53.02-1.93-.99-4.01-.98-2.08.01-2.52.99-4.05.97-1.73-.02-3.06-1.75-4.05-3.3C-.4 16.86-.66 12 1.05 9.4c1.16-1.78 2.99-2.82 4.71-2.82 1.75 0 2.85 1 4.3 1 1.4 0 2.26-1 4.3-1 1.53 0 3.15.83 4.3 2.27-3.78 2.07-3.17 7.46 1.6 8.68-.24.65-.5 1.3-.71 1.4Z"/>
                  </svg>
                  Apple 로그인
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 데모 로그인 유도 모달 */}
        <Modal show={demoLoginPrompt} onHide={() => setDemoLoginPrompt(false)} centered size="sm">
          <Modal.Body className="text-center py-4">
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>🔒</div>
            <h5 style={{ fontWeight: 700, marginBottom: '8px' }}>저장은 로그인 후 가능합니다</h5>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Google 또는 Apple 계정으로 로그인하고<br />원정대를 등록하면 데이터가 저장됩니다.
            </p>
            <button onClick={() => { setDemoLoginPrompt(false); signInWithGoogle(); }} className={styles.darkLoginBtn} style={{ width: '100%', margin: '0 auto 10px' }}>
              <svg width="18" height="18" viewBox="0 0 48 48">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              </svg>
              <span>Google 로그인</span>
            </button>
            <button onClick={() => { setDemoLoginPrompt(false); signInWithApple(); }} className={styles.darkLoginBtn} style={{ width: '100%', margin: '0 auto 12px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                <path d="M16.365 1.43c0 1.14-.462 2.033-1.11 2.72-.7.744-1.85 1.32-2.79 1.24-.13-1.09.45-2.24 1.09-2.95.71-.8 1.96-1.4 2.81-1.01Zm4.14 16.53c-.55 1.26-.81 1.83-1.52 2.94-.99 1.55-2.39 3.48-4.12 3.5-1.53.02-1.93-.99-4.01-.98-2.08.01-2.52.99-4.05.97-1.73-.02-3.06-1.75-4.05-3.3C-.4 16.86-.66 12 1.05 9.4c1.16-1.78 2.99-2.82 4.71-2.82 1.75 0 2.85 1 4.3 1 1.4 0 2.26-1 4.3-1 1.53 0 3.15.83 4.3 2.27-3.78 2.07-3.17 7.46 1.6 8.68-.24.65-.5 1.3-.71 1.4Z"/>
              </svg>
              <span>Apple 로그인</span>
            </button>
            <button onClick={() => setDemoLoginPrompt(false)} className={styles.backHomeBtn} style={{ padding: '8px 16px', fontSize: '13px' }}>
              계속 체험하기
            </button>
          </Modal.Body>
        </Modal>

        {/* 앱 다운로드 — 모바일 전용 줄(원정대 행 위). 데스크톱은 사이드바 프로모(AdLayout)가 맡는다.
            행 안에 끼워 넣으면 눌리고 잘려서 안 보이므로 정식 규격 배지로 따로 뺀다. */}
        {!isDesktop && (
          <div className={styles.storeBadgeRow}>
            <AppleStoreBadge href={APP_STORE_URL} />
            <GooglePlayBadge href={PLAY_STORE_URL} />
          </div>
        )}

        {/* 원정대 탭 + 버튼 — 모바일은 배지 줄 아래, 데스크톱은 차트 아래(첫 캐릭터 카드 바로 위) */}
        {!isDesktop && expeditionRowNode}

        {saveMessage && (
          <Alert variant={saveMessage.type === 'success' ? 'success' : 'danger'} className="mb-3">
            {saveMessage.text}
          </Alert>
        )}

        {loadingImages && (
          <div className={styles.loadingImages}>
            <Spinner animation="border" size="sm" /> 캐릭터 이미지 로딩 중...
          </div>
        )}

        {/* 모바일 전용 — 앱과 동일 레이아웃: 원정대 이미지 줄 + 골드 차트를 카드 위에 (데스크톱은 기존 그대로) */}
        {!isDesktop && characters.length > 0 && (
          <>
            {/* 원정대 캐릭터 이미지 줄 (한 줄 6개, 넘치면 다음 줄) — 누르면 해당 캐릭터 카드로 스크롤 */}
            <div className={styles.rosterStrip}>
              {characters.map((c, idx) => (
                <button key={c.name} className={styles.rosterCell} onClick={() => scrollToChar(c.name)} title={c.name}>
                  <span className={styles.rosterThumb}>
                    {c.imageUrl ? (
                      <Image src={c.imageUrl} alt={c.name} fill sizes="90px" className={styles.rosterThumbImg} unoptimized loading="lazy" />
                    ) : (
                      <span className={styles.rosterThumbEmpty}>{c.name[0]}</span>
                    )}
                    <span className={styles.rosterNumBadge}>{idx + 1}</span>
                  </span>
                  <span className={styles.rosterLevel}>{Math.round(c.itemLevel)}</span>
                </button>
              ))}
            </div>

            <WeeklyGoldChart
              history={weeklyGoldHistory}
              currentWeek={{ total: totalGold, free: totalGoldSplit.free, bound: totalGoldSplit.bound }}
            />
          </>
        )}

        {/* 캐릭터 없음 */}
        {!isDemo && characters.length === 0 && (
          activeExpedition === 1 ? (
            <Card className={styles.emptyCard}>
              <Card.Body className="text-center py-4">
                <p className="mb-3">등록된 캐릭터가 없습니다.</p>
                <Button variant="primary" size="sm" onClick={() => setShowRegisterModal(true)}>
                  캐릭터 등록하기
                </Button>
              </Card.Body>
            </Card>
          ) : (
            <div className={styles.emptyExpedition}>
              <div className={styles.emptyIcon}>⚔️</div>
              <div className={styles.emptyTitle}>원정대 {activeExpedition}</div>
              <div className={styles.emptyDesc}>
                등록된 캐릭터가 없습니다.<br />
                다른 서버의 원정대를 등록해보세요.
              </div>
              <button
                className={styles.emptyRegisterBtn}
                onClick={() => setShowRegisterModal(true)}
              >
                + 원정대 등록
              </button>
            </div>
          )
        )}

        {/* 데스크톱은 여기 — 차트 바로 아래, 첫 캐릭터 카드 바로 위 */}
        {isDesktop && expeditionRowNode}

        {/* 캐릭터 카드 그리드 (1열) */}
        <div className={styles.cardGrid}>
          {displayCharacters
            .map((char, charIdx) => {
            const charState = weeklyChecklist[char.name] || createEmptyWeeklyState(char.itemLevel);

            // 캐릭터별 골드 계산 (일반/귀속 분리)
            const isGoldChar = goldCharNames.has(char.name);
            const raidSplit = calcCharRaidGoldSplit(charState, !isGoldChar);
            let charGold = raidSplit.total;
            let charFree = raidSplit.free;
            let charBound = raidSplit.bound;
            // 추가 골드 — 일반 골드
            charGold += charState.additionalGold || 0;
            charFree += charState.additionalGold || 0;
            // 모험가 의뢰 보상 — 이번 주 받은 만큼 주간 수급량에 누적 (귀속 골드 + 재료)
            const questSupply = calcQuestSupply(charState.questPicks, rewardGradeOf(char.combatPower));
            charGold += questSupply.gold;
            charBound += questSupply.gold;
            // 가디언 프론티어 최초 완료 보상 — 받은 적 없는 단계부터 이번 주 단계까지 (귀속 골드 + 재료)
            const frontierFirst = frontierFirstSupply(charState);
            charGold += frontierFirst.gold;
            charBound += frontierFirst.gold;
            // 황금 나침반 — 캐릭터 보상에서 고른 것(귀속 골드 + 재료). 원정대 보상은 대표 캐릭터 카드에 붙인다
            const compassChar = compassSupply('character', rewardGradeOf(char.combatPower), charState.compassPicks);
            const compassRoster = char.name === representativeChar
              ? compassSupply('roster', rewardGradeOf(char.combatPower), commonContent.compassPicks)
              : { gold: 0, items: [] };
            charGold += compassChar.gold;
            charBound += compassChar.gold;
            // 체크된 레이드 목록
            // 카드 레이드 편집(기기 저장)이 있으면 그 구성·순서를 그대로 쓴다
            const customRaids = (cardRaidConfig[char.name] || []).filter(n => raidMap.has(n));
            const hasCustomRaids = customRaids.length > 0;
            // 레이드는 3종뿐이라 편집 구성에 없는 레이드도 뒤에 붙여 항상 전부 보여 준다
            // (골드는 2개만 받아도 재료만 받으러 나머지를 가는 경우가 있다). 편집 구성은 순서 · 난이도만 정한다
            const allRaidGroups = hasCustomRaids
              ? [...customRaids.map(n => getRaidGroupName(n)), ...ALL_RAID_GROUPS].filter((g, i, arr) => arr.indexOf(g) === i)
              : [
                  ...ALL_RAID_GROUPS,
                  ...UPCOMING_RAID_GROUPS.map(u => u.group),
                ];

            // 모험가 의뢰 횟수별 색 (5회 = 초록, 추가 1회까지 = 파랑, 하는 중 = 주황)

            // 원정대 공통(모험 섬 · 월드 보스) 카드 — 대표 캐릭터 카드에만. 정해진 요일의 오늘만 체크할 수 있다.
            // 오늘 여부는 마운트 후 상태로만 판정해 SSR HTML 이 날짜와 무관하게 유지된다 (CDN 캐시 전제).
            // 월드 보스 보상 단계 — 대표 캐릭터 전투력 구간(1 ~ 9). 전투력을 모르면 null
            const worldBossGrade = char.name === representativeChar ? rewardGradeOf(char.combatPower) : null;
            const worldBossChecked = Object.keys(commonContent.checks).some(k => commonContent.checks[k] === true && k.endsWith('-월드 보스'));
            const renderExpeditionCard = (content: (typeof EXPEDITION_CONTENTS)[number]) => {
              const isToday = gameDayOfWeek !== null && content.days.includes(gameDayOfWeek);
              // 주 1회짜리는 이번 주 어느 날 체크했든 완료로 보인다
              const doneKey = Object.keys(commonContent.checks).find(k => commonContent.checks[k] === true && k.endsWith(`-${content.name}`));
              const todayChecked = gameDayOfWeek !== null && commonContent.checks[`${gameDayOfWeek}-${content.name}`] === true;
              const checked = content.weekly ? !!doneKey : todayChecked;
              // 주 1회짜리(월드 보스)는 등장 요일이 아니어도 체크할 수 있다 — 어제 한 걸 오늘 체크하기도 한다
              const clickable = checked || isToday || content.weekly;
              return (
                <div
                  className={`${styles.raidCard} ${checked ? styles.raidChecked : ''} ${clickable ? '' : styles.commonInactive}`}
                  onClick={() => {
                    if (gameDayOfWeek === null) return;
                    // 주 1회짜리를 다른 날 체크해 뒀으면 그 날 칸을 푼다
                    if (content.weekly && doneKey) { toggleCommonContent(Number(doneKey.slice(0, doneKey.indexOf('-'))), content.name); return; }
                    if (!isToday && !content.weekly) return;
                    toggleCommonContent(gameDayOfWeek, content.name);
                  }}
                >
                  {content.image ? <CardBgImage src={content.image} alt={content.label ?? content.name} className={styles.raidImage} /> : <div className={styles.guardianCardPlaceholder} />}
                  <div className={styles.raidOverlay} />
                  <div className={styles.raidInfo}>
                    <span className={styles.raidName}>{content.label ?? content.name}</span>
                    <span className={styles.raidLevel}>{content.schedule}{content.name === '월드 보스' && worldBossGrade != null ? ` · ${worldBossGrade}단계` : ''}</span>
                  </div>
                  {/* 월드 보스 — 보상은 대표 캐릭터 전투력 단계 × 팀 순위 배수. 카드 아랫변 띠의 두 칸(1등 ×5 / 같은 색 ×2) 중 해당하는 것을 누른다.
                      켜진 칸을 다시 누르면 기본(×1)으로 돌아간다 */}
                  {content.name === '월드 보스' && (
                    <div className={styles.cardBar} onClick={(e) => e.stopPropagation()}>
                      {WORLD_BOSS_RANKS.filter(r => r.mult > 1).sort((a, b) => b.mult - a.mult).map(r => {
                        const on = (commonContent.worldBossMult || 1) === r.mult;
                        return (
                          <button key={r.mult} type="button" className={`${styles.cardBarBtn} ${on ? (r.mult >= 5 ? styles.cardBarTop : styles.cardBarHot) : ''}`} aria-pressed={on} title={`${r.desc} — 보상 ${r.mult}배`} onClick={() => setWorldBossMult(on ? 1 : r.mult)}>
                            {r.short}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {checked && <div className={styles.raidCheck}>✓</div>}
                </div>
              );
            };

            return (
              <Fragment key={char.name}>
              {compassOpen?.charName === char.name && (() => {
                const part = compassOpen.part;
                const grade = rewardGradeOf(char.combatPower);
                const picks = (part === 'character' ? charState.compassPicks : commonContent.compassPicks) || [];
                const done = part === 'character' ? !!charState.goldenCompass : !!rosterCompassDoneKey(commonContent.checks);
                const rewards = getCompassRewards(part, grade ?? 1, {}, 0);
                return (
                  <Sheet
                    open
                    title={char.name === representativeChar ? '황금 나침반' : '황금 나침반 · 캐릭터 보상'}
                    meta={<span className={styles.compassMeta}>{grade != null ? `${grade}단계` : '전투력 없음 · 1단계 기준'}</span>}
                    onClose={() => setCompassOpen(null)}
                    footer={(
                      <div className={styles.compassFoot}>
                        <button type="button" className={styles.compassGhost} onClick={() => setCompassDone(part, char.name, !done)}>{done ? '체크 해제' : '보상 없이 체크'}</button>
                        <button type="button" className={styles.compassOk} onClick={() => setCompassOpen(null)}>확인</button>
                      </div>
                    )}
                  >
                    {/* 대표 캐릭터 — 캐릭터 보상 / 원정대 보상을 탭으로 오간다 */}
                    {char.name === representativeChar && (
                      <div className={styles.compassTabs} role="tablist">
                        {([['character', '캐릭터 보상', !!charState.goldenCompass], ['roster', '원정대 보상', !!rosterCompassDoneKey(commonContent.checks)]] as const).map(([id, label, ok]) => (
                          <button key={id} type="button" role="tab" aria-selected={part === id} className={part === id ? styles.compassTabOn : ''} onClick={() => setCompassOpen({ charName: char.name, part: id })}>
                            {label}{ok && <em>완료</em>}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className={styles.compassHint}>받은 보상을 누르세요. 최대 {COMPASS_PICK_MAX}개 · 다시 누르면 취소</p>
                    <ul className={styles.compassList}>
                      <li className={styles.compassListHead}><span /><span /><span>노말</span><span>스페셜</span></li>
                      {rewards.map(r => (
                        <li key={r.key}>
                          <StaticIcon src={r.icon} alt="" width={34} height={34} className={styles.compassIcon} style={r.key === 'gold' ? { filter: BOUND_GOLD_FILTER } : undefined} />
                          <span className={styles.compassName}>{r.name}</span>
                          {[false, true].map(special => {
                            const key = compassPickKey(r.key, special);
                            const on = picks.includes(key);
                            return (
                              <button
                                key={key}
                                type="button"
                                className={`${styles.compassPick} ${special ? styles.compassPickSpecial : ''} ${on ? styles.compassPickOn : ''}`}
                                aria-pressed={on}
                                aria-label={`${r.name} ${special ? '스페셜' : '노말'} ${special ? r.specialText : r.normalText}`}
                                onClick={() => pickCompass(part, char.name, key)}
                              >
                                {special ? r.specialText : r.normalText}
                              </button>
                            );
                          })}
                        </li>
                      ))}
                    </ul>
                  </Sheet>
                );
              })()}
              <div
                className={styles.cardWrapper}
                ref={el => { charCardRefs.current[char.name] = el; }}
              >
              <div className={styles.characterCard}>
                {/* 카드 = 왼쪽 프로필(초상 · 닉네임 · 레벨 · 전투력 · 축복 · 갱신/설정) + 오른쪽 숙제(레이드 / 주간 · 일일 / 모험가 의뢰).
                    2026-12-26 통째로 다시 짰다 — 예전엔 검은 머리띠 + 초상 옆 2줄 구조였다 */}
                <div className={styles.pcLayout}>
                  <aside className={styles.pcProfile}>
                    <div className={styles.pcPortrait}>
                      {/* 그림 틀 — 데스크톱은 프로필 칸 전체, 모바일은 왼쪽의 작은 세로 사진(얼굴 ~ 허리) */}
                      <div className={styles.pcPortraitFrame}>
                        {char.imageUrl ? (
                          <Image src={char.imageUrl} alt={char.name} fill sizes="240px" className={styles.pcPortraitImg} unoptimized loading="lazy" />
                        ) : (
                          <div className={styles.pcPortraitEmpty}>
                            <Spinner animation="border" size="sm" style={{ color: '#fff', opacity: 0.5 }} />
                          </div>
                        )}
                      </div>
                      <div className={styles.pcPortraitShade} />
                      <div className={styles.pcIdentity}>
                        <div className={styles.pcNameRow}>
                          <span className={styles.pcNum}>{charIdx + 1}</span>
                          <span className={styles.pcName}>{char.name}</span>
                          {char.name === representativeChar && <span className={styles.pcRep}>대표</span>}
                          <Image
                            src="/gold.webp"
                            alt={isGoldChar ? '골드 획득' : '귀속 골드'}
                            title={isGoldChar ? '골드 획득 캐릭터' : '골드 지정 밖 — 레이드 골드 전부 귀속'}
                            width={18}
                            height={18}
                            className={styles.pcGold}
                            style={isGoldChar ? undefined : { filter: BOUND_GOLD_FILTER }}
                          />
                        </div>
                        {/* 레벨 · 전투력 · 단계 + 바로 옆 갱신 버튼(이 수치를 다시 불러온다) */}
                        <div className={styles.pcStatsRow}>
                          <div className={styles.pcStats}>
                            Lv.<b>{char.itemLevel.toFixed(0)}</b>
                            {char.combatPower != null && (
                              <>
                                <i aria-hidden="true">·</i>
                                전투력 <b>{Math.floor(char.combatPower).toLocaleString('ko-KR')}</b>
                                <i aria-hidden="true">·</i>
                                {rewardGradeOf(char.combatPower)}단계
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            className={styles.pcRefresh}
                            onClick={() => isDemo ? setDemoLoginPrompt(true) : handleRefresh(char.name)}
                            disabled={!isDemo && (refreshingChar === char.name || !canRefresh(char.name))}
                            title={isDemo ? '레벨 · 전투력 갱신 (로그인 필요)' : canRefresh(char.name) ? '레벨 · 전투력 갱신' : `갱신 — ${Math.floor(getRemainingCooldown(char.name) / 60)}분 ${getRemainingCooldown(char.name) % 60}초 뒤 가능`}
                            aria-label="레벨 · 전투력 갱신"
                          >
                            {refreshingChar === char.name ? (
                              <Spinner animation="border" size="sm" style={{ width: '12px', height: '12px', borderWidth: '2px' }} />
                            ) : (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M20 12a8 8 0 1 1-2.34-5.66" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                                <path d="M20 4v4.5h-4.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 축복 — 큰 그림 타일. 켜면 모험가 의뢰가 한 칸씩 늘어난다. 아르케는 원정대 전체, 아제나는 이 캐릭터만 */}
                    <div className={styles.pcBless}>
                      <button
                        type="button"
                        className={`${styles.pcBlessTile} ${arkeOn ? styles.pcBlessOn : ''}`}
                        onClick={toggleArke}
                        aria-pressed={arkeOn}
                        aria-label="아르케의 축복"
                        title="아르케의 축복 — 누르면 원정대 전체에 켜집니다. 모험가 의뢰 +1"
                      >
                        <StaticIcon src={ARKE_IMAGE} alt="" width={64} height={64} className={styles.pcBlessImg} />
                        {/* 이름은 모바일 버튼에서만 보인다 (데스크톱은 큰 그림 타일) */}
                        <span className={styles.pcBlessName}>아르케</span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.pcBlessTile} ${azenaOn[char.name] ? styles.pcBlessOn : ''}`}
                        onClick={() => toggleAzena(char.name)}
                        aria-pressed={!!azenaOn[char.name]}
                        aria-label="아제나의 축복"
                        title="아제나의 축복 — 이 캐릭터만 켜집니다. 모험가 의뢰 +1"
                      >
                        <StaticIcon src={AZENA_IMAGE} alt="" width={64} height={64} className={styles.pcBlessImg} />
                        <span className={styles.pcBlessName}>아제나</span>
                      </button>
                    </div>
                  </aside>

                  <div className={styles.pcTasks}>
                    {/* 왼쪽: 레이드 줄 / 주간 · 일일 줄 / 모험가 의뢰. 오른쪽: 주간 수급량 칸(왼쪽 전체 높이).
                        왼쪽 폭은 의뢰 줄이 7칸까지 늘어났을 때의 끝(보상 목록 오른쪽 끝)에 맞춘다 — 거기서부터 수급량 칸 */}
                    <div className={styles.pcMain}>
                    <div className={styles.pcRows}>
                    <div className={styles.pcSection}>
                    {/* 레이드 + (대표 캐릭터) 월드 보스 + 넘기기 버튼 */}
                    {(() => {
                      const raidCount = isDesktop ? 4 : 3;
                      const row1Groups = allRaidGroups;
                      // 편집으로 목록이 줄면 스크롤 위치가 범위를 넘을 수 있어 클램프
                      const startIdx = Math.min(raidScrollIndex[char.name] || 0, Math.max(0, row1Groups.length - raidCount));
                      const visibleRaids: { raid: typeof raids[0] | null; groupName: string; upcoming?: { label: string; image: string } }[] = [];

                      // 현재 보여줄 레이드 계산
                      // 우선순위: 1) 체크된 난이도 보존  2) 사용자 수동 선택(톱니바퀴) 3) 전투력으로 갈 수 있는 가장 높은 난이도
                      for (let i = 0; i < raidCount; i++) {
                        const groupIdx = startIdx + i;
                        if (groupIdx < row1Groups.length) {
                          const groupName = row1Groups[groupIdx];
                          const upcomingInfo = UPCOMING_RAID_GROUPS.find(u => u.group === groupName);
                          if (upcomingInfo) {
                            visibleRaids.push({ raid: null, groupName, upcoming: { label: upcomingInfo.label, image: upcomingInfo.image } });
                            continue;
                          }
                          const difficulties = getAllDifficulties(groupName);
                          const checkedRaid = difficulties.find(d =>
                            charState.raids[d.name]?.some(v => v),
                          );
                          const customName = hasCustomRaids
                            ? customRaids.find(n => getRaidGroupName(n) === groupName)
                            : undefined;
                          const customRaid = customName ? difficulties.find(d => d.name === customName) : null;
                          const overrideName = raidDifficultyPicks(charState)[groupName];
                          const overrideRaid = overrideName
                            ? difficulties.find(d => d.name === overrideName)
                            : null;
                          const selectedRaid = checkedRaid || customRaid || overrideRaid || getDefaultDifficulty(groupName, char);
                          visibleRaids.push({ raid: selectedRaid || null, groupName });
                        } else {
                          visibleRaids.push({ raid: null, groupName: '' });
                        }
                      }

                      const canScrollLeft = startIdx > 0;
                      const canScrollRight = startIdx + raidCount < row1Groups.length;

                      return (
                        <div className={styles.raidRowWrapper}>
                          {/* 왼쪽 버튼 */}
                          {canScrollLeft && (
                            <button
                              className={`${styles.raidNavBtn} ${styles.raidNavLeft}`}
                              onClick={() => setRaidScrollIndex(prev => ({
                                ...prev,
                                [char.name]: Math.max(0, (prev[char.name] || 0) - 1)
                              }))}
                            >
                              ‹
                            </button>
                          )}

                          <div className={styles.itemRow}>
                            {visibleRaids.map(({ raid, groupName, upcoming }, idx) => {
                              if (upcoming) {
                                return (
                                  <div key={`upcoming-${groupName}`} className={styles.raidCard} style={{ opacity: 0.55, cursor: 'not-allowed' }}>
                                    <CardBgImage src={upcoming.image} alt={groupName} className={styles.raidImage} />
                                    <div className={styles.raidOverlay} />
                                    <div className={styles.raidInfo}>
                                      <span className={styles.raidName}>{groupName}</span>
                                      <span className={styles.raidDifficulty}>{upcoming.label}</span>
                                    </div>
                                  </div>
                                );
                              }
                              if (!raid) {
                                return (
                                  <div key={`empty-${idx}`} className={`${styles.raidCard} ${styles.raidEmpty}`}>
                                    <div className={styles.emptySlot}>-</div>
                                  </div>
                                );
                              }

                              const difficulties = getAllDifficulties(groupName);
                              const difficulty = raid.name.startsWith(groupName) ? raid.name.slice(groupName.length).trim() : '';
                              const groupImage = raidGroupImages[groupName] || raid.image;
                              const newLabel = getRaidNewLabel(groupName);
                              const checked = isRaidChecked(char.name, raid.name);
                              const difficultyKey = `${char.name}-${groupName}`;
                              const isDifficultyOpen = difficultyOpenKey === difficultyKey;

                              return (
                                <div
                                  key={raid.name}
                                  className={`${styles.raidCard} ${checked ? styles.raidChecked : ''}`}
                                  onClick={() => toggleRaid(char.name, raid.name)}
                                >
                                  <CardBgImage src={groupImage} alt={groupName} className={styles.raidImage} />
                                  <div className={styles.raidOverlay} />
                                  <div className={styles.raidInfo}>
                                    {newLabel && <span className={styles.raidNewTag}>{newLabel}</span>}
                                    <span className={styles.raidName}>{groupName}</span>
                                    {difficulty && <span className={styles.raidDifficulty}>{difficulty}</span>}
                                    <span className={styles.raidLevel}>전투력 {raid.power.toLocaleString('ko-KR')}</span>
                                  </div>
                                  {checked && (
                                    <div
                                      className={`${styles.raidMoreBadge} ${charState.raidMoreGoldExclude?.[raid.name] ? styles.raidMoreBadgeActive : ''}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleRaidMoreGoldExclude(char.name, raid.name);
                                      }}
                                      title={charState.raidMoreGoldExclude?.[raid.name] ? '더보기 구매 중' : '더보기 미구매'}
                                    >
                                      더보기
                                    </div>
                                  )}
                                  {checked && (
                                    <div
                                      className={`${styles.raidGoldIcon} ${charState.raidGoldReceive?.[raid.name] !== false ? styles.raidGoldActive : styles.raidGoldInactive}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleRaidGoldReceive(char.name, raid.name);
                                      }}
                                      title={charState.raidGoldReceive?.[raid.name] !== false ? '골드 수령 중' : '골드 미수령'}
                                    >
                                      <Image src="/gold.webp" alt="골드" width={18} height={18} />
                                    </div>
                                  )}
                                  {checked && <div className={styles.raidCheck}>✓</div>}

                                  {/* 톱니바퀴 버튼 */}
                                  <button
                                    className={styles.gearBtn}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDifficultyOpenKey(isDifficultyOpen ? null : difficultyKey);
                                    }}
                                  >
                                    ⚙
                                  </button>

                                  {/* 난이도 선택 메뉴 */}
                                  {isDifficultyOpen && (
                                    <div className={styles.difficultyMenu} onClick={(e) => e.stopPropagation()}>
                                      {difficulties.map((diff) => {
                                        const diffName = diff.name.startsWith(groupName) ? (diff.name.slice(groupName.length).trim() || '기본') : (diff.name.split(' ').slice(1).join(' ') || '기본');
                                        const isSelected = diff.name === raid.name;
                                        return (
                                          <button
                                            key={diff.name}
                                            className={`${styles.difficultyOption} ${isSelected ? styles.selected : ''}`}
                                            onClick={() => {
                                              // 편집 구성이 있으면 카드 톱니로 바꾼 난이도도 구성에 반영 (자리 유지)
                                              if (hasCustomRaids) {
                                                persistCardRaidConfig(char.name, customRaids.map(n =>
                                                  getRaidGroupName(n) === groupName ? diff.name : n,
                                                ));
                                              }
                                              changeRaidDifficulty(char.name, raid.name, diff.name);
                                              setDifficultyOpenKey(null);
                                            }}
                                          >
                                            {diffName} ({diff.power.toLocaleString('ko-KR')})
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* 오른쪽 버튼 */}
                          {canScrollRight && (
                            <button
                              className={`${styles.raidNavBtn} ${styles.raidNavRight}`}
                              onClick={() => setRaidScrollIndex(prev => ({
                                ...prev,
                                [char.name]: Math.min(row1Groups.length - raidCount, (prev[char.name] || 0) + 1)
                              }))}
                            >
                              ›
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    </div>
                    <div className={styles.pcSection}>
                    {/* 주간 · 일일 카드 */}
                    {(() => {
                      type Row2Card = { id: string; render: () => React.ReactNode };
                      const row2Cards: Row2Card[] = [];

                      const isRepChar = char.name === representativeChar;
                      const [islandDef, worldBossDef] = EXPEDITION_CONTENTS;

                      // 원정대 공통 — 대표 캐릭터 카드에만
                      if (isRepChar) row2Cards.push({ id: `common-${islandDef.name}`, render: () => renderExpeditionCard(islandDef) });
                      if (isRepChar) row2Cards.push({ id: `common-${worldBossDef.name}`, render: () => renderExpeditionCard(worldBossDef) });

                      // 가디언 프론티어 (캐릭터 주간)
                      row2Cards.push({ id: 'frontier', render: () => (
                        <div className={`${styles.raidCard} ${charState.guardianFrontier ? styles.raidChecked : ''}`} onClick={() => toggleExtra(char.name, 'guardianFrontier')}>
                          <CardBgImage src={FRONTIER_IMAGE} alt={FRONTIER_LABEL} className={styles.raidImage} />
                          <div className={styles.raidOverlay} />
                          <div className={styles.raidInfo}>
                            <span className={styles.raidName}>{FRONTIER_LABEL}</span>
                          </div>
                          {/* 주간 보상은 완료한 단계와 고른 재료 묶음으로 정해진다 — 카드 아랫변 띠 두 줄: 재료 택1(장비 / 장신구) · 단계(− 숫자 +) */}
                          {(() => {
                            const stage = charState.guardianFrontierStage || 1;
                            const pick = charState.guardianFrontierPick || 'gear';
                            return (
                              <div className={`${styles.cardBar} ${styles.cardBarStack}`} onClick={(e) => e.stopPropagation()}>
                                <div className={styles.cardBarRow}>
                                  {FRONTIER_PICKS.map(p => (
                                    <button key={p.key} type="button" className={`${styles.cardBarBtn} ${pick === p.key ? styles.cardBarOn : ''}`} aria-pressed={pick === p.key} title={`재료 택1 — ${p.label}`} onClick={() => setFrontierOption(char.name, { guardianFrontierPick: p.key })}>
                                      {p.short}
                                    </button>
                                  ))}
                                </div>
                                <div className={styles.cardBarRow}>
                                  <button type="button" className={styles.cardBarStep} aria-label="완료 단계 내리기" disabled={stage <= 1} onClick={() => setFrontierOption(char.name, { guardianFrontierStage: stage - 1 })}>−</button>
                                  <b>{stage}단계</b>
                                  <button type="button" className={styles.cardBarStep} aria-label="완료 단계 올리기" disabled={stage >= FRONTIER_STAGE_MAX} onClick={() => setFrontierOption(char.name, { guardianFrontierStage: stage + 1 })}>+</button>
                                </div>
                              </div>
                            );
                          })()}
                          {charState.guardianFrontier && <div className={styles.raidCheck}>✓</div>}
                        </div>
                      )});

                      // 황금 나침반 — 카드는 하나. 누르면 보상 표 창이 뜬다. 캐릭터 보상은 캐릭터마다,
                      // 원정대 보상은 원정대에 하나라 대표 캐릭터 카드의 창에서만 탭으로 같이 고른다.
                      // 수요일 06시에 안 연 보상은 사라진다
                      row2Cards.push({ id: 'compass', render: () => {
                        const charDone = !!charState.goldenCompass;
                        const rosterDone = isRepChar && !!rosterCompassDoneKey(commonContent.checks);
                        const allDone = charDone && (!isRepChar || rosterDone);
                        return (
                          <div className={`${styles.raidCard} ${allDone ? styles.raidChecked : ''}`} onClick={() => setCompassOpen({ charName: char.name, part: 'character' })}>
                            <CardBgImage src={COMPASS_IMAGE} alt={COMPASS_LABEL} className={styles.raidImage} />
                            <div className={styles.raidOverlay} />
                            <div className={styles.raidInfo}>
                              <span className={styles.raidName}>{COMPASS_LABEL}</span>
                              <span className={styles.raidLevel}>
                                {isRepChar ? `캐릭터 ${charDone ? '완료' : '-'} · 원정대 ${rosterDone ? '완료' : '-'}` : '주 1회'}
                              </span>
                            </div>
                            {allDone && <div className={styles.raidCheck}>✓</div>}
                          </div>
                        );
                      } });

                      // 낙원
                      row2Cards.push({ id: 'paradise', render: () => (
                        <div className={`${styles.raidCard} ${charState.paradise ? styles.raidChecked : ''}`} onClick={() => toggleExtra(char.name, 'paradise')}>
                          <CardBgImage src="/content/paradise.webp" alt="낙원" className={styles.raidImage} />
                          <div className={styles.raidOverlay} />
                          <div className={styles.raidInfo}><span className={styles.raidName}>낙원</span></div>
                          {charState.paradise && <div className={styles.raidCheck}>✓</div>}
                        </div>
                      )});

                      // 2줄 편집 구성(기기 저장)이 있으면 그 구성·순서로 표시
                      // 2부 이전에 저장한 구성(균열 · 가토 · 모래시계가 들어 있는 것)은 버리고 기본 구성을 쓴다
                      const savedRow2 = cardRow2Config[char.name];
                      const row2Cfg = savedRow2?.some(id => LEGACY_ROW2_IDS.has(id)) ? undefined : savedRow2;
                      const row2Final = row2Cfg?.length
                        ? row2Cfg.map(id => row2Cards.find(c => c.id === id)).filter((c): c is Row2Card => !!c)
                        : row2Cards;
                      // 2줄은 다시 카드 자리만 쓴다 (모험가 의뢰는 카드 아래 전용 줄)
                      const r2Count = isDesktop ? 4 : 3;
                      const r2Start = Math.min(row2ScrollIndex[char.name] || 0, Math.max(0, row2Final.length - r2Count));
                      const visibleR2 = row2Final.slice(r2Start, r2Start + r2Count);
                      // 빈 슬롯 채우기
                      while (visibleR2.length < r2Count) visibleR2.push({ id: `empty-${visibleR2.length}`, render: () => <div className={`${styles.raidCard} ${styles.raidEmpty}`}><div className={styles.emptySlot}>-</div></div> });
                      const canR2Left = r2Start > 0;
                      const canR2Right = r2Start + r2Count < row2Final.length;

                      return (
                        <div className={styles.raidRowWrapper}>
                          {canR2Left && <button className={`${styles.raidNavBtn} ${styles.raidNavLeft}`} onClick={() => setRow2ScrollIndex(prev => ({ ...prev, [char.name]: Math.max(0, (prev[char.name] || 0) - 1) }))}>‹</button>}
                          <div className={styles.itemRow}>
                            {visibleR2.map(card => <div key={card.id} style={{flex:1}}>{card.render()}</div>)}
                          </div>
                          {canR2Right && <button className={`${styles.raidNavBtn} ${styles.raidNavRight}`} onClick={() => setRow2ScrollIndex(prev => ({ ...prev, [char.name]: (prev[char.name] || 0) + 1 }))}>›</button>}
                        </div>
                      );
                    })()}
                    </div>
                {/* 모험가 의뢰 — 받은 보상을 골라 센다.
                    왼쪽 '오늘 한 의뢰' 칸(기본 5, 프로필의 아르케 · 아제나를 켜면 금색 6 · 7칸)에 받은 보상 그림이 차례로 채워지고, 채워진 칸을 누르면 그 한 번이 취소된다.
                    가운데 보상 목록은 누르면 한 번 추가. 오른쪽은 휴게 보너스 — 기본 0, 직접 넣은 값에서 의뢰를 체크할 때마다 1개씩 준다(5회까지, 자동 충전 없음) */}
                {(() => {
                  const savedCfg = cardRow2Config[char.name];
                  const cfg = savedCfg?.some(id => LEGACY_ROW2_IDS.has(id)) ? undefined : savedCfg;
                  if (cfg?.length && !cfg.includes('quest')) return null;
                  const gameDayIdx = gameDayOfWeek === null ? null : WEEKLY_DAY_MAP[gameDayOfWeek];
                  // 보고 있는 요일 — 고르지 않았으면 오늘. 아직 오지 않은 요일도 고를 수 있다
                  const selIdx = gameDayIdx === null ? null : (questDaySel[char.name] ?? gameDayIdx);
                  const orderKey = `${char.name}|${selIdx}`;
                  const picks: Record<string, number> = selIdx === null ? {} : (charState.questPicks?.[selIdx] || {});
                  const total = questPickTotal(picks);
                  const questMax = QUEST_DAILY + (arkeOn ? 1 : 0) + (azenaOn[char.name] ? 1 : 0);
                  const slotCount = Math.max(questMax, total); // 축복을 끈 뒤에도 이미 체크한 칸은 보이게
                  const full = total >= questMax;
                  const grade = rewardGradeOf(char.combatPower);
                  const rest = questRestTimeline(charState.questRest, questNormalCounts(charState.questPicks));
                  // 칸의 휴게 표시는 보고 있는 요일 기준, 남은 휴게 보너스(− +)는 항상 오늘 기준
                  const restUsed = selIdx === null ? 0 : rest.used[selIdx];
                  const restLeft = gameDayIdx === null ? 0 : rest.start[gameDayIdx] - rest.used[gameDayIdx];
                  // 받은 보상을 한 번에 한 칸씩 펼친다 (보상표 순서, 표에 없는 키는 뒤에 그림 없이)
                  const done: { key: string; label: string; image: string; gold?: boolean }[] = [
                    ...QUEST_REWARDS.flatMap(r => new Array(picks[r.key] || 0).fill(r)),
                    ...Object.keys(picks).filter(k => !QUEST_REWARDS.some(r => r.key === k)).flatMap(k => new Array(picks[k] || 0).fill({ key: k, label: '의뢰', image: '' })),
                  ];
                  return (
                    <div className={`${styles.pcSection} ${styles.questStrip}`}>
                      {/* 왼쪽 — 윗줄: 이름 · 횟수 · 휴게 / 아랫줄: 오늘 한 의뢰 칸 */}
                      <div className={styles.questLeft}>
                        <div className={styles.questHead}>
                          {/* 이번 주 요일(수 ~ 화) — 그날 받은 횟수로 칠해진다: 다 함(5회 이상) = 초록 / 하는 중 = 주황 / 지나갔는데 안 함 = 회색.
                                오늘 칸은 굵은 테두리 — 누르면 마지막에 받은 보상 하나를 취소한다.
                                데스크톱은 이름표 옆의 작은 칸 7개, 모바일은 '오늘 한 의뢰' 칸 자리(7칸)에 크게 선다 */}
                          <div className={styles.questDays}>
                            {WEEK_DAY_NAMES.map((d, i) => {
                              const n = questPickTotal(charState.questPicks?.[i]);
                              const isToday = i === gameDayIdx;
                              const isSel = i === selIdx;
                              const state = n >= QUEST_DAILY ? styles.questDayDone : n > 0 ? styles.questDayPart : gameDayIdx !== null && i < gameDayIdx ? styles.questDayMiss : '';
                              const cls = `${styles.questDay} ${state} ${isToday ? styles.questDayToday : ''} ${isSel ? styles.questDaySel : ''}`;
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  className={cls}
                                  disabled={gameDayIdx === null}
                                  aria-pressed={isSel}
                                  title={isSel ? `${d}요일 — ${n}회 · 한 번 더 누르면 마지막에 받은 보상 하나를 취소` : `${d}요일 — ${n}회 · 누르면 그날 받은 보상을 봅니다`}
                                  aria-label={`${d}요일 ${n}회${isToday ? ' (오늘)' : ''}`}
                                  onClick={() => {
                                    // 다른 요일 — 그날로 옮겨 본다
                                    if (!isSel) { setQuestDaySel(prev => ({ ...prev, [char.name]: i })); return; }
                                    // 보고 있는 요일을 한 번 더 — 마지막에 받은 보상부터 하나 취소. 순서를 모르면(새로 들어온 화면) 받은 것 중 하나
                                    const order = questPickOrderRef.current[orderKey] || [];
                                    let key: string | undefined;
                                    while (order.length && !key) { const k = order.pop()!; if ((picks[k] || 0) > 0) key = k; }
                                    key = key ?? Object.keys(picks).find(k => (picks[k] || 0) > 0);
                                    if (key) changeQuestPick(char.name, i, key, -1);
                                  }}
                                >
                                  <span>{d}</span>{n > 0 && <b>{n}</b>}
                                </button>
                              );
                            })}
                          </div>
                          {gameDayIdx !== null && (
                            <div className={`${styles.questRest} ${restOpenChar === char.name ? styles.questRestOpen : ''}`} title="휴게 보너스 — 게임에 보이는 값을 − + 로 넣으면, 의뢰를 체크할 때마다 1개씩 줄어듭니다 (최대 10개)">
                              {/* 모바일 — 의뢰 칸 옆 한 칸짜리 버튼(물약 그림 + 남은 개수). 누르면 − + 조절 창이 뜬다. 데스크톱에서는 안 보인다 */}
                              <button
                                type="button"
                                className={styles.questRestCell}
                                aria-label={`휴게 보너스 ${restLeft}개 — 눌러서 조절`}
                                aria-expanded={restOpenChar === char.name}
                                onClick={() => setRestOpenChar(restOpenChar === char.name ? null : char.name)}
                              >
                                <StaticIcon src="/rest-potion.webp" alt="" width={28} height={28} />
                                <em>{restLeft}</em>
                              </button>
                              <span className={styles.questRestCtl}>
                                <StaticIcon src="/rest-potion.webp" alt="휴게 보너스" width={20} height={20} />
                                <button type="button" aria-label="휴게 보너스 줄이기" disabled={restLeft <= 0} onClick={() => setQuestRestNow(char.name, gameDayIdx, restLeft - QUEST_REST_STEP)}>−</button>
                                <b>{restLeft}</b>
                                <button type="button" aria-label="휴게 보너스 늘리기" disabled={restLeft >= QUEST_REST_MAX} onClick={() => setQuestRestNow(char.name, gameDayIdx, restLeft + QUEST_REST_STEP)}>+</button>
                              </span>
                            </div>
                          )}
                        </div>
                        <div className={styles.questSlots}>
                          {Array.from({ length: slotCount }, (_, i) => {
                            const r = done[i];
                            const bonus = i >= QUEST_DAILY; // 축복으로 늘어난 칸
                            const cls = `${styles.questSlot} ${bonus ? styles.questSlotBonus : ''}`;
                            if (!r) return <span key={i} className={cls} title={bonus ? '축복 추가 의뢰' : `${i + 1}번째 의뢰`}>{i + 1}</span>;
                            return (
                              <button
                                key={i}
                                type="button"
                                className={`${cls} ${styles.questSlotOn}`}
                                title={`${r.label} — 누르면 취소`}
                                aria-label={`${r.label} 취소`}
                                onClick={() => { if (selIdx !== null) changeQuestPick(char.name, selIdx, r.key, -1); }}
                              >
                                {r.image
                                  ? <StaticIcon src={r.image} alt="" width={34} height={34} className={styles.questIcon} style={r.gold ? { filter: BOUND_GOLD_FILTER } : undefined} />
                                  : '✓'}
                                {i < restUsed && <StaticIcon src="/rest-potion.webp" alt="휴게 보너스 적용" width={18} height={18} className={styles.questSlotRest} />}
                                <span className={styles.questSlotX} aria-hidden="true">×</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {/* 오른쪽 — 보상 목록 7 × 2(13종). 누르면 한 번 추가 */}
                      <div className={styles.questRewards}>
                        {QUEST_REWARDS.map(r => {
                          const amountText = grade != null ? (r.texts?.[grade] ?? r.amounts[grade]?.toLocaleString()) : undefined;
                          return (
                            <button
                              key={r.key}
                              type="button"
                              className={styles.questRewardBtn}
                              disabled={selIdx === null || full}
                              title={amountText ? `${r.label} ${amountText}` : r.label}
                              aria-label={`${r.label} 받음`}
                              onClick={() => {
                                if (selIdx === null) return;
                                (questPickOrderRef.current[orderKey] ||= []).push(r.key);
                                changeQuestPick(char.name, selIdx, r.key, 1, questMax);
                              }}
                            >
                              <StaticIcon src={r.image} alt="" width={32} height={32} className={styles.questIcon} style={r.gold ? { filter: BOUND_GOLD_FILTER } : undefined} />
                              {/* 오늘 받은 개수 — 모바일에서만 보인다(데스크톱은 왼쪽 칸에 그림이 찬다) */}
                              {(picks[r.key] || 0) > 0 && <em className={styles.questRewardCount}>{picks[r.key]}</em>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                    </div>
                    {/* 주간 수급량 — 간소화(2026-12-26): 레이드 · 주간 두 줄 오른쪽의 좁은 칸. 체크한 레이드의 재료 합계 + 이번 주 받은 모험가 의뢰 보상 + 골드(일반 · 귀속 · 추가 · 총).
                        예전엔 카드 밖 옆 상자에 레이드별로 나눠 적었다 */}
                    {char.itemLevel >= 1640 && (() => {
                      // 체크한 관문의 클리어 보상 + (더보기를 산 레이드는) 더보기 보상을 재료별로 합친다
                      const amountMap: Record<number, number> = {};
                      // 모험가 의뢰로 받은 파괴석 · 수호석은 레이드 재료와 같은 칸에 합치고, 나머지(마력핵 · 각인 비법서)는 뒤에 따로 붙인다
                      const QUEST_MAT_ID: Record<string, number> = {
                        destruction: MATERIAL_IDS.LIFE_DESTRUCTION_STONE,
                        guardian: MATERIAL_IDS.LIFE_GUARDIAN_STONE,
                      };
                      questSupply.items.forEach(q => {
                        const id = QUEST_MAT_ID[q.key];
                        if (id) amountMap[id] = (amountMap[id] || 0) + q.amount;
                      });
                      // 레이드 재료 칸에 없는 보상(마력핵 · 조율석 · 광휘의 보석 · 각인서 …)은 뒤에 따로 붙인다.
                      // 모험가 의뢰 · 가디언 프론티어 · 월드 보스에서 같은 재료가 나오면 그림 기준으로 한 칸에 합친다
                      const extraMap = new Map<string, { id: string; amount: number; name: string; image: string }>();
                      const addExtra = (name: string, image: string, amount: number) => {
                        if (amount <= 0) return;
                        const hit = extraMap.get(image);
                        if (hit) hit.amount += amount;
                        else extraMap.set(image, { id: `extra-${image}`, amount, name, image });
                      };
                      questSupply.items.filter(q => !QUEST_MAT_ID[q.key]).forEach(q => addExtra(q.label, q.image, q.amount));
                      // 가디언 프론티어(체크했을 때) — 완료한 단계의 주간 보상: 광휘의 보석 + 고른 재료 묶음
                      // 월드 보스(대표 캐릭터 카드, 체크했을 때) — 대표 캐릭터 전투력 단계 × 팀 순위 배수
                      const PART2_MAT_ID = { destruction: MATERIAL_IDS.LIFE_DESTRUCTION_STONE, guardian: MATERIAL_IDS.LIFE_GUARDIAN_STONE };
                      [
                        ...(charState.guardianFrontier
                          ? frontierWeeklySupply(charState.guardianFrontierStage || 1, charState.guardianFrontierPick || 'gear')
                          : []),
                        ...frontierFirst.items,
                        ...(worldBossChecked && worldBossGrade != null ? worldBossSupply(worldBossGrade, commonContent.worldBossMult || 1) : []),
                      ].forEach(it => {
                        if (it.mat) amountMap[PART2_MAT_ID[it.mat]] = (amountMap[PART2_MAT_ID[it.mat]] || 0) + it.amount;
                        else addExtra(it.label, it.image, it.amount);
                      });
                      [...compassChar.items, ...compassRoster.items].forEach(it => addExtra(it.label, it.image, it.amount));
                      const questMats = [...extraMap.values()];
                      Object.entries(charState.raids).forEach(([raidName, gates]) => {
                        const buyMore = charState.raidMoreGoldExclude?.[raidName] === true;
                        gates.forEach((checked, i) => {
                          if (!checked) return;
                          const gateNum = i + 1;
                          const add = (materials: { itemId: number; amount: number }[] | undefined) => {
                            for (const mat of materials || []) {
                              if (mat.itemId === 0 || mat.amount === 0) continue;
                              amountMap[mat.itemId] = (amountMap[mat.itemId] || 0) + mat.amount;
                            }
                          };
                          add(raidClearRewards.find(r => r.raidName === raidName && r.gate === gateNum)?.materials);
                          if (buyMore) add(raidRewards.find(r => r.raidName === raidName && r.gate === gateNum)?.materials);
                        });
                      });
                      const mats = Object.entries(amountMap)
                        .filter(([id, amt]) => amt > 0 && !!itemIdInfoRef[Number(id)])
                        .map(([id, amt]) => ({ id, amount: amt, ...itemIdInfoRef[Number(id)] }))
                        .concat(questMats);
                      return (
                        <aside className={styles.pcSupply}>
                          <div className={styles.pcLabelRow}><span className={styles.pcLabel}>주간 수급량</span></div>
                          {mats.length > 0 && (
                            <div className={styles.pcMats}>
                              {mats.map(m => (
                                <span key={m.id} className={styles.pcGoldItem} title={m.name}>
                                  <StaticIcon src={m.image} alt={m.name} width={22} height={22} className={styles.pcMatIcon} />
                                  <b>{m.amount.toLocaleString()}</b>
                                </span>
                              ))}
                            </div>
                          )}
                          <div className={styles.pcGoldRow}>
                            <span className={styles.pcGoldItem} title="일반 골드">
                              <Image src="/gold.webp" alt="일반" width={18} height={18} />
                              <b>{charFree.toLocaleString()}</b>
                            </span>
                            <span className={styles.pcGoldItem} title="귀속 골드" style={{ color: BOUND_GOLD_TEXT }}>
                              <Image src="/gold.webp" alt="귀속" width={18} height={18} style={{ filter: BOUND_GOLD_FILTER }} />
                              <b>{charBound.toLocaleString()}</b>
                            </span>
                          </div>
                          <div className={styles.pcGoldTotal}>
                            <span>총 획득</span>
                            <span><b>{charGold.toLocaleString()}</b>G</span>
                          </div>
                        </aside>
                      );
                    })()}
                    </div>
                  </div>
                </div>
              </div>

              </div>
              {/* 모바일 인-콘텐츠 광고 — 얇은 띠(320×100). 캐릭터 3명마다 1개, 최대 3자리(9명분).
                  캐릭터가 3명 미만이면 마지막 캐릭터 아래 1개. (2026-10-30: 300×250 을 2명마다 4자리까지
                  붙이던 걸 줄였다 — 카드 사이마다 큰 광고가 끼어 숙제 체크가 끊겼다) */}
              {(() => {
                const n = displayCharacters.length;
                const adSlot =
                  n < 3 ? (charIdx === n - 1 ? 0 : -1)
                    : charIdx % 3 === 2 ? (charIdx - 2) / 3
                      : -1;
                if (adSlot < 0 || adSlot > 2) return null;
                return (
                  <div className="d-block d-lg-none my-2">
                    <AdBanner index={adSlot} />
                  </div>
                );
              })()}
              </Fragment>
            );
          })}
        </div>

        {/* 더보기 버튼 */}
        {characters.length > CARD_SHOW_COUNT && (
          <div className="text-center mt-3">
            <Button
              variant="outline-secondary"
              size="sm"
              onClick={() => setShowAllCharacters(!showAllCharacters)}
            >
              {showAllCharacters ? '접기' : `더보기 (+${characters.length - CARD_SHOW_COUNT})`}
            </Button>
          </div>
        )}

        {/* 원정대 맨 끝(데스크톱) — 골드 기록 차트(상단 골드 요약을 눌렀을 때와 같은 것) + 옆에 300×250 광고.
            모바일은 차트가 위쪽 원정대 줄 아래에 이미 있다 */}
        {isDesktop && characters.length > 0 && (
          <div className={styles.endRow}>
            <div className={styles.endChart}>
              <WeeklyGoldChart
                history={weeklyGoldHistory}
                currentWeek={{ total: totalGold, free: totalGoldSplit.free, bound: totalGoldSplit.bound }}
              />
            </div>
            <div className={styles.endAd}>
              <DesktopBannerAd />
            </div>
          </div>
        )}

        {/* 안내 문구 */}
        {characters.length > 0 && !isDemo && (
          <div className={styles.notice}>
            <p>매주 수요일 06:00 이후 첫 접속 시 이전 주 골드가 자동 저장됩니다.</p>
            <p>레이드 체크 후 상단의 '저장하기' 버튼을 눌러야 변경사항이 반영됩니다.</p>
            <p>아바타 변경이 안될 시 인게임에서 아바타 해제 → 영지 이동 → 아바타 재장착 → 영지 밖 이동 후 다시 시도해주세요.</p>
          </div>
        )}

        {/* 카드 편집 모달 — 1줄(레이드)·2줄(일일·주간) 구성·순서, 이 기기에만 저장 */}
        {raidEditChar && (() => {
          const visibleCount = isDesktop ? 4 : 3;
          const row2Defs = getRow2Defs(raidEditChar);

          // 슬롯 스트립 공용 렌더 — 앞 visibleCount개는 카드에 바로 보임, 이후는 ‹ ›로 넘겨서
          const renderSlots = (
            list: string[],
            apply: (next: string[]) => void,
            labelOf: (n: string) => { name: string; sub?: string },
          ) => (
            <div className={styles.raidEditStrip}>
              {list.map((name, i) => {
                const { name: main, sub } = labelOf(name);
                return (
                  <Fragment key={name}>
                    <div className={`${styles.raidEditSlot} ${i < visibleCount ? styles.raidEditSlotVisible : ''}`}>
                      <span className={styles.raidEditSlotNum}>{i + 1}</span>
                      <span className={styles.raidEditSlotName}>{main}</span>
                      <span className={styles.raidEditSlotDiff}>{sub || ''}</span>
                      <span className={styles.raidEditSlotBtns}>
                        <button
                          disabled={i === 0}
                          onClick={() => {
                            const next = [...list];
                            [next[i - 1], next[i]] = [next[i], next[i - 1]];
                            apply(next);
                          }}
                        >
                          ‹
                        </button>
                        <button
                          disabled={i === list.length - 1}
                          onClick={() => {
                            const next = [...list];
                            [next[i + 1], next[i]] = [next[i], next[i + 1]];
                            apply(next);
                          }}
                        >
                          ›
                        </button>
                        <button onClick={() => apply(list.filter(n => n !== name))}>×</button>
                      </span>
                    </div>
                  </Fragment>
                );
              })}
              {list.length === 0 && <div className={styles.raidEditEmpty}>선택된 항목이 없습니다</div>}
            </div>
          );

          return (
            <Modal show onHide={() => setRaidEditChar(null)} centered scrollable>
              <Modal.Header closeButton>
                <Modal.Title as="div" className={styles.raidEditTitle}>{raidEditChar.name} 카드 편집</Modal.Title>
              </Modal.Header>
              <Modal.Body>
                <div className={styles.raidEditHint}>
                  번호 순서대로 카드에 표시됩니다. 색 테두리 항목({visibleCount}개)은 카드에 바로 보이고,
                  나머지는 카드에서 ‹ ›로 넘겨 봅니다. 변경은 즉시 반영되며 이 기기에만 저장됩니다.
                </div>

                {/* ── 1줄: 레이드 ── */}
                <div className={styles.raidEditSectionTitle}>
                  <span className={styles.raidEditRowBadge}>1줄</span> 레이드
                </div>
                {renderSlots(
                  raidEditList,
                  next => applyRaidEditList(raidEditChar.name, next),
                  n => {
                    const diff = getRaidDifficultyLabel(n);
                    return { name: getRaidGroupName(n), sub: diff === n ? undefined : diff };
                  },
                )}
                <div className={styles.raidEditListTitle}>레이드 추가 · 난이도 변경</div>
                <div className={styles.raidEditGroupList}>
                  {RAID_EDIT_GROUPS.map(({ group, entries }) => {
                    const selectedName = raidEditList.find(n => getRaidGroupName(n) === group);
                    return (
                      <div key={group} className={styles.raidEditGroupRow}>
                        <span className={styles.raidEditGroupName}>{group}</span>
                        <div className={styles.raidEditDiffs}>
                          {entries.map(r => {
                            const diffLabel = getRaidDifficultyLabel(r.name);
                            const active = selectedName === r.name;
                            return (
                              <button
                                key={r.name}
                                className={`${styles.raidEditDiffBtn} ${active ? styles.raidEditDiffActive : ''}`}
                                onClick={() => {
                                  let next: string[];
                                  if (active) next = raidEditList.filter(n => n !== r.name);
                                  else if (selectedName) next = raidEditList.map(n => (n === selectedName ? r.name : n));
                                  else next = [...raidEditList, r.name];
                                  applyRaidEditList(raidEditChar.name, next);
                                }}
                              >
                                {diffLabel === r.name ? '단일' : diffLabel} <span className={styles.raidEditDiffLv}>{r.power.toLocaleString('ko-KR')}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* ── 2줄: 일일·주간 ── */}
                <div className={styles.raidEditSectionDivider} />
                <div className={styles.raidEditSectionTitle}>
                  <span className={styles.raidEditRowBadge}>2줄</span> 일일·주간
                </div>
                {renderSlots(
                  row2EditList,
                  next => applyRow2EditList(raidEditChar.name, next),
                  id => ({ name: row2Defs.find(d => d.id === id)?.label || id }),
                )}
                <div className={styles.raidEditListTitle}>항목 추가 · 제거</div>
                <div className={styles.raidEditDiffs}>
                  {row2Defs.map(d => {
                    const active = row2EditList.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        className={`${styles.raidEditDiffBtn} ${active ? styles.raidEditDiffActive : ''}`}
                        onClick={() =>
                          applyRow2EditList(
                            raidEditChar.name,
                            active ? row2EditList.filter(x => x !== d.id) : [...row2EditList, d.id],
                          )
                        }
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </Modal.Body>
              <Modal.Footer>
                <button
                  className={styles.raidEditResetBtn}
                  onClick={() => {
                    persistCardRaidConfig(raidEditChar.name, null);
                    persistCardRow2Config(raidEditChar.name, null);
                    setRaidEditList(buildAutoRaidList(raidEditChar));
                    setRow2EditList(getRow2Defs(raidEditChar).map(d => d.id));
                  }}
                >
                  기본 구성으로 되돌리기
                </button>
                <Button size="sm" variant="primary" onClick={() => setRaidEditChar(null)}>완료</Button>
              </Modal.Footer>
            </Modal>
          );
        })()}

        {/* 캐릭터 등록 (2단계: 검색 → 구성) · 원정대 편집 — 같은 구성 화면(rosterEditor)을 쓴다 */}
        {!isDemo && (() => {
          const picked = selectedCharOrder.filter(n => selectedCharNames.has(n));
          const others = allSiblings.filter(c => !selectedCharNames.has(c.name));
          // 구성 화면 — 왼쪽: 숙제에 올릴 캐릭터(순서 · 골드 · 대표 · 빼기), 오른쪽: 원정대의 나머지 캐릭터(누르면 추가)
          const rosterEditor = (
            <div className={styles.rosterCols}>
              <section className={styles.rosterCol}>
                <div className={styles.rosterColHead}>
                  <b>숙제 캐릭터</b>
                  <span>{picked.length}명</span>
                  <span className={styles.rosterGoldCount}>
                    <Image src="/gold.webp" alt="" width={14} height={14} />
                    골드 {selectedGoldNames.size}/{GOLD_CHAR_MAX}
                  </span>
                </div>
                {picked.length === 0 ? (
                  <div className={styles.rosterEmpty}>오른쪽에서 캐릭터를 눌러 추가하세요</div>
                ) : (
                  <div className={styles.rosterList}>
                    {picked.map((name, idx) => {
                      const char = allSiblings.find(c => c.name === name);
                      if (!char) return null;
                      const isRep = selectedRepChar === name;
                      const isGold = selectedGoldNames.has(name);
                      return (
                        <div key={name} className={styles.rosterRow}>
                          <span className={styles.rosterMove}>
                            <button type="button" onClick={() => moveCharOrder(name, -1)} disabled={idx === 0} aria-label="위로">▲</button>
                            <button type="button" onClick={() => moveCharOrder(name, 1)} disabled={idx === picked.length - 1} aria-label="아래로">▼</button>
                          </span>
                          <span className={styles.rosterNum}>{idx + 1}</span>
                          <span className={styles.rosterInfo}>
                            <b>{char.name}</b>
                            <small>{char.class} · Lv.{char.itemLevel.toFixed(0)}</small>
                          </span>
                          <button
                            type="button"
                            className={`${styles.rosterChip} ${isGold ? styles.rosterChipGold : ''}`}
                            onClick={() => toggleGoldChar(name)}
                            disabled={!isGold && selectedGoldNames.size >= GOLD_CHAR_MAX}
                            aria-pressed={isGold}
                            title={isGold ? '골드 획득 캐릭터' : '골드 지정 밖 — 레이드 골드 전부 귀속'}
                          >
                            <Image src="/gold.webp" alt="" width={15} height={15} style={isGold ? undefined : { filter: 'grayscale(1)', opacity: 0.5 }} />
                            골드
                          </button>
                          <button
                            type="button"
                            className={`${styles.rosterChip} ${isRep ? styles.rosterChipRep : ''}`}
                            onClick={() => setSelectedRepChar(isRep ? '' : name)}
                            aria-pressed={isRep}
                          >
                            대표
                          </button>
                          <button type="button" className={styles.rosterRemove} onClick={() => toggleCharacterSelection(name)} aria-label={`${char.name} 빼기`} title="숙제에서 빼기">×</button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className={styles.rosterNote}>골드로 지정하지 않은 캐릭터는 레이드 골드가 전부 귀속으로 계산됩니다.</p>
              </section>

              <section className={styles.rosterCol}>
                <div className={styles.rosterColHead}>
                  <b>원정대 캐릭터</b>
                  <span>{others.length}명</span>
                </div>
                {others.length === 0 ? (
                  <div className={styles.rosterEmpty}>모든 캐릭터를 추가했습니다</div>
                ) : (
                  <div className={styles.rosterList}>
                    {others.map((char) => {
                      const tooLow = char.itemLevel < 1640;
                      return (
                        <button
                          key={char.name}
                          type="button"
                          className={`${styles.rosterRow} ${styles.rosterAddRow}`}
                          onClick={() => toggleCharacterSelection(char.name)}
                          disabled={tooLow}
                        >
                          <span className={styles.rosterAdd} aria-hidden="true">+</span>
                          <span className={styles.rosterInfo}>
                            <b>{char.name}</b>
                            <small>{char.class} · Lv.{char.itemLevel.toFixed(0)}{tooLow && ' (1640 미만)'}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          );
          const expLabel = activeExpedition > 1 ? ` ${activeExpedition}` : '';
          return (
            <>
              <Sheet
                open={showRegisterModal}
                onClose={closeRegisterModal}
                wide={registerStep === 2}
                title={registerStep === 1 ? `캐릭터 등록${activeExpedition > 1 ? ` · 원정대 ${activeExpedition}` : ''}` : `원정대${expLabel} 구성`}
                footer={registerStep === 1 ? (
                  <>
                    <span className={styles.sheetFootSpace} />
                    <button type="button" className={styles.sheetBtn} onClick={closeRegisterModal}>취소</button>
                    <button type="button" className={`${styles.sheetBtn} ${styles.sheetBtnPrimary}`} onClick={handleSearchSiblings} disabled={isSearching || !registerName.trim()}>
                      {isSearching ? <Spinner animation="border" size="sm" /> : '검색'}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className={styles.sheetBtn} onClick={() => setRegisterStep(1)}>뒤로</button>
                    <span className={styles.sheetFootSpace} />
                    <button type="button" className={`${styles.sheetBtn} ${styles.sheetBtnPrimary}`} onClick={handleRegister} disabled={isRegistering || selectedCharNames.size === 0}>
                      {isRegistering ? <Spinner animation="border" size="sm" /> : `${selectedCharNames.size}명 등록`}
                    </button>
                  </>
                )}
              >
                {registerStep === 1 ? (
                  <label className={styles.sheetField}>
                    <span>캐릭터 이름</span>
                    <input
                      type="text"
                      placeholder="캐릭터 이름을 입력하세요"
                      value={registerName}
                      autoFocus
                      onChange={(e) => setRegisterName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearchSiblings()}
                    />
                    <small>입력한 캐릭터의 원정대 전체가 검색됩니다.</small>
                  </label>
                ) : rosterEditor}
                {registerError && <div className={styles.sheetError}>{registerError}</div>}
              </Sheet>

              <Sheet
                open={showEditModal}
                onClose={() => setShowEditModal(false)}
                wide
                title={`원정대${expLabel} 편집`}
                meta={
                  <button type="button" className={styles.sheetBtn} onClick={handleRefreshRoster} disabled={isRefreshingRoster} title="게임에서 캐릭터를 지우거나 새로 만들었다면 원정대를 갱신하세요">
                    {isRefreshingRoster ? <Spinner animation="border" size="sm" /> : '원정대 갱신'}
                  </button>
                }
                footer={
                  <>
                    <button type="button" className={`${styles.sheetBtn} ${styles.sheetBtnDanger}`} onClick={handleDeleteExpedition} disabled={isRegistering}>원정대 삭제</button>
                    <span className={styles.sheetFootSpace} />
                    <button type="button" className={styles.sheetBtn} onClick={() => setShowEditModal(false)}>취소</button>
                    <button type="button" className={`${styles.sheetBtn} ${styles.sheetBtnPrimary}`} onClick={handleEditSave} disabled={isRegistering || selectedCharNames.size === 0 || allSiblings.length === 0}>
                      {isRegistering ? <Spinner animation="border" size="sm" /> : '저장'}
                    </button>
                  </>
                }
              >
                {rosterMessage && <div className={styles.sheetInfo}>{rosterMessage}</div>}
                {allSiblings.length === 0
                  ? <div className={styles.rosterEmpty}>원정대 정보가 없습니다. 캐릭터를 다시 등록해주세요.</div>
                  : rosterEditor}
              </Sheet>
            </>
          );
        })()}

        {/* 닉네임 미설정 시 모달 */}
        {!isDemo && userProfile && !userProfile.nickname && <NicknameModal />}

      </Container>
    </div>
  );
}
