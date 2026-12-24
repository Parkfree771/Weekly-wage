'use client';

import { useState, useEffect, useCallback, useRef, useMemo, Fragment } from 'react';
import { Container, Card, Button, Form, Spinner, Alert, Modal } from 'react-bootstrap';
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

// 하위 호환용 alias
const Image = NextImage;
import { useAuth } from '@/contexts/AuthContext';
import { refreshCharacter, updateCharacterImages } from '@/lib/user-service';
import NicknameModal from '@/components/auth/NicknameModal';
import AdBanner from '@/components/ads/AdBanner';
import DesktopBannerAd from '@/components/ads/DesktopBannerAd';
import GemEvolutionCard from '@/components/GemEvolutionCard';
import GoldSplitBar from '@/components/GoldSplitBar';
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
  DailyContentState,
  getRaidGroupName,
  raidGroupImages,
  raidGroupShortNames,
  createEmptyWeeklyState,
  getRaidsForLevel,
  needsWeeklyReset,
  resetWeeklyChecklist,
  getWeekLabel,
  getCurrentWeekStart,
  getThisWeekWednesday6AM,
} from '@/types/user';
import {
  ActivityLog, loadActivityLog, persistActivityLog, withActivity, withActivityRemovedThisWeek,
  todayGameDateKey, weekDayDateKey, mergeCloudActivityLog, unpackActivityLog,
  encodeRaidLogValue, encodeSandLogValue, encodeCommonLogValue,
  packForUpload, markLogSynced,
} from '@/lib/activity-log';
// 콘텐츠 수치·라벨은 전부 단일 원본 테이블(data/rewardTable.ts) 파생을 쓴다
import {
  syncLogWithState, RAID_CARD_IMAGES, getRaidDifficultyLabel,
  getCommonContents, getSandOfTimeRewards, getCurrentGuardian,
  getChaosDungeonLabel, getGuardianRaidLabel, getChaosTierLabel, getGuardianTierLabel,
  getChaosDailyReward, getGuardianDailyReward,
  COMMON_CONTENT_MATERIALS_BY_LEVEL, valueActivityEntry,
} from '@/lib/weekly-rewards';
import { eventTierOf, SAND_GEM_TO_LV1 } from '@/data/rewardTable';
import dynamic from 'next/dynamic';
const WeeklyGoldChart = dynamic(() => import('@/components/WeeklyGoldChart'), { ssr: false });
const HomeworkCalendar = dynamic(() => import('@/components/HomeworkCalendar'), { ssr: false });
const ContentValueModal = dynamic(() => import('@/components/ContentValueModal'), { ssr: false });
import type { ContentValueTarget } from '@/components/ContentValueModal';
import styles from './mypage.module.css';
import { getGoldCharNames, GOLD_CHAR_MAX } from '@/lib/gold-chars';

// 원정대 등록 시 자동 선택 수 · 카드 기본 노출 수 (더 있으면 더보기)
const AUTO_SELECT_COUNT = 10;
const CARD_SHOW_COUNT = 10;

// 카드 i 버튼 아이콘 — 글자 i 는 폰트마다 원 안에서 위치가 어긋나 SVG 로 그린다(점+기둥이 상하 중앙)
const INFO_ICON = (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <circle cx="6" cy="2.5" r="1.25" fill="currentColor" />
    <rect x="5" y="5" width="2" height="5.75" rx="1" fill="currentColor" />
  </svg>
);

// 레이드 그룹별 가능한 난이도 가져오기
function getAvailableDifficulties(groupName: string, itemLevel: number) {
  const availableRaids = getRaidsForLevel(itemLevel);
  return availableRaids
    .filter(raid => getRaidGroupName(raid.name) === groupName)
    .sort((a, b) => b.level - a.level); // 높은 난이도 순
}

// 모든 레이드 그룹 가져오기 (레벨에 맞는)
function getAllRaidGroups(itemLevel: number) {
  const availableRaids = getRaidsForLevel(itemLevel);
  const groups: string[] = [];

  availableRaids.forEach(raid => {
    const groupName = getRaidGroupName(raid.name);
    if (!groups.includes(groupName)) {
      groups.push(groupName);
    }
  });

  return groups;
}

// 그룹의 전체 난이도 (레벨 필터 없음) — 카드 레이드 편집 구성에서는 캐릭터 레벨과
// 무관하게 사용자가 지정한 난이도를 그대로 보여줘야 한다
function getAllDifficulties(groupName: string) {
  return raids
    .filter(raid => getRaidGroupName(raid.name) === groupName)
    .sort((a, b) => b.level - a.level);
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
    entries: [...entries].sort((a, b) => b.level - a.level),
  }));
})();

// 출시 예정(비활성) 레이드 그룹 — 레이드 목록에 비활성 카드로만 노출 (골드/코어 계산 제외)
const UPCOMING_RAID_GROUPS = Array.from(
  upcomingRaids.reduce((m, r) => {
    const g = getRaidGroupName(r.name);
    if (!m.has(g)) m.set(g, { label: r.releaseLabel, image: r.image });
    return m;
  }, new Map<string, { label: string; image: string }>())
).map(([group, info]) => ({ group, label: info.label, image: info.image }));

const WEEKLY_DAY_LABELS = ['수', '목', '금', '토', '일', '월', '화'];

// JS dayOfWeek → 주간 인덱스 (수=0 ~ 화=6)
const WEEKLY_DAY_MAP: Record<number, number> = { 3: 0, 4: 1, 5: 2, 6: 3, 0: 4, 1: 5, 2: 6 };

const EMPTY_DAILY: DailyContentState = { checks: new Array(7).fill(0) };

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
  // 카던·가토·카게·필보 카드 i 버튼 → 1회 수급 재료·시세 환산 팝업
  const [valueInfo, setValueInfo] = useState<ContentValueTarget | null>(null);
  const closeValueInfo = useCallback(() => setValueInfo(null), []);
  const [showAllCharacters, setShowAllCharacters] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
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

  // 숙제 활동 기록 (달력) — 체크할 때마다 게임일(06시 경계) 날짜별 로그.
  // 주간 초기화로 체크가 지워져도 이 기록은 남아 과거 조회가 가능하다 (앱과 동일, 원정대 1만).
  const [activityLog, setActivityLog] = useState<ActivityLog>({});
  const [activityLogLoaded, setActivityLogLoaded] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarChar, setCalendarChar] = useState<string | null>(null);
  const activityLogRef = useRef<ActivityLog>({});
  activityLogRef.current = activityLog;
  // 클라우드 백업 병합은 프로필당 1회
  const cloudLogMergedRef = useRef(false);
  useEffect(() => {
    setActivityLog(loadActivityLog());
    setActivityLogLoaded(true);
  }, []);
  const applyActivityLog = useCallback((updater: (log: ActivityLog) => ActivityLog) => {
    setActivityLog(prev => {
      const next = updater(prev);
      if (next !== prev) persistActivityLog(next);
      return next;
    });
  }, []);

  // 캐릭터별 카드 레이드 구성 (표시 레이드·난이도·순서) — 기기 저장(localStorage), DB 미저장
  // 첫 렌더는 서버와 같은 빈 값으로 그리고, 마운트 뒤에 저장값을 읽는다.
  // (초기값에서 바로 localStorage 를 읽으면 서버 HTML(기본 난이도)과 첫 클라이언트 렌더(저장 난이도)가 달라 hydration 오류)
  const [cardRaidConfig, setCardRaidConfig] = useState<Record<string, string[]>>({});
  // 캐릭터별 2줄(일일·주간) 구성 — 동일하게 기기 저장
  const [cardRow2Config, setCardRow2Config] = useState<Record<string, string[]>>({});
  useEffect(() => {
    try {
      const raids = localStorage.getItem('mypage-cardRaids');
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
      try { localStorage.setItem('mypage-cardRaids', JSON.stringify(next)); } catch {}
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
  const getRow2Defs = (char: Character): { id: string; label: string }[] => {
    const defs: { id: string; label: string }[] = [
      { id: 'chaos', label: char.itemLevel >= 1730 ? '균열' : '전선' },
      { id: 'guardian', label: '가토' },
    ];
    if (char.itemLevel >= 1730) {
      defs.push({ id: 'sand', label: '할모시' });
      defs.push({ id: 'paradise', label: '낙원' });
      if (char.name === representativeChar) {
        const order = ['카게', '필보'];
        [...COMMON_CONTENTS]
          .sort((a, b) => {
            const ai = order.indexOf(a.shortName);
            const bi = order.indexOf(b.shortName);
            return (ai === -1 ? order.length : ai) - (bi === -1 ? order.length : bi);
          })
          .forEach(c => defs.push({ id: `common-${c.name}`, label: c.shortName }));
      }
    } else {
      defs.push({ id: 'paradise', label: '낙원' });
    }
    return defs;
  };

  // 레벨 자동 구성 (카드 기본 노출 규칙과 동일: 체크된 난이도 > 톱니 선택 > 최고 난이도)
  const buildAutoRaidList = (char: Character): string[] => {
    const charState = weeklyChecklist[char.name];
    return getAllRaidGroups(char.itemLevel)
      .map(g => {
        const diffs = getAvailableDifficulties(g, char.itemLevel);
        const checked = diffs.find(d => charState?.raids?.[d.name]?.some(v => v));
        const overrideName = charState?.raidDifficultyOverride?.[g];
        const chosen = checked || diffs.find(d => d.name === overrideName) || diffs[0];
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
  const [matsOpenChars, setMatsOpenChars] = useState<Set<string>>(new Set());
  const toggleMatsOpen = (name: string) => {
    setMatsOpenChars(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  };
  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth > 900);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);


  // 원정대별 데이터 추출 헬퍼
  const getExpeditionData = useCallback((profile: typeof userProfile, expIdx: 1 | 2 | 3) => {
    if (!profile) return { chars: [], checklist: {}, goldHistory: [], saved: undefined, allChars: [], lastReset: undefined };
    if (expIdx === 1) {
      return {
        chars: profile.characters || [],
        checklist: profile.weeklyChecklist || {},
        goldHistory: profile.weeklyGoldHistory || [],
        saved: profile.commonContent,
        allChars: profile.allCharacters || [],
        lastReset: profile.lastWeeklyReset,
      };
    }
    const expKey = expIdx === 2 ? 'expedition2' : 'expedition3';
    const exp = profile[expKey];
    if (!exp) return { chars: [], checklist: {}, goldHistory: [], saved: undefined, allChars: [], lastReset: undefined };
    return {
      chars: exp.characters || [],
      checklist: exp.weeklyChecklist || {},
      goldHistory: exp.weeklyGoldHistory || [],
      saved: exp.commonContent,
      allChars: exp.allCharacters || [],
      lastReset: exp.lastWeeklyReset,
    };
  }, []);

  // 원정대 데이터 로드 함수
  const loadExpeditionData = useCallback((profile: typeof userProfile, expIdx: 1 | 2 | 3) => {
    const { chars, checklist, goldHistory, saved, allChars } = getExpeditionData(profile, expIdx);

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

    const { chars, checklist, goldHistory, saved, allChars, lastReset } = getExpeditionData(userProfile, activeExpedition);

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

  // 클라우드 달력 백업(users/{uid}.appActivityLog) 병합 — 로컬 우선, 빈 자리만 채움.
  // 기기 변경·브라우저 데이터 삭제 시 계정에서 달력 기록을 복구하는 경로 (앱과 동일 포맷 공유)
  useEffect(() => {
    if (!activityLogLoaded || !user || !userProfile?.appActivityLog || cloudLogMergedRef.current) return;
    cloudLogMergedRef.current = true;
    // 다운로드한 백업을 업로드 캐시에 심음 — 달력이 안 바뀌었으면 다음 저장에서 재업로드 생략
    markLogSynced(user.uid, userProfile.appActivityLog);
    const cloud = unpackActivityLog(userProfile.appActivityLog);
    if (!cloud) return;
    setActivityLog(prev => {
      const merged = mergeCloudActivityLog(prev, cloud);
      if (merged !== prev) persistActivityLog(merged);
      return merged;
    });
  }, [activityLogLoaded, user, userProfile?.appActivityLog]);

  // 달력 로그를 체크리스트(DB 원본)와 동기화 — 기능 추가 전이나 앱/다른 기기에서 체크한 것도 달력에 반영.
  // 원정대 1만 기록 (앱과 동일 — 앱 syncLogWithState가 원정대 1 기준으로 이번 주 로그를 정리한다)
  useEffect(() => {
    if (!activityLogLoaded || isDemo || !user || !userProfile || activeExpedition !== 1 || characters.length === 0) return;
    // 프로필 로드 전 한 렌더 동안 characters가 데모 데이터인 채 이펙트가 돌 수 있다 —
    // 현재 state가 프로필의 원정대 1 캐릭터와 일치할 때만 동기화 (데모 캐릭터 기록 오염 방지)
    const profChars = userProfile.characters || [];
    if (!characters.every(c => profChars.some(pc => pc.name === c.name))) return;
    setActivityLog(prev => {
      const next = syncLogWithState(prev, { characters, weeklyChecklist, commonContent, representativeChar });
      if (next !== prev) persistActivityLog(next);
      return next;
    });
  }, [activityLogLoaded, isDemo, user, userProfile, activeExpedition, characters, weeklyChecklist, commonContent, representativeChar]);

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
    const charsWithoutImage = chars.filter(c => !c.imageUrl);

    if (charsWithoutImage.length === 0) return;

    imageLoadAttempted.current = true;
    setLoadingImages(true);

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
        const c: Character = {
          name: char.CharacterName || '',
          server: char.ServerName || '',
          class: char.CharacterClassName || '',
          itemLevel: parseFloat(char.ItemAvgLevel?.replace(/,/g, '') || '0'),
          combatLevel: char.CharacterLevel || 0,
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

      // 로컬 상태 업데이트 (순서 유지)
      setCharacters(prev => prev.map(c => {
        if (c.name === characterName) {
          if (c.imageUrl && !updatedChar.imageUrl) {
            return { ...updatedChar, imageUrl: c.imageUrl };
          }
          return updatedChar;
        }
        return c;
      }));

      // allSiblings도 갱신 (편집 모달에 반영)
      setAllSiblings(prev => prev.map(c =>
        c.name === characterName ? { ...updatedChar, imageUrl: c.imageUrl || updatedChar.imageUrl } : c
      ));

      setLastRefreshTime(prev => ({ ...prev, [characterName]: Date.now() }));
      setHasChanges(true);
    }

    setRefreshingChar(null);
  };

  // 달력 로그 기록 가능 여부 (원정대 1만 — 앱과 동일)
  const canLogActivity = !isDemo && !!user && activeExpedition === 1;

  // 레이드 전체 토글 (레이드 클릭 시)
  const toggleRaid = (charName: string, raidName: string) => {
    // 달력 기록 — 현재 상태 기준으로 판정. 기록 연산은 멱등 (앱 toggleRaid와 동일)
    if (canLogActivity) {
      const cs = weeklyChecklist[charName];
      const gates0 = cs?.raids?.[raidName] || [];
      const willCheck = !(gates0.length > 0 && gates0.every(v => v));
      const group = getRaidGroupName(raidName);
      const actId = `raid|${charName}|${group}`;
      if (willCheck) {
        applyActivityLog(log => withActivity(log, todayGameDateKey(), actId, {
          label: `${group} ${getRaidDifficultyLabel(raidName)}`.trim(),
          image: RAID_CARD_IMAGES[group] || raidMap.get(raidName)?.image,
          charName, kind: 'raid',
          value: encodeRaidLogValue(
            cs?.raidGoldReceive?.[raidName] === false,
            cs?.raidMoreGoldExclude?.[raidName] === true,
            !goldCharNames.has(charName),
          ),
        }));
      } else {
        applyActivityLog(log => withActivityRemovedThisWeek(log, actId));
      }
    }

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
        // 3개 이하까지 골드+더보기 활성화, 4개부터 비활성화
        const withinLimit = checkedGoldCount < 3;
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

  // 낙원/할의 모래시계/카던/가토 토글
  const toggleExtra = (charName: string, field: 'paradise' | 'sandOfTime' | 'chaosDungeon' | 'guardianRaid') => {
    // 달력 기록 (낙원/모래시계 — 앱 toggleExtra와 동일)
    if (canLogActivity && (field === 'paradise' || field === 'sandOfTime')) {
      const cs = weeklyChecklist[charName];
      const willCheck = !cs?.[field];
      const actId = `weekly|${charName}|${field}`;
      if (willCheck) {
        const lvl = characters.find(c => c.name === charName)?.itemLevel || 0;
        applyActivityLog(log => withActivity(log, todayGameDateKey(), actId, {
          label: field === 'sandOfTime' ? '모래시계' : '낙원',
          image: field === 'sandOfTime' ? '/content/hal-sandglass.webp' : '/content/paradise.webp',
          charName, kind: 'weekly',
          value: field === 'sandOfTime' ? encodeSandLogValue(cs?.sandOfTimeLevel || 0, lvl) : 1,
        }));
      } else {
        applyActivityLog(log => withActivityRemovedThisWeek(log, actId));
      }
    }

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

  // 일일 컨텐츠 (카던/가토) 요일별 사이클 (0→1→2→3→4→0)
  const toggleDailyCheck = (charName: string, field: 'chaosDungeon' | 'guardianRaid', dayIdx: number) => {
    // 달력 기록 — 요일 칸은 이번 주 해당 날짜로, 값(일반/휴게/PC방…)째로 저장. 0이면 제거. 멱등. (앱 동일)
    if (canLogActivity) {
      const cs = weeklyChecklist[charName];
      const st = cs?.[field] && typeof cs[field] === 'object' ? cs[field] as DailyContentState : EMPTY_DAILY;
      const maxVal = field === 'guardianRaid' ? 2 : 4;
      const cur0 = typeof st.checks[dayIdx] === 'number' ? st.checks[dayIdx] : (st.checks[dayIdx] ? 1 : 0);
      const newVal = cur0 >= maxVal ? 0 : cur0 + 1;
      const lvl = characters.find(c => c.name === charName)?.itemLevel || 0;
      const label = field === 'chaosDungeon' ? getChaosDungeonLabel(lvl) : getGuardianRaidLabel(lvl);
      const image = field === 'chaosDungeon'
        ? (lvl >= 1730 ? '/content/chaos-dungeon.webp' : '/content/kurzan-front.webp')
        : (getCurrentGuardian(lvl).image || undefined);
      applyActivityLog(log => withActivity(
        log, weekDayDateKey(dayIdx), `daily|${charName}|${field}`,
        newVal > 0 ? { label: label || (field === 'chaosDungeon' ? '균열/전선' : '가디언 토벌'), image, charName, kind: 'daily', value: newVal } : null,
      ));
    }

    setWeeklyChecklist(prev => {
      const charState = prev[charName] || createEmptyWeeklyState(
        characters.find(c => c.name === charName)?.itemLevel || 0
      );
      const current: DailyContentState = charState[field] && typeof charState[field] === 'object'
        ? charState[field] as DailyContentState
        : { checks: new Array(7).fill(0) };
      const newChecks = [...current.checks];
      const maxVal = field === 'guardianRaid' ? 2 : 4;
      const cur = typeof newChecks[dayIdx] === 'number' ? newChecks[dayIdx] : (newChecks[dayIdx] ? 1 : 0);
      newChecks[dayIdx] = cur >= maxVal ? 0 : cur + 1;
      return {
        ...prev,
        [charName]: {
          ...charState,
          [field]: { checks: newChecks },
        },
      };
    });
    setHasChanges(true);
  };

  // 휴게 수동 설정
  // 공통 컨텐츠 토글 (key: "요일번호-컨텐츠명")
  const toggleCommonContent = (day: number, contentName: string) => {
    const key = `${day}-${contentName}`;
    const content = COMMON_CONTENTS.find(c => c.name === contentName);

    // 달력 기록 — 공통 컨텐츠 카드는 오늘 것만 체크 가능하므로 오늘 날짜로 기록. 멱등. (앱 동일)
    if (canLogActivity) {
      const willCheck = !(commonContent.checks[key] === true);
      applyActivityLog(log => withActivity(
        log, todayGameDateKey(), `common|${contentName}`,
        willCheck ? {
          label: content?.shortName || contentName, image: content?.image, kind: 'common',
          value: encodeCommonLogValue(representativeLevel),
        } : null,
      ));
    }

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
      const newOverride = { ...(charState.raidDifficultyOverride || {}), [groupName]: newRaidName };

      return {
        ...prev,
        [charName]: {
          ...charState,
          raids: newRaids,
          raidMoreGoldExclude: newMoreGoldExclude,
          raidDifficultyOverride: newOverride,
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
        const merged = updated ? { ...s, itemLevel: updated.itemLevel, imageUrl: updated.imageUrl || s.imageUrl } : s;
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
      };
      // 달력 로그 백업 — 같은 쓰기에 실어 보냄 (앱 pushCloudState와 동일, 지난 업로드와 같으면 생략)
      const packedLog = packForUpload(user.uid, activityLogRef.current);
      if (packedLog) payload.appActivityLog = packedLog;
      await updateDoc(userRef, payload);
      if (packedLog) markLogSynced(user.uid, packedLog);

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

  // 원정대 최고 레벨
  const maxCharLevel = useMemo(() => {
    if (characters.length === 0) return 0;
    return Math.max(...characters.map(c => c.itemLevel));
  }, [characters]);

  // 원정대 누적 보석(1레벨 환산) — 활동 로그에서 보석 아이템만 합산 (앱 WeeklyScreen.totalGems 와 동일).
  // 앱은 300일 지난 달을 월 단위로 떼어 둔 아카이브 요약(archiveIndex)도 더하지만,
  // 웹은 아직 그 하위 컬렉션을 쓰지 않으므로 메인 로그만 집계한다.
  const totalGems = useMemo(() => {
    let sum = 0;
    Object.values(activityLog).forEach(day => {
      Object.entries(day).forEach(([id, e]) => {
        valueActivityEntry(id, e, maxCharLevel)?.mats.forEach(m => {
          if (m.image === '/1fpqrjqghk.webp') sum += m.amount;
        });
      });
    });
    return sum;
  }, [activityLog, maxCharLevel]);

  // 카게·필보는 대표 캐릭터가 도는 원정대 공통 콘텐츠라 티어를 대표 캐릭터 레벨로 잡는다.
  // (원정대 최고 레벨로 잡으면 대표가 최고 레벨이 아닐 때 보상이 과대 계산된다 — gold-projection 과 같은 기준)
  const representativeLevel = useMemo(
    () => characters.find(c => c.name === representativeChar)?.itemLevel ?? maxCharLevel,
    [characters, representativeChar, maxCharLevel],
  );

  // 레벨 기반 공통 컨텐츠
  const COMMON_CONTENTS = useMemo(() => getCommonContents(representativeLevel), [representativeLevel]);

  // 카오스게이트·필드보스 레벨 티어 (1730 / 1750 / 1770)
  const chaosGateLevelTier = eventTierOf(representativeLevel);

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
    });

    // 공통 컨텐츠 골드 (카오스게이트 등) — 귀속 골드 (앱 summary와 동일)
    Object.entries(commonContent.checks).forEach(([key, checked]) => {
      if (!checked) return;
      const contentName = key.split('-').slice(1).join('-');
      const content = COMMON_CONTENTS.find(c => c.name === contentName);
      if (content?.gold) {
        total += content.gold;
        bound += content.gold;
      }
    });

    return { total, free: total - bound, bound };
  }, [characters, goldCharNames, weeklyChecklist, commonContent, COMMON_CONTENTS]);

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

      {/* 오른쪽 열 — 캐릭터 카드 옆 "주간 수급량" 상자와 같은 폭.
          골드 바를 누르면 이 열 아래로 골드 기록 차트 팝오버가 열린다. */}
      {isDesktop && characters.length > 0 && (
        <div className={styles.levelBars} ref={goldChartWrapRef}>
          {totalGems > 0 && <GemEvolutionCard total={totalGems} className={styles.rowLevelBar} compact />}
          <GoldSplitBar
            free={totalGoldSplit.free}
            bound={totalGoldSplit.bound}
            className={styles.rowLevelBar}
            compact
            onClick={() => setGoldChartOpen(o => !o)}
            expanded={goldChartOpen}
          />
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
    </div>
  );

  return (
    <div className={styles.pageWrapper}>
      <Container fluid className={styles.container}>
        {/* 제목은 화면에서 빼고 문서 구조용으로만 남긴다 — 배너를 걷어낸 뒤 제목만 덩그러니 떠 있었다.
            /mypage 는 noindex 라(lib/site-config.ts NOINDEX_PATHS) 색인 측면 손실은 없다. */}
        <h1 className={styles.srOnly}>숙제 체크</h1>

        {/* 데스크톱 728×90 — 네비 바로 아래에 콘텐츠가 붙어 있던 자리에 여유를 두고 넣는다.
            모바일은 해당 없음(DesktopBannerAd 가 lg 미만에서 자체 숨김, 래퍼 여백도 CSS 에서 lg 이상만).
            이 자리 높이만큼 사이드 레일 기준값(AdLayout /mypage adTop·appPromoTop)도 함께 내렸다. */}
        <div className={styles.topAd}>
          <DesktopBannerAd wide />
        </div>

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

        {/* 보석 진화 — 앱과 같은 자리(차트 카드와 첫 캐릭터 카드 사이). 기록이 있어야 의미가 있으므로 0이면 감춘다 */}
        {!isDesktop && characters.length > 0 && totalGems > 0 && <GemEvolutionCard total={totalGems} />}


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
            // 대표 캐릭터: 공통 컨텐츠 골드 포함 (카게 — 귀속 골드, 앱과 동일)
            if (char.name === representativeChar) {
              Object.entries(commonContent.checks).forEach(([key, checked]) => {
                if (!checked) return;
                const contentName = key.split('-').slice(1).join('-');
                const content = COMMON_CONTENTS.find(c => c.name === contentName);
                if (content?.gold) {
                  charGold += content.gold;
                  charBound += content.gold;
                }
              });
            }

            // 체크된 레이드 목록
            // 카드 레이드 편집(기기 저장)이 있으면 그 구성·순서를 그대로 쓴다
            const customRaids = (cardRaidConfig[char.name] || []).filter(n => raidMap.has(n));
            const hasCustomRaids = customRaids.length > 0;
            const allRaidGroups = hasCustomRaids
              ? customRaids.map(n => getRaidGroupName(n)).filter((g, i, arr) => arr.indexOf(g) === i)
              : [
                  ...getAllRaidGroups(char.itemLevel),
                  ...UPCOMING_RAID_GROUPS.map(u => u.group),
                ];

            // 재화 데이터
            const chaosReward = getChaosDailyReward(char.itemLevel);
            const chaosChecks = charState.chaosDungeon?.checks.reduce((s, v) => s + (typeof v === 'number' ? v : (v ? 1 : 0)), 0) || 0;
            const guardianReward = getGuardianDailyReward(char.itemLevel);
            const guardianChecks = charState.guardianRaid?.checks.reduce((s, v) => s + (typeof v === 'number' ? v : (v ? 1 : 0)), 0) || 0;
            const hasChaos = chaosReward && chaosChecks > 0;
            const hasGuardian = guardianReward && guardianChecks > 0;
            // 1640~1679: 체크는 됐지만 수급 티어 표(최저 1680)에 데이터가 없음 → '데이터 없음'으로 표기
            const chaosNoData = !chaosReward && chaosChecks > 0;
            const guardianNoData = !guardianReward && guardianChecks > 0;

            // 일일 컨텐츠 렌더 함수 (데스크톱: 오른쪽 상자, 모바일: 카드 내부)
            const MULTI_COLORS = ['', styles.dailyX1, styles.dailyX2, styles.dailyX3, styles.dailyX4];
            const MULTI_CARD_COLORS = ['', styles.dailyCardX1, styles.dailyCardX2, styles.dailyCardX3, styles.dailyCardX4];
            const renderDailySide = (
              label: string,
              field: 'chaosDungeon' | 'guardianRaid',
              blockClass: string = styles.sideDaily,
            ) => {
              const state: DailyContentState =
                charState[field] && typeof charState[field] === 'object'
                  ? charState[field] as DailyContentState
                  : EMPTY_DAILY;
              const maxVal = Math.max(...state.checks.map(v => typeof v === 'number' ? v : (v ? 1 : 0)), 0);

              return (
                <div className={`${blockClass} ${MULTI_CARD_COLORS[maxVal] || ''}`}>
                  <div className={styles.dailyHeader}>
                    <span className={styles.dailyLabel}>{label}</span>
                  </div>
                  <div className={styles.dailyChecks}>
                    {WEEKLY_DAY_LABELS.map((day, idx) => {
                      const val = typeof state.checks[idx] === 'number' ? state.checks[idx] : (state.checks[idx] ? 1 : 0);
                      return (
                        <button
                          key={idx}
                          className={`${styles.dailyDayBtn} ${val > 0 ? MULTI_COLORS[val] : ''}`}
                          onClick={() => toggleDailyCheck(char.name, field, idx)}
                        >
                          {val > 0
                            ? <span className={styles.dailyCheckMark}>×{val}</span>
                            : <span className={styles.dailyDayText}>{day}</span>
                          }
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            };

            return (
              <Fragment key={char.name}>
              <div
                className={styles.cardWrapper}
                ref={el => { charCardRefs.current[char.name] = el; }}
              >
              <div className={`${styles.characterCard} ${!isDesktop && char.itemLevel >= 1640 ? styles.characterCardMergedBottom : ''}`}>
                {/* 카드 헤더: 닉네임 + 갱신버튼 + 레벨 */}
                <div className={styles.cardHeader}>
                  {/* 왼쪽: 순번 · 닉네임 · 골드 표시(노란=골드 지정 6명 / 분홍=전부 귀속) · 대표 */}
                  <span className={styles.characterName}>
                    <span className={styles.charNum}>{charIdx + 1}.</span>
                    <span className={styles.charNameText}>{char.name}</span>
                    <Image
                      src="/gold.webp"
                      alt={isGoldChar ? '골드 획득' : '귀속 골드'}
                      title={isGoldChar ? '골드 획득 캐릭터' : '골드 지정 밖 — 레이드 골드 전부 귀속'}
                      width={20}
                      height={20}
                      className={styles.charGoldMark}
                      style={isGoldChar ? undefined : { filter: BOUND_GOLD_FILTER }}
                    />
                    {char.name === representativeChar && <span className={styles.repBadge}>대표</span>}
                  </span>
                  {/* 오른쪽: [레벨 + 갱신] 한 칸(무엇을 갱신하는지 바로 보이게) · 설정 · 달력 */}
                  <div className={styles.headerRight}>
                    <div className={styles.levelChip}>
                      <span className={styles.characterLevel}>Lv.{char.itemLevel.toFixed(0)}</span>
                        <button
                          className={`${styles.levelRefreshBtn} ${!isDemo && !canRefresh(char.name) ? styles.headerToolBtnCooldown : ''}`}
                          onClick={() => isDemo ? setDemoLoginPrompt(true) : handleRefresh(char.name)}
                          disabled={!isDemo && (refreshingChar === char.name || !canRefresh(char.name))}
                          title={isDemo ? '레벨 갱신 (로그인 필요)' : canRefresh(char.name) ? '레벨 갱신' : `레벨 갱신 — ${Math.floor(getRemainingCooldown(char.name) / 60)}분 ${getRemainingCooldown(char.name) % 60}초 후 가능`}
                          aria-label="레벨 갱신"
                        >
                          {refreshingChar === char.name ? (
                            <Spinner animation="border" size="sm" style={{ width: '12px', height: '12px', borderWidth: '2px' }} />
                          ) : (
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path d="M20 12a8 8 0 1 1-2.34-5.66" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                              <path d="M20 4v4.5h-4.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </button>
                    </div>
                    <button
                      className={styles.headerToolBtn}
                      onClick={() => openRaidEditor(char)}
                      title="카드에 표시할 레이드·난이도·순서 편집"
                      aria-label="레이드 설정"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" stroke="currentColor" strokeWidth="2.2" />
                        <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.5 7.5 0 0 0-2.6-1.5L14 2.4h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4.9 2-3.4-2-1.6Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                      </svg>
                    </button>
                    {!isDemo && activeExpedition === 1 && (
                      <button
                      className={styles.headerToolBtn}
                      onClick={() => { setCalendarChar(char.name); setCalendarOpen(true); }}
                      title="이 캐릭터의 숙제 기록 달력"
                      aria-label="숙제 기록 달력"
                      >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" stroke="currentColor" strokeWidth="2.2" />
                        <line x1="8" y1="2.8" x2="8" y2="6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                        <line x1="16" y1="2.8" x2="16" y2="6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                        <path d="M3.5 9.5H20.5" stroke="currentColor" strokeWidth="2.2" />
                      </svg>
                      </button>
                    )}
                  </div>
                </div>

                {/* 카드 본문 */}
                <div className={styles.cardBody}>
                  {/* 왼쪽: 캐릭터 이미지 (2줄 높이) */}
                  <div className={styles.characterImageArea}>
                    {char.imageUrl ? (
                      <Image
                        src={char.imageUrl}
                        alt={char.name}
                        width={160}
                        height={150}
                        className={styles.characterImage}
                        unoptimized
                        loading="lazy"
                      />
                    ) : (
                      <div className={styles.characterPlaceholder}>
                        <Spinner animation="border" size="sm" style={{ color: 'var(--text-muted)', opacity: 0.5 }} />
                      </div>
                    )}
                  </div>

                  {/* 오른쪽: 2줄 */}
                  <div className={styles.cardRight}>
                    {/* 1줄: 레이드 4개 + 넘기기 버튼 */}
                    {(() => {
                      const raidCount = isDesktop ? 4 : 3;
                      // 편집으로 목록이 줄면 스크롤 위치가 범위를 넘을 수 있어 클램프
                      const startIdx = Math.min(raidScrollIndex[char.name] || 0, Math.max(0, allRaidGroups.length - raidCount));
                      const visibleRaids: { raid: typeof raids[0] | null; groupName: string; upcoming?: { label: string; image: string } }[] = [];

                      // 현재 보여줄 레이드 계산
                      // 우선순위: 1) 체크된 난이도 보존  2) 사용자 수동 선택(톱니바퀴) 3) 가장 높은 난이도
                      for (let i = 0; i < raidCount; i++) {
                        const groupIdx = startIdx + i;
                        if (groupIdx < allRaidGroups.length) {
                          const groupName = allRaidGroups[groupIdx];
                          const upcomingInfo = UPCOMING_RAID_GROUPS.find(u => u.group === groupName);
                          if (upcomingInfo) {
                            visibleRaids.push({ raid: null, groupName, upcoming: { label: upcomingInfo.label, image: upcomingInfo.image } });
                            continue;
                          }
                          // 편집 구성이 있으면 레벨 필터 없이 전체 난이도에서 찾는다
                          const difficulties = hasCustomRaids
                            ? getAllDifficulties(groupName)
                            : getAvailableDifficulties(groupName, char.itemLevel);
                          const checkedRaid = difficulties.find(d =>
                            charState.raids[d.name]?.some(v => v),
                          );
                          const customName = hasCustomRaids
                            ? customRaids.find(n => getRaidGroupName(n) === groupName)
                            : undefined;
                          const customRaid = customName ? difficulties.find(d => d.name === customName) : null;
                          const overrideName = charState.raidDifficultyOverride?.[groupName];
                          const overrideRaid = overrideName
                            ? difficulties.find(d => d.name === overrideName)
                            : null;
                          const selectedRaid = checkedRaid || customRaid || overrideRaid || difficulties[0];
                          visibleRaids.push({ raid: selectedRaid || null, groupName });
                        } else {
                          visibleRaids.push({ raid: null, groupName: '' });
                        }
                      }

                      const canScrollLeft = startIdx > 0;
                      const canScrollRight = startIdx + raidCount < allRaidGroups.length;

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

                              const difficulties = hasCustomRaids
                                ? getAllDifficulties(groupName)
                                : getAvailableDifficulties(groupName, char.itemLevel);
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
                                    <span className={styles.raidLevel}>Lv.{raid.level}</span>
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
                                            {diffName} (Lv.{diff.level})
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
                                [char.name]: Math.min(allRaidGroups.length - raidCount, (prev[char.name] || 0) + 1)
                              }))}
                            >
                              ›
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {/* 2줄: 일일+공통 (1줄과 동일 스크롤 구조) */}
                    {(() => {
                      // 모든 2줄 카드를 배열로 구성
                      type Row2Card = { id: string; render: () => React.ReactNode };
                      const row2Cards: Row2Card[] = [];

                      // 균열/전선
                      row2Cards.push({ id: 'chaos', render: () => {
                        const chaosState: DailyContentState = charState.chaosDungeon && typeof charState.chaosDungeon === 'object' ? charState.chaosDungeon as DailyContentState : EMPTY_DAILY;
                        const gameDayIdx = gameDayOfWeek === null ? null : WEEKLY_DAY_MAP[gameDayOfWeek];
                        const chaosVal = gameDayIdx === null ? 0 : (typeof chaosState.checks[gameDayIdx] === 'number' ? chaosState.checks[gameDayIdx] : (chaosState.checks[gameDayIdx] ? 1 : 0));
                        return (
                          <div className={`${styles.raidCard} ${chaosVal > 0 ? MULTI_CARD_COLORS[chaosVal] : ''}`} onClick={() => { if (gameDayIdx === null) return; toggleDailyCheck(char.name, 'chaosDungeon', gameDayIdx); }}>
                            <CardBgImage src={char.itemLevel >= 1730 ? '/content/chaos-dungeon.webp' : '/content/kurzan-front.webp'} alt="" className={styles.raidImage} />
                            <div className={styles.raidOverlay} />
                            {char.itemLevel >= 1680 && <button type="button" className={styles.contentInfoBtn} aria-label="1회 수급 가치" onClick={(e) => { e.stopPropagation(); setValueInfo({ type: 'rift', level: char.itemLevel }); }}>{INFO_ICON}</button>}
                            <div className={styles.raidInfo}>
                              <span className={styles.raidName}>{char.itemLevel >= 1730 ? '균열' : '전선'}</span>
                              <span className={styles.raidLevel}>Lv.{getChaosTierLabel(char.itemLevel)}</span>
                            </div>
                            <div className={styles.dailyCardLegend}>
                              <div className={styles.dailyLegendGrid}>
                                <span className={styles.dailyLegendRow}><span className={`${styles.legendDotLg} ${styles.dailyX1}`}>1</span>일반</span>
                                <span className={styles.dailyLegendRow}><span className={`${styles.legendDotLg} ${styles.dailyX2}`}>2</span>휴게</span>
                                <span className={styles.dailyLegendRow}><span className={`${styles.legendDotLg} ${styles.dailyX3}`}>3</span>PC방</span>
                                <span className={styles.dailyLegendRow}><span className={`${styles.legendDotLg} ${styles.dailyX4}`}>4</span>PC방+휴게</span>
                              </div>
                            </div>
                            {chaosVal > 0 && <div className={`${styles.raidCheck} ${MULTI_COLORS[chaosVal]}`}>×{chaosVal}</div>}
                          </div>
                        );
                      }});

                      // 가토
                      row2Cards.push({ id: 'guardian', render: () => {
                        const guardianState: DailyContentState = charState.guardianRaid && typeof charState.guardianRaid === 'object' ? charState.guardianRaid as DailyContentState : EMPTY_DAILY;
                        const gameDayIdx = gameDayOfWeek === null ? null : WEEKLY_DAY_MAP[gameDayOfWeek];
                        const guardVal = gameDayIdx === null ? 0 : (typeof guardianState.checks[gameDayIdx] === 'number' ? guardianState.checks[gameDayIdx] : (guardianState.checks[gameDayIdx] ? 1 : 0));
                        const guardian = getCurrentGuardian(char.itemLevel);
                        return (
                          <div className={`${styles.raidCard} ${guardVal > 0 ? MULTI_CARD_COLORS[guardVal] : ''}`} onClick={() => { if (gameDayIdx === null) return; toggleDailyCheck(char.name, 'guardianRaid', gameDayIdx); }}>
                            {guardian.image ? <CardBgImage src={guardian.image} alt={guardian.name} className={styles.raidImage} /> : <div className={styles.guardianCardPlaceholder} />}
                            <div className={styles.raidOverlay} />
                            {char.itemLevel >= 1680 && <button type="button" className={styles.contentInfoBtn} aria-label="1회 수급 가치" onClick={(e) => { e.stopPropagation(); setValueInfo({ type: 'guardian', level: char.itemLevel }); }}>{INFO_ICON}</button>}
                            <div className={styles.raidInfo}>
                              <span className={styles.raidName}>{guardian.name}</span>
                              {guardian.element && <span className={styles.raidDifficulty}>{guardian.element}</span>}
                              <span className={styles.raidLevel}>Lv.{getGuardianTierLabel(char.itemLevel)}</span>
                            </div>
                            <div className={styles.dailyCardLegend}>
                              <div className={styles.dailyLegendGrid}>
                                <span className={styles.dailyLegendRow}><span className={`${styles.legendDotLg} ${styles.dailyX1}`}>1</span>일반</span>
                                <span className={styles.dailyLegendRow}><span className={`${styles.legendDotLg} ${styles.dailyX2}`}>2</span>휴게</span>
                              </div>
                            </div>
                            {guardVal > 0 && <div className={`${styles.raidCheck} ${MULTI_COLORS[guardVal]}`}>×{guardVal}</div>}
                          </div>
                        );
                      }});

                      // 모래시계 (1730+) / 낙원 (<1730)
                      if (char.itemLevel >= 1730) {
                        row2Cards.push({ id: 'sand', render: () => (
                          <div className={`${styles.raidCard} ${charState.sandOfTime ? styles.raidChecked : ''}`} onClick={() => toggleExtra(char.name, 'sandOfTime')}>
                            <CardBgImage src="/content/hal-sandglass.webp" alt="할의 모래시계" className={styles.raidImage} />
                            <div className={styles.raidOverlay} />
                            <button type="button" className={styles.contentInfoBtn} aria-label="1회 수급 가치" onClick={(e) => { e.stopPropagation(); setValueInfo({ type: 'sand', level: char.itemLevel, enhance: charState.sandOfTimeLevel || 0 }); }}>{INFO_ICON}</button>
                            <div className={styles.sandTimeLevels} onClick={(e) => e.stopPropagation()}>
                              <span className={styles.sandTimeLevelLabel}>보상강화</span>
                              <div className={styles.sandTimeBtns}>
                                {[1,2,3,4,5].map(lv => {
                                  const currentLv = charState.sandOfTimeLevel || 0;
                                  return <button key={lv} className={`${styles.sandTimeLvBtn} ${lv <= currentLv ? styles.sandTimeLvActive : ''}`} onClick={() => { setWeeklyChecklist(prev => ({ ...prev, [char.name]: { ...prev[char.name], sandOfTimeLevel: currentLv === lv ? lv - 1 : lv }})); setHasChanges(true); }} />;
                                })}
                              </div>
                            </div>
                            <div className={styles.raidInfo}>
                              <span className={styles.raidName}>모래시계</span>
                              <span className={styles.raidLevel}>Lv.{eventTierOf(char.itemLevel)}</span>
                            </div>
                            {charState.sandOfTime && <div className={styles.raidCheck}>✓</div>}
                          </div>
                        )});
                        // 낙원 (1730+)
                        row2Cards.push({ id: 'paradise', render: () => (
                          <div className={`${styles.raidCard} ${charState.paradise ? styles.raidChecked : ''}`} onClick={() => toggleExtra(char.name, 'paradise')}>
                            <CardBgImage src="/content/paradise.webp" alt="낙원" className={styles.raidImage} />
                            <div className={styles.raidOverlay} />
                            <div className={styles.raidInfo}><span className={styles.raidName}>낙원</span></div>
                            {charState.paradise && <div className={styles.raidCheck}>✓</div>}
                          </div>
                        )});
                        // 대표: 공통 컨텐츠 (카게·필보) — 요일 무관 상시 노출, 오늘(06시 경계)이 아니면 체크 불가.
                        // 오늘 여부는 마운트 후 상태로만 판정해 SSR HTML 이 날짜와 무관하게 유지된다 (CDN 캐시 전제).
                        // 표시 순서: 낙원 → 카게 → 필보.
                        if (char.name === representativeChar) {
                          const commonOrder = ['카게', '필보'];
                          const orderedCommons = [...COMMON_CONTENTS].sort((a, b) => {
                            const ai = commonOrder.indexOf(a.shortName);
                            const bi = commonOrder.indexOf(b.shortName);
                            return (ai === -1 ? commonOrder.length : ai) - (bi === -1 ? commonOrder.length : bi);
                          });
                          orderedCommons.forEach(content => {
                            row2Cards.push({ id: `common-${content.name}`, render: () => {
                              const isToday = gameDayOfWeek !== null && content.days.includes(gameDayOfWeek);
                              const checked = isToday && commonContent.checks[`${gameDayOfWeek}-${content.name}`] === true;
                              return (
                                <div className={`${styles.raidCard} ${checked ? styles.raidChecked : ''} ${isToday ? '' : styles.commonInactive}`} onClick={() => { if (!isToday || gameDayOfWeek === null) return; toggleCommonContent(gameDayOfWeek, content.name); }}>
                                  <div className={styles.commonCardBg} style={{ background: content.color }}><CardBgImage src={content.image} alt={content.name} className={styles.raidImage} /></div>
                                  <div className={styles.raidOverlay} />
                                  <button type="button" className={styles.contentInfoBtn} aria-label="1회 수급 가치" onClick={(e) => { e.stopPropagation(); setValueInfo({ type: 'event', name: content.name, level: content.level }); }}>{INFO_ICON}</button>
                                  <div className={styles.raidInfo}>
                                    <span className={styles.raidName}>{content.level} {content.shortName}</span>
                                    {content.gold > 0 && <span className={styles.raidLevel}>{content.gold.toLocaleString()}G</span>}
                                  </div>
                                  {checked && <div className={styles.raidCheck}>✓</div>}
                                </div>
                              );
                            }});
                          });
                        }
                      } else {
                        row2Cards.push({ id: 'paradise', render: () => (
                          <div className={`${styles.raidCard} ${charState.paradise ? styles.raidChecked : ''}`} onClick={() => toggleExtra(char.name, 'paradise')}>
                            <CardBgImage src="/content/paradise.webp" alt="낙원" className={styles.raidImage} />
                            <div className={styles.raidOverlay} />
                            <div className={styles.raidInfo}><span className={styles.raidName}>낙원</span></div>
                            {charState.paradise && <div className={styles.raidCheck}>✓</div>}
                          </div>
                        )});
                      }

                      // 2줄 편집 구성(기기 저장)이 있으면 그 구성·순서로 표시
                      const row2Cfg = cardRow2Config[char.name];
                      const row2Final = row2Cfg?.length
                        ? row2Cfg.map(id => row2Cards.find(c => c.id === id)).filter((c): c is Row2Card => !!c)
                        : row2Cards;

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
                </div>
                {/* 카드 푸터: 균열 + 가토 */}
                {char.itemLevel >= 1640 && (
                  <div className={styles.cardFooter}>
                    {/* 1640~1679는 수급 티어 표(RIFT/GUARDIAN_TIERS 최저 1680)에 없어 라벨이 빈 문자열 → 폴백 */}
                    {renderDailySide(getChaosDungeonLabel(char.itemLevel) || '전선', 'chaosDungeon', styles.footerDaily)}
                    {renderDailySide(getGuardianRaidLabel(char.itemLevel) || '가디언 토벌', 'guardianRaid', styles.footerDaily)}
                  </div>
                )}
              </div>

              {/* 수급량 + 골드 상자 — 데스크톱은 오른쪽 사이드 컬럼, 모바일은 카드 하단에
                  접이식(기본 접힘)으로 표시(앱과 동일 UX). */}
              {char.itemLevel >= 1640 && (
                <div className={isDesktop ? styles.dailySideBox : styles.mobileMatsBox}>
                  {!isDesktop && (
                    <button
                      type="button"
                      className={styles.mobileMatsToggle}
                      onClick={() => toggleMatsOpen(char.name)}
                    >
                      <span>주간 수급량</span>
                      <span>{matsOpenChars.has(char.name) ? '접기 ↑' : '상세 ↓'}</span>
                    </button>
                  )}
                  {(isDesktop || matsOpenChars.has(char.name)) && (
                  <>
                  {/* 수급량 */}
                  {(() => {
                    // 카던/가토 수급량
                    const hasDailyMats = hasChaos || hasGuardian;

                    // 레이드별 재료 계산 (골드는 일반/귀속 분리)
                    const raidMats: { raidName: string; groupName: string; goldFree: number; goldBound: number; materials: { itemId: number; name: string; image: string; amount: number }[] }[] = [];
                    Object.entries(charState.raids).forEach(([raidName, gates]) => {
                      if (!gates.some(v => v)) return;
                      const amountMap: Record<number, number> = {};
                      const buyMore = charState.raidMoreGoldExclude?.[raidName] === true;
                      const receiveGold = charState.raidGoldReceive?.[raidName] !== false;
                      let raidGoldSum = 0;
                      let raidBoundSum = 0;
                      let raidMoreCost = 0;

                      gates.forEach((checked, i) => {
                        if (!checked) return;
                        const gateNum = i + 1;
                        const raid = raidMap.get(raidName);
                        if (raid?.gates[i]) {
                          if (receiveGold) {
                            raidGoldSum += raid.gates[i].gold;
                            raidBoundSum += isGoldChar ? raid.gates[i].boundGold : raid.gates[i].gold;
                          }
                          if (buyMore) {
                            raidMoreCost += raid.gates[i].moreGold;
                          }
                        }
                        const clearReward = raidClearRewards.find(r => r.raidName === raidName && r.gate === gateNum);
                        if (clearReward) {
                          for (const mat of clearReward.materials) {
                            if (mat.itemId === 0 || mat.amount === 0) continue;
                            amountMap[mat.itemId] = (amountMap[mat.itemId] || 0) + mat.amount;
                          }
                        }
                        if (buyMore) {
                          const moreReward = raidRewards.find(r => r.raidName === raidName && r.gate === gateNum);
                          if (moreReward) {
                            for (const mat of moreReward.materials) {
                              if (mat.itemId === 0 || mat.amount === 0) continue;
                              amountMap[mat.itemId] = (amountMap[mat.itemId] || 0) + mat.amount;
                            }
                          }
                        }
                      });

                      // 더보기 비용은 귀속 골드에서 우선 차감 후 일반 골드에서 차감
                      const baseFree = raidGoldSum - raidBoundSum;
                      const boundDeduct = Math.min(raidBoundSum, raidMoreCost);
                      const goldBound = raidBoundSum - boundDeduct;
                      const goldFree = baseFree - (raidMoreCost - boundDeduct);

                      const mats = Object.entries(amountMap)
                        .filter(([, amt]) => amt > 0)
                        .map(([id, amt]) => {
                          const numId = Number(id);
                          const info = itemIdInfoRef[numId];
                          return {
                            itemId: numId,
                            name: info?.name || `재료#${id}`,
                            image: info?.image || '/default-material.webp',
                            amount: amt,
                          };
                        });

                      if (mats.length > 0 || goldFree !== 0 || goldBound !== 0) {
                        raidMats.push({
                          raidName,
                          groupName: getRaidGroupName(raidName),
                          goldFree,
                          goldBound,
                          materials: mats,
                        });
                      }
                    });

                    // 카게·필보는 대표 캐릭터가 도는 콘텐츠라 수급량도 대표 칸에 붙인다 (카드 노출 칸과 일치)
                    const isRepChar = char.name === representativeChar;
                    const hasCommonChecked = isRepChar && Object.values(commonContent.checks).some(v => v);
                    const hasSandReward = charState.sandOfTime;
                    const hasAny = hasDailyMats || chaosNoData || guardianNoData || raidMats.length > 0 || hasCommonChecked || hasSandReward;

                    // 재료 합산 (앱과 동일 — 골드 제외, 아이콘별 전체 합계를 맨 위 한 줄로 요약)
                    const matTotalsMap = new Map<string, number>();
                    const addMatTotal = (image: string, amount: number) => {
                      if (!image || !amount) return;
                      matTotalsMap.set(image, (matTotalsMap.get(image) || 0) + amount);
                    };
                    if (hasChaos) chaosReward.materials.forEach(mat => addMatTotal(mat.image, mat.daily * chaosChecks));
                    if (hasGuardian) guardianReward.materials.forEach(mat => addMatTotal(mat.image, mat.daily * guardianChecks));
                    if (charState.sandOfTime) {
                      const stLv = charState.sandOfTimeLevel || 0;
                      const stReward = getSandOfTimeRewards(char.itemLevel)[stLv];
                      if (stReward && (stReward.gems !== 0 || stReward.stones !== 0)) {
                        addMatTotal('/1fpqrjqghk.webp', stReward.gems * SAND_GEM_TO_LV1[eventTierOf(char.itemLevel)]);
                        addMatTotal('/top-destiny-breakthrough-stone5.webp', stReward.stones);
                        addMatTotal('/breath-lava5.webp', stReward.lavaBreath);
                        addMatTotal('/breath-glacier5.webp', stReward.glacierBreath);
                      }
                    }
                    raidMats.forEach(({ materials }) => materials.forEach(mat => addMatTotal(mat.image, mat.amount)));
                    if (isRepChar) {
                      COMMON_CONTENTS.forEach(content => {
                        const checkedCount = Object.entries(commonContent.checks)
                          .filter(([k, v]) => k.endsWith(`-${content.name}`) && v === true).length;
                        if (checkedCount === 0) return;
                        const rewards = COMMON_CONTENT_MATERIALS_BY_LEVEL[content.name]?.[chaosGateLevelTier];
                        rewards?.filter(r => r.image && r.image !== '/gold.webp').forEach(r => addMatTotal(r.image!, r.amount * checkedCount));
                      });
                    }
                    const matTotalsList = Array.from(matTotalsMap.entries()).map(([image, amount]) => ({ image, amount }));

                    return (
                      <div className={styles.sideMaterialSection}>
                        {/* 모바일은 위 mobileMatsToggle이 색 헤더 역할을 하므로 중복 헤더 숨김(겹침 방지). 데스크톱만 표시 */}
                        {isDesktop && <div className={styles.sideMaterialTitle}>주간 수급량</div>}
                        {!hasAny && <div className={styles.sideMaterialEmpty}>레이드를 체크하면 수급량이 표시됩니다</div>}
                        {matTotalsList.length > 0 && (
                          <div className={`${styles.sideMaterialRow} ${styles.sideMaterialTotalRow}`}>
                            <span className={styles.sideMaterialLabel}>합산</span>
                            <div className={styles.sideMaterialItems}>
                              {matTotalsList.map((item, mi) => (
                                <div key={mi} className={styles.sideMaterialItem}>
                                  <StaticIcon src={item.image} alt="" width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>
                                    {Number.isInteger(item.amount) ? item.amount.toLocaleString() : item.amount.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {hasChaos && (
                          <div className={styles.sideMaterialRow}>
                            <span className={styles.sideMaterialLabel}>{getChaosDungeonLabel(char.itemLevel) || (char.itemLevel >= 1730 ? '균열' : '전선')}</span>
                            <div className={styles.sideMaterialItems}>
                              {chaosReward.materials.map((mat, mi) => (
                                <div key={mi} className={styles.sideMaterialItem}>
                                  <StaticIcon src={mat.image} alt={mat.alt} width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>
                                    {(() => { const v = mat.daily * chaosChecks; return Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 1 }); })()}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {hasGuardian && (
                          <div className={styles.sideMaterialRow}>
                            <span className={styles.sideMaterialLabel}>{getGuardianRaidLabel(char.itemLevel) || '가토'}</span>
                            <div className={styles.sideMaterialItems}>
                              {guardianReward.materials.map((mat, mi) => (
                                <div key={mi} className={styles.sideMaterialItem}>
                                  <StaticIcon src={mat.image} alt={mat.alt} width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>
                                    {(() => { const v = mat.daily * guardianChecks; return Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 1 }); })()}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {chaosNoData && (
                          <div className={styles.sideMaterialRow}>
                            <span className={styles.sideMaterialLabel}>{getChaosDungeonLabel(char.itemLevel) || '전선'}</span>
                            <span className={styles.sideMatNoData}>데이터 없음</span>
                          </div>
                        )}
                        {guardianNoData && (
                          <div className={styles.sideMaterialRow}>
                            <span className={styles.sideMaterialLabel}>{getGuardianRaidLabel(char.itemLevel) || '가토'}</span>
                            <span className={styles.sideMatNoData}>데이터 없음</span>
                          </div>
                        )}
                        {charState.sandOfTime && (() => {
                          const stLv = charState.sandOfTimeLevel || 0;
                          const rewards = getSandOfTimeRewards(char.itemLevel);
                          const stReward = rewards[stLv];
                          if (!stReward || (stReward.gems === 0 && stReward.stones === 0)) return null;
                          const gem1Equiv = stReward.gems * SAND_GEM_TO_LV1[eventTierOf(char.itemLevel)]; // 1730=2레벨 ×3, 1750·1770=3레벨 ×9
                          return (
                            <div className={styles.sideMaterialRow}>
                              <span className={styles.sideMaterialLabel}>{eventTierOf(char.itemLevel)} 모래</span>
                              <div className={styles.sideMaterialItems}>
                                <div className={styles.sideMaterialItem}>
                                  <StaticIcon src="/1fpqrjqghk.webp" alt="보석" width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>{gem1Equiv}</span>
                                </div>
                                <div className={styles.sideMaterialItem}>
                                  <StaticIcon src="/top-destiny-breakthrough-stone5.webp" alt="위돌" width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>{stReward.stones}</span>
                                </div>
                                <div className={styles.sideMaterialItem}>
                                  <StaticIcon src="/breath-lava5.webp" alt="용숨" width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>{stReward.lavaBreath}</span>
                                </div>
                                <div className={styles.sideMaterialItem}>
                                  <StaticIcon src="/breath-glacier5.webp" alt="빙숨" width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>{stReward.glacierBreath}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                        {raidMats.map(({ raidName: rn, groupName: gn, goldFree: rFree, goldBound: rBound, materials: mats }) => (
                          <div key={rn} className={styles.sideMaterialRow}>
                            <span className={styles.sideMaterialLabel}>{raidGroupShortNames[gn] || gn}</span>
                            <div className={styles.sideMaterialItems}>
                              {mats.map((mat) => (
                                <div key={mat.itemId} className={styles.sideMaterialItem}>
                                  <StaticIcon src={mat.image} alt={mat.name} width={20} height={20} className={styles.matIcon2} />
                                  <span className={styles.sideMatOp}>×</span>
                                  <span className={styles.sideMatAmount}>{mat.amount.toLocaleString()}</span>
                                </div>
                              ))}
                              {rFree !== 0 && (
                                <div className={styles.sideMaterialItem} title="일반 골드">
                                  <StaticIcon src="/gold.webp" alt="일반 골드" width={16} height={16} className={styles.matIcon2} />
                                  <span className={rFree > 0 ? styles.sideMatGold : styles.sideMatGoldNeg}>{rFree.toLocaleString()}</span>
                                </div>
                              )}
                              {rBound !== 0 && (
                                <div className={styles.sideMaterialItem} title="귀속 골드">
                                  <StaticIcon src="/gold.webp" alt="귀속 골드" width={16} height={16} className={styles.matIcon2} style={{ filter: BOUND_GOLD_FILTER }} />
                                  <span className={rBound > 0 ? styles.sideMatGold : styles.sideMatGoldNeg} style={{ color: BOUND_GOLD_TEXT }}>{rBound.toLocaleString()}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                        {/* 공통 컨텐츠 재화 (대표 캐릭터만 — 카드가 노출되는 칸과 같다) */}
                        {isRepChar && COMMON_CONTENTS.map(content => {
                          const checkedCount = Object.entries(commonContent.checks)
                            .filter(([k, v]) => k.endsWith(`-${content.name}`) && v === true).length;
                          if (checkedCount === 0) return null;
                          const levelRewards = COMMON_CONTENT_MATERIALS_BY_LEVEL[content.name];
                          const rewards = levelRewards?.[chaosGateLevelTier];
                          if (!rewards || rewards.length === 0) return null;
                          const goldReward = rewards.find(r => r.image === '/gold.webp');
                          const nonGoldRewards = rewards.filter(r => r.image !== '/gold.webp');
                          return (
                            <div key={content.name} className={styles.sideMaterialRow}>
                              <span className={styles.sideMaterialLabel}>{content.level} {content.shortName}</span>
                              <div className={styles.sideMaterialItems}>
                                {nonGoldRewards.map((r, ri) => (
                                  <div key={ri} className={styles.sideMaterialItem}>
                                    {r.image ? (
                                      <StaticIcon src={r.image} alt={r.label} width={20} height={20} className={styles.matIcon2} />
                                    ) : (
                                      <span className={styles.sideMatTextIcon}>{r.label}</span>
                                    )}
                                    <span className={styles.sideMatOp}>×</span>
                                    <span className={styles.sideMatAmount}>
                                      {(() => { const v = r.amount * checkedCount; return Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 1 }); })()}
                                    </span>
                                  </div>
                                ))}
                                {goldReward && (
                                  <div className={styles.sideMaterialItem}>
                                    <StaticIcon src="/gold.webp" alt="골드" width={16} height={16} className={styles.matIcon2} />
                                    <span className={styles.sideMatGold}>{(goldReward.amount * checkedCount).toLocaleString()}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                  </>
                  )}

                  {/* 추가골드 + 총획득 — 접힘 상태에서도 항상 표시(앱과 동일) */}
                  <div className={isDesktop || matsOpenChars.has(char.name) ? styles.sideGoldSection : `${styles.sideGoldSection} ${styles.sideGoldSectionCollapsed}`}>
                    <div className={styles.sideGoldRow}>
                      <span className={styles.sideGoldLabel}>추가획득</span>
                      <span className={styles.sideGoldValue}>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={(charState.additionalGold ?? 0).toLocaleString()}
                          onChange={(e) => {
                            const num = parseInt(e.target.value.replace(/,/g, '')) || 0;
                            updateAdditionalGold(char.name, num);
                          }}
                          className={styles.sideGoldInput}
                          onClick={(e) => { e.stopPropagation(); (e.target as HTMLInputElement).select(); }}
                        />G
                      </span>
                    </div>
                    <div className={styles.sideGoldRow}>
                      <span className={styles.sideGoldLabel}>총 획득</span>
                      <span className={styles.sideGoldTotal}>{charGold.toLocaleString()}G</span>
                    </div>
                    {charGold > 0 && (
                      <div className={styles.sideGoldRow}>
                        <span className={styles.sideGoldLabel} style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                          일반/귀속
                        </span>
                        <span className={styles.sideGoldValue} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem' }}>
                            <Image src="/gold.webp" alt="일반" width={10} height={10} style={{ borderRadius: '2px' }} />
                            {charFree.toLocaleString()}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.15rem', color: BOUND_GOLD_TEXT }}>
                            <Image src="/gold.webp" alt="귀속" width={10} height={10} style={{ borderRadius: '2px', filter: BOUND_GOLD_FILTER }} />
                            {charBound.toLocaleString()}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {/* 1640 미만: 수급량 상자가 없으면 flex 래퍼에서 카드가 전폭으로 늘어나
                  raidCard(aspect-ratio:1)까지 커진다 → 같은 폭을 차지하는 투명 자리채움으로 방지 */}
              {char.itemLevel < 1640 && isDesktop && (
                <div className={styles.dailySideBox} aria-hidden="true" style={{ visibility: 'hidden' }} />
              )}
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


        {/* 안내 문구 */}
        {characters.length > 0 && !isDemo && (
          <div className={styles.notice}>
            <p>매주 수요일 06:00 이후 첫 접속 시 이전 주 골드가 자동 저장됩니다.</p>
            <p>레이드 체크 후 상단의 '저장하기' 버튼을 눌러야 변경사항이 반영됩니다.</p>
            <p>체크한 숙제는 날짜별 기록으로 남아 '달력'에서 과거 기록과 골드·재료 정산을 확인할 수 있으며, 저장 시 계정에 백업되어 앱과도 공유됩니다.</p>
            <p>카오스게이트, 필드보스, 복주머니 등은 재료의 가치는 제외하고 획득하는 골드만 설정했습니다.</p>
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
                                {diffLabel === r.name ? '단일' : diffLabel} <span className={styles.raidEditDiffLv}>{r.level}</span>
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

        {/* 숙제 기록 달력 (원정대 1 — 앱과 동일 기록 공유) */}
        {!isDemo && activeExpedition === 1 && characters.length > 0 && calendarOpen && (
          <HomeworkCalendar
            show={calendarOpen}
            onClose={() => setCalendarOpen(false)}
            log={activityLog}
            todayKey={todayGameDateKey()}
            characters={characters.map(c => ({ name: c.name, imageUrl: c.imageUrl }))}
            initialChar={calendarChar}
            maxLevel={maxCharLevel}
          />
        )}

        {/* 캐릭터 등록 모달 (2단계) */}
        {!isDemo && <Modal show={showRegisterModal} onHide={closeRegisterModal} centered size={registerStep === 2 ? 'lg' : undefined}>
          <Modal.Header closeButton>
            <Modal.Title>
              {registerStep === 1
                ? `캐릭터 검색${activeExpedition > 1 ? ` (원정대 ${activeExpedition})` : ''}`
                : `원정대${activeExpedition > 1 ? ` ${activeExpedition}` : ''} 선택 (${selectedCharNames.size}/6)`}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {registerStep === 1 ? (
              <>
                <Form.Group>
                  <Form.Label>캐릭터 이름</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="캐릭터 이름을 입력하세요"
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchSiblings()}
                  />
                  <Form.Text className="text-muted">
                    입력한 캐릭터의 원정대 전체가 검색됩니다.
                  </Form.Text>
                </Form.Group>
              </>
            ) : (
              <>
                {/* 선택된 캐릭터 (드래그로 순서 변경) */}
                {selectedCharOrder.filter(n => selectedCharNames.has(n)).length > 0 && (
                  <div className={styles.selectedList}>
                    <div className={styles.selectedListTitle}>선택된 캐릭터 · 골드 획득 {selectedGoldNames.size}/{GOLD_CHAR_MAX} (지정 밖 캐릭터는 레이드 골드 전부 귀속)</div>
                    {selectedCharOrder.filter(n => selectedCharNames.has(n)).map((name, idx) => {
                      const char = allSiblings.find(c => c.name === name);
                      if (!char) return null;
                      const isRep = selectedRepChar === name;
                      return (
                        <div
                          key={`${idx}-${name}`}
                          className={`${styles.selectedItem} ${isRep ? styles.selectedRep : ''}`}
                        >
                          <button className={styles.orderArrowBtn} onClick={() => moveCharOrder(name, -1)} disabled={idx === 0}>▲</button>
                          <button className={styles.orderArrowBtn} onClick={() => moveCharOrder(name, 1)} disabled={idx === selectedCharOrder.filter(n => selectedCharNames.has(n)).length - 1}>▼</button>
                          <span className={styles.selectedNum}>{idx + 1}</span>
                          <div className={styles.selectInfo}>
                            <span className={styles.selectName}>{char.name}</span>
                            <span className={styles.selectDetails}>{char.class} · Lv.{char.itemLevel.toFixed(0)}</span>
                          </div>
                          <button
                            className={`${styles.orderRepBtn} ${selectedGoldNames.has(name) ? styles.orderGoldActive : ''}`}
                            onClick={() => toggleGoldChar(name)}
                            disabled={!selectedGoldNames.has(name) && selectedGoldNames.size >= GOLD_CHAR_MAX}
                            title={selectedGoldNames.has(name) ? '골드 획득 캐릭터' : '골드 지정 밖 — 레이드 골드 전부 귀속'}
                          >골드</button>
                          <button
                            className={`${styles.orderRepBtn} ${isRep ? styles.orderRepActive : ''}`}
                            onClick={() => setSelectedRepChar(isRep ? '' : name)}
                          >대표</button>
                          <button className={styles.removeCharBtn} onClick={() => toggleCharacterSelection(name)}>✕</button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* 추가 가능한 캐릭터 */}
                <div className={styles.characterSelectGrid}>
                  {allSiblings.filter(c => !selectedCharNames.has(c.name)).map((char) => {
                    const tooLow = char.itemLevel < 1640;
                    const canSelect = !tooLow;
                    return (
                      <div
                        key={char.name}
                        className={`${styles.characterSelectItem} ${!canSelect ? styles.disabled : ''}`}
                        onClick={() => canSelect && toggleCharacterSelection(char.name)}
                      >
                        <div className={styles.selectCheckbox}>+</div>
                        <div className={styles.selectInfo}>
                          <span className={styles.selectName}>{char.name}</span>
                          <span className={styles.selectDetails}>{char.class} · Lv.{char.itemLevel.toFixed(0)}{tooLow && ' (1640 미만)'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {registerError && (
              <Alert variant="danger" className="mt-3 mb-0">
                {registerError}
              </Alert>
            )}
          </Modal.Body>
          <Modal.Footer>
            {registerStep === 1 ? (
              <>
                <Button variant="secondary" size="sm" onClick={closeRegisterModal}>
                  취소
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSearchSiblings}
                  disabled={isSearching || !registerName.trim()}
                >
                  {isSearching ? <Spinner animation="border" size="sm" /> : '검색'}
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" size="sm" onClick={() => setRegisterStep(1)}>
                  뒤로
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleRegister}
                  disabled={isRegistering || selectedCharNames.size === 0}
                >
                  {isRegistering ? <Spinner animation="border" size="sm" /> : `${selectedCharNames.size}개 캐릭터 등록`}
                </Button>
              </>
            )}
          </Modal.Footer>
        </Modal>}

        {/* 원정대 편집 모달 */}
        {!isDemo && <Modal show={showEditModal} onHide={() => setShowEditModal(false)} centered size="lg">
          <Modal.Header closeButton>
            <Modal.Title>원정대{activeExpedition > 1 ? ` ${activeExpedition}` : ''} 편집 ({selectedCharNames.size}명 · 골드 {selectedGoldNames.size}/{GOLD_CHAR_MAX})</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
              <small className="text-muted">게임에서 캐릭터를 지우거나 새로 만들었다면 원정대를 갱신하세요.</small>
              <Button variant="outline-primary" size="sm" onClick={handleRefreshRoster} disabled={isRefreshingRoster} style={{ whiteSpace: 'nowrap' }}>
                {isRefreshingRoster ? <Spinner animation="border" size="sm" /> : '원정대 갱신'}
              </Button>
            </div>
            {rosterMessage && <Alert variant="info" className="py-2 px-3 small">{rosterMessage}</Alert>}
            {allSiblings.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-muted mb-0">
                  원정대 정보가 없습니다. 캐릭터를 다시 등록해주세요.
                </p>
              </div>
            ) : (
              <>
                {selectedCharOrder.filter(n => selectedCharNames.has(n)).length > 0 && (
                  <div className={styles.selectedList}>
                    <div className={styles.selectedListTitle}>선택된 캐릭터 · 골드 획득 {selectedGoldNames.size}/{GOLD_CHAR_MAX} (지정 밖 캐릭터는 레이드 골드 전부 귀속)</div>
                    {selectedCharOrder.filter(n => selectedCharNames.has(n)).map((name, idx) => {
                      const char = allSiblings.find(c => c.name === name);
                      if (!char) return null;
                      const isRep = selectedRepChar === name;
                      return (
                        <div
                          key={`${idx}-${name}`}
                          className={`${styles.selectedItem} ${isRep ? styles.selectedRep : ''}`}
                        >
                          <button className={styles.orderArrowBtn} onClick={() => moveCharOrder(name, -1)} disabled={idx === 0}>▲</button>
                          <button className={styles.orderArrowBtn} onClick={() => moveCharOrder(name, 1)} disabled={idx === selectedCharOrder.filter(n => selectedCharNames.has(n)).length - 1}>▼</button>
                          <span className={styles.selectedNum}>{idx + 1}</span>
                          <div className={styles.selectInfo}>
                            <span className={styles.selectName}>{char.name}</span>
                            <span className={styles.selectDetails}>{char.class} · Lv.{char.itemLevel.toFixed(0)}</span>
                          </div>
                          <button
                            className={`${styles.orderRepBtn} ${selectedGoldNames.has(name) ? styles.orderGoldActive : ''}`}
                            onClick={() => toggleGoldChar(name)}
                            disabled={!selectedGoldNames.has(name) && selectedGoldNames.size >= GOLD_CHAR_MAX}
                            title={selectedGoldNames.has(name) ? '골드 획득 캐릭터' : '골드 지정 밖 — 레이드 골드 전부 귀속'}
                          >골드</button>
                          <button
                            className={`${styles.orderRepBtn} ${isRep ? styles.orderRepActive : ''}`}
                            onClick={() => setSelectedRepChar(isRep ? '' : name)}
                          >대표</button>
                          <button className={styles.removeCharBtn} onClick={() => toggleCharacterSelection(name)}>✕</button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className={styles.characterSelectGrid}>
                  {allSiblings.filter(c => !selectedCharNames.has(c.name)).map((char) => {
                    const tooLow = char.itemLevel < 1640;
                    const canSelect = !tooLow;
                    return (
                      <div
                        key={char.name}
                        className={`${styles.characterSelectItem} ${!canSelect ? styles.disabled : ''}`}
                        onClick={() => canSelect && toggleCharacterSelection(char.name)}
                      >
                        <div className={styles.selectCheckbox}>+</div>
                        <div className={styles.selectInfo}>
                          <span className={styles.selectName}>{char.name}</span>
                          <span className={styles.selectDetails}>{char.class} · Lv.{char.itemLevel.toFixed(0)}{tooLow && ' (1640 미만)'}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Modal.Body>
          <Modal.Footer className="d-flex justify-content-between">
            <Button
              variant="outline-danger"
              size="sm"
              onClick={handleDeleteExpedition}
              disabled={isRegistering}
            >
              원정대 삭제
            </Button>
            <div className="d-flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setShowEditModal(false)}>
                취소
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleEditSave}
                disabled={isRegistering || selectedCharNames.size === 0 || allSiblings.length === 0}
              >
                {isRegistering ? <Spinner animation="border" size="sm" /> : '저장'}
              </Button>
            </div>
          </Modal.Footer>
        </Modal>}

        {/* 닉네임 미설정 시 모달 */}
        {!isDemo && userProfile && !userProfile.nickname && <NicknameModal />}

      </Container>
      {valueInfo && <ContentValueModal target={valueInfo} onClose={closeValueInfo} />}
    </div>
  );
}
