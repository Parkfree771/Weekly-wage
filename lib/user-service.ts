// 사용자 데이터 관리 서비스

import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase-firestore';
import {
  UserProfile,
  Character,
  WeeklyChecklist,
  createEmptyWeeklyState,
} from '@/types/user';

// 캐릭터 등록 (로아 API로 조회 후 저장)
export async function registerCharacter(
  uid: string,
  characterName: string
): Promise<{ success: boolean; characters?: Character[]; error?: string }> {
  try {
    // 로아 API로 캐릭터 정보 조회 (profile, siblings 포함)
    // 등록은 명시적 액션 — refresh=1로 라우트가 캐시 없이 최신을 반환한다
    const response = await fetch(`/api/lostark?characterName=${encodeURIComponent(characterName)}&refresh=1`);

    if (!response.ok) {
      if (response.status === 404) {
        return { success: false, error: '캐릭터를 찾을 수 없습니다.' };
      }
      return { success: false, error: '캐릭터 정보를 가져오는데 실패했습니다.' };
    }

    const data = await response.json();
    const profile = data.profile;
    const siblings = data.siblings;

    if (!siblings || !Array.isArray(siblings) || siblings.length === 0) {
      return { success: false, error: '캐릭터 정보를 찾을 수 없습니다.' };
    }

    // siblings 데이터로 기본 캐릭터 목록 생성
    let characters: Character[] = siblings.map((char: any) => ({
      name: char.CharacterName || '',
      server: char.ServerName || '',
      class: char.CharacterClassName || '',
      itemLevel: parseFloat(char.ItemAvgLevel?.replace(/,/g, '') || '0'),
      combatLevel: char.CharacterLevel || 0,
      imageUrl: '', // 페이지 로드 시 별도로 가져옴
      lastUpdated: new Date().toISOString(),
    }));

    // 검색한 캐릭터의 이미지는 바로 설정 (profile에서 가져옴)
    if (profile) {
      const mainCharIndex = characters.findIndex(c => c.name === profile.CharacterName);
      if (mainCharIndex !== -1) {
        characters[mainCharIndex].imageUrl = profile.CharacterImage || '';
        characters[mainCharIndex].itemLevel = parseFloat(profile.ItemMaxLevel?.replace(/,/g, '') || characters[mainCharIndex].itemLevel.toString());
      }
    }

    // 레벨 높은 순 정렬
    characters.sort((a, b) => b.itemLevel - a.itemLevel);

    // 현재 사용자 프로필 가져오기
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    const currentProfile = userSnap.exists() ? userSnap.data() as UserProfile : null;

    // 주간 체크리스트 초기화 (기존 데이터 유지하면서 새 캐릭터 추가)
    const weeklyChecklist: WeeklyChecklist = currentProfile?.weeklyChecklist || {};

    characters.forEach(char => {
      if (!weeklyChecklist[char.name]) {
        weeklyChecklist[char.name] = createEmptyWeeklyState(char.itemLevel);
      }
    });

    // DB 업데이트
    await updateDoc(userRef, {
      characters,
      mainCharacter: characters[0]?.name || characterName,
      weeklyChecklist,
      lastUpdated: new Date().toISOString(),
    });

    return { success: true, characters };
  } catch (error) {
    console.error('캐릭터 등록 오류:', error);
    return { success: false, error: '캐릭터 등록에 실패했습니다.' };
  }
}

// 프로필의 전투력 문자열("5,700.12") → 숫자. 없으면 undefined (Firestore 는 undefined 필드를 못 쓰니 키째로 뺀다)
function parseCombatPower(value: unknown): number | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const n = parseFloat(value.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

// 캐릭터 정보 갱신 (API에서 정보만 가져옴 - DB 저장 안함)
export async function refreshCharacter(
  characterName: string
): Promise<{ success: boolean; character?: Character; error?: string }> {
  try {
    // 갱신 버튼은 명시적 액션 — refresh=1로 라우트가 캐시 없이 최신을 반환한다
    const response = await fetch(`/api/lostark?characterName=${encodeURIComponent(characterName)}&refresh=1`);

    if (!response.ok) {
      return { success: false, error: '캐릭터 정보를 가져오는데 실패했습니다.' };
    }

    const data = await response.json();
    const profile = data.profile;

    if (!profile) {
      return { success: false, error: '캐릭터 프로필을 찾을 수 없습니다.' };
    }

    // 아이템 레벨 파싱 (ItemAvgLevel 사용)
    const itemLevelStr = profile.ItemAvgLevel || '0';
    const parsedLevel = parseFloat(itemLevelStr.replace(/,/g, ''));

    const combatPower = parseCombatPower(profile.CombatPower);

    // profile에서 가져오면 이미지도 있음
    const updatedCharacter: Character = {
      name: profile.CharacterName || characterName,
      server: profile.ServerName || '',
      class: profile.CharacterClassName || '',
      itemLevel: parsedLevel,
      combatLevel: profile.CharacterLevel || 0,
      ...(combatPower != null ? { combatPower } : {}),
      imageUrl: profile.CharacterImage || '',
      lastUpdated: new Date().toISOString(),
    };

    return { success: true, character: updatedCharacter };
  } catch (error) {
    console.error('캐릭터 갱신 오류:', error);
    return { success: false, error: '캐릭터 갱신에 실패했습니다.' };
  }
}

// 마이페이지 이미지 백필에서 이 세션에 이미 조회한 캐릭터 이름
const imageBackfillAttempted = new Set<string>();

// 여러 캐릭터의 이미지 · 전투력을 순차적으로 가져와서 업데이트 (둘 중 하나라도 비어 있는 캐릭터만)
// preloadedProfile: 호출부가 이미 들고 있는 프로필 — 넘기면 같은 문서 getDoc 재조회를 생략한다
export async function updateCharacterImages(
  uid: string,
  characterNames: string[],
  expeditionIndex: 1 | 2 | 3 = 1,
  preloadedProfile?: UserProfile
): Promise<{ success: boolean; updated?: boolean; error?: string }> {
  try {
    const userRef = doc(db, 'users', uid);

    let userProfile: UserProfile;
    if (preloadedProfile) {
      userProfile = preloadedProfile;
    } else {
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        return { success: false, error: '사용자를 찾을 수 없습니다.' };
      }
      userProfile = userSnap.data() as UserProfile;
    }

    // 원정대별 데이터 읽기 — 요소까지 복사한다.
    // preloadedProfile은 React 컨텍스트의 살아있는 상태 객체일 수 있으므로
    // 얕은 배열 복사만 하면 아래 imageUrl/itemLevel 대입이 컨텍스트 상태를 직접 변형하게 된다.
    let characters: Character[];
    if (expeditionIndex === 1) {
      characters = (userProfile.characters || []).map(c => ({ ...c }));
    } else {
      const expKey = expeditionIndex === 2 ? 'expedition2' : 'expedition3';
      characters = (userProfile[expKey]?.characters || []).map(c => ({ ...c }));
    }

    let updated = false;
    let imageUpdated = false;

    // 순차적으로 각 캐릭터의 이미지 가져오기 (API rate limit 고려)
    for (const charName of characterNames) {
      const charIndex = characters.findIndex(c => c.name === charName);
      if (charIndex === -1 || (characters[charIndex].imageUrl && characters[charIndex].combatPower != null)) continue;
      // 이 세션에서 이미 시도한 캐릭터는 다시 묻지 않는다 — 이미지가 끝내 안 오는 캐릭터(삭제·개명)가
      // 마이페이지를 열 때마다 /api/lostark 를 태우던 것을 막는다
      if (imageBackfillAttempted.has(charName)) continue;
      imageBackfillAttempted.add(charName);

      try {
        // 프로필만 쓰므로 siblings=0 — 로아 API 를 3회가 아니라 1회만 부른다
        const response = await fetch(`/api/lostark?characterName=${encodeURIComponent(charName)}&siblings=0`);
        if (response.ok) {
          const data = await response.json();
          if (!characters[charIndex].imageUrl && data.profile?.CharacterImage) {
            characters[charIndex].imageUrl = data.profile.CharacterImage;
            characters[charIndex].itemLevel = parseFloat(data.profile.ItemMaxLevel?.replace(/,/g, '') || characters[charIndex].itemLevel.toString());
            updated = true;
            imageUpdated = true;
          }
          const combatPower = parseCombatPower(data.profile?.CombatPower);
          if (combatPower != null && characters[charIndex].combatPower !== combatPower) {
            characters[charIndex].combatPower = combatPower;
            updated = true;
          }
        }
        // API rate limit 방지를 위한 딜레이
        await new Promise(resolve => setTimeout(resolve, 200));
      } catch (e) {
        console.error(`캐릭터 ${charName} 이미지 로드 실패:`, e);
      }
    }

    if (updated) {
      // 레벨 순 정렬 — 이미지를 새로 받은 경우만(예전 동작 그대로). 전투력만 채운 경우는 사용자가 정한 순서를 건드리지 않는다
      if (imageUpdated) characters.sort((a, b) => b.itemLevel - a.itemLevel);

      // characters 필드만 쓴다. 체크리스트 시딩은 등록 시(registerCharacter)와
      // UI 가드(|| createEmptyWeeklyState)가 이미 담당하고, 여기서 weeklyChecklist를
      // 통째로 쓰면 동시에 도는 주간 초기화 쓰기를 낡은 스냅샷으로 덮어쓸 수 있다.
      if (expeditionIndex === 1) {
        await updateDoc(userRef, { characters });
      } else {
        const prefix = expeditionIndex === 2 ? 'expedition2' : 'expedition3';
        await updateDoc(userRef, {
          [`${prefix}.characters`]: characters,
        });
      }
    }

    return { success: true, updated };
  } catch (error) {
    console.error('캐릭터 이미지 업데이트 오류:', error);
    return { success: false, error: '이미지 로드에 실패했습니다.' };
  }
}
