'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  User,
  signInWithPopup,
  GoogleAuthProvider,
  OAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  reauthenticateWithPopup,
  browserPopupRedirectResolver,
} from 'firebase/auth';
// ⚠️ AuthContext 는 root layout 에 있어 "모든 페이지"에 로드된다.
//    firestore(~250KB)를 정적 import 하면 비로그인 방문자도 전부 받게 되므로,
//    firestore(db + 함수)는 로그인 유저 처리 시점에 동적 import 한다.
//    auth 는 자동 로그인 상태 확인에 항상 필요하므로 정적 유지.
//    nickname-service 는 내부적으로 firestore 를 동적 로딩하므로 정적 import 해도 안전.
import { auth } from '@/lib/firebase-client';
import { claimNickname, releaseNickname } from '@/lib/nickname-service';

// ⚠️ import type 필수 — types/user.ts 는 이름과 달리 런타임 헬퍼(411줄)를 갖고 있고
//    거기서 data/raids → data/rewardTable(39KB, 전 레이드 보상표)까지 끌고 온다.
//    값으로 import 하면 AuthProvider 가 root layout 에 있는 탓에 그 체인이 통째로
//    "모든 페이지" 공용 번들에 실린다. 아래 4개는 전부 type 이므로 type import 로 고정.
import type {
  UserProfile as UserProfileType,
  Character,
  WeeklyChecklist,
  UserConsents,
} from '@/types/user';

// 사용자 프로필 타입 (types/user.ts에서 가져옴)
export type UserProfile = UserProfileType;
export type { Character, WeeklyChecklist, UserConsents };

type AuthContextType = {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  error: string | null;
  needsConsent: boolean;  // 신규 사용자 동의 필요 여부
  needsNickname: boolean; // 기존 사용자 닉네임 미설정
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  completeRegistration: (nickname: string) => Promise<void>;  // 동의 후 가입 완료 (닉네임 포함)
  cancelRegistration: () => Promise<void>;    // 동의 거부 시 취소
  setNickname: (nickname: string) => Promise<void>;  // 닉네임 설정/변경
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsConsent, setNeedsConsent] = useState(false);
  const [needsNickname, setNeedsNickname] = useState(false);

  // 기존 사용자 프로필 가져오기 (신규 사용자는 생성하지 않음)
  // 읽기 전용이어야 한다. onAuthStateChanged와 refreshUserProfile이 모두 이 함수를 타므로
  // 여기서 쓰기를 하면 로그인 상태의 모든 페이지 로드마다 users 문서에 쓰기가 발생한다.
  const fetchUserProfile = async (firebaseUser: User): Promise<UserProfile | null> => {
    const { db } = await import('@/lib/firebase-firestore');
    const { doc, getDoc } = await import('firebase/firestore');
    const userRef = doc(db, 'users', firebaseUser.uid);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      const existingProfile = userSnap.data() as UserProfile;
      return { ...existingProfile, uid: firebaseUser.uid };
    }

    // 신규 사용자: null 반환 (동의 후 생성)
    return null;
  };

  // 동의 후 신규 사용자 프로필 생성
  const createUserProfile = async (firebaseUser: User, nickname: string): Promise<UserProfile> => {
    const { db } = await import('@/lib/firebase-firestore');
    const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
    const userRef = doc(db, 'users', firebaseUser.uid);
    const now = serverTimestamp();

    // 닉네임 등록 (nicknames 컬렉션)
    await claimNickname(nickname, firebaseUser.uid);

    const newProfile: UserProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: firebaseUser.displayName,
      photoURL: firebaseUser.photoURL,
      nickname,
      consents: {
        privacyPolicy: { agreed: true, agreedAt: now },
        emailCollection: { agreed: true, agreedAt: now },
        profileCollection: { agreed: true, agreedAt: now },
        characterData: { agreed: true, agreedAt: now },
      },
      characters: [],
      weeklyChecklist: {},
      uiSettings: {},
      createdAt: now,
      lastLoginAt: now,
    };

    await setDoc(userRef, newProfile);
    return newProfile;
  };

  // 사용자 프로필 새로고침
  const refreshUserProfile = async () => {
    if (!user) return;
    try {
      const profile = await fetchUserProfile(user);
      if (profile) {
        setUserProfile(profile);
      }
    } catch (err) {
      console.error('프로필 새로고침 실패:', err);
    }
  };

  // 로그인 공통 처리: 기존 사용자는 바로, 신규는 동의 플로우로
  const handleSignedIn = async (firebaseUser: User) => {
    const profile = await fetchUserProfile(firebaseUser);
    if (profile) {
      setUserProfile(profile);
      setNeedsConsent(false);
    } else {
      setUser(firebaseUser);
      setNeedsConsent(true);
    }
  };

  // Google 로그인
  const signInWithGoogle = async () => {
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
      await handleSignedIn(result.user);
    } catch (err: any) {
      console.error('Google 로그인 실패:', err);
      setError(err.message || '로그인에 실패했습니다.');
      throw err;
    }
  };

  // Apple 로그인 (앱과 같은 계정을 쓰기 위한 웹 지원 — Firebase 콘솔 Apple 공급자에 Services ID 필요)
  const signInWithApple = async () => {
    setError(null);
    try {
      const provider = new OAuthProvider('apple.com');
      provider.addScope('email');
      provider.addScope('name');
      const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
      await handleSignedIn(result.user);
    } catch (err: any) {
      console.error('Apple 로그인 실패:', err);
      setError(err.message || '로그인에 실패했습니다.');
      throw err;
    }
  };

  // 동의 후 가입 완료
  const completeRegistration = async (nickname: string) => {
    if (!user) return;

    try {
      const profile = await createUserProfile(user, nickname);
      setUserProfile(profile);
      setNeedsConsent(false);
      setNeedsNickname(false);
    } catch (err: any) {
      console.error('가입 완료 실패:', err);
      setError(err.message || '가입에 실패했습니다.');
      throw err;
    }
  };

  // 닉네임 설정/변경
  const setNicknameFunc = async (nickname: string) => {
    if (!user || !userProfile) return;

    try {
      // 기존 닉네임이 있으면 해제
      if (userProfile.nickname) {
        await releaseNickname(userProfile.nickname);
      }
      // 새 닉네임 등록
      await claimNickname(nickname, user.uid);
      setUserProfile(prev => prev ? { ...prev, nickname } : prev);
      setNeedsNickname(false);
    } catch (err: any) {
      console.error('닉네임 설정 실패:', err);
      throw err;
    }
  };

  // 동의 거부 시 가입 취소
  const cancelRegistration = async () => {
    try {
      // Firebase Auth에서 로그아웃만 (계정 삭제 안 함 - 아직 DB에 없음)
      await firebaseSignOut(auth);
      setUser(null);
      setUserProfile(null);
      setNeedsConsent(false);
      setNeedsNickname(false);
    } catch (err: any) {
      console.error('가입 취소 실패:', err);
    }
  };

  // 로그아웃
  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      setUser(null);
      setUserProfile(null);
      setNeedsConsent(false);
      setNeedsNickname(false);
    } catch (err: any) {
      console.error('로그아웃 실패:', err);
      setError(err.message || '로그아웃에 실패했습니다.');
      throw err;
    }
  };

  // 계정 탈퇴
  const deleteAccount = async () => {
    if (!user) return;
    try {
      // 1. 재인증 (보안상 최근 로그인 필요) — 가입한 공급자(구글/애플)로 재인증해야 성공한다
      const providerId = user.providerData[0]?.providerId;
      const provider = providerId === 'apple.com'
        ? new OAuthProvider('apple.com')
        : new GoogleAuthProvider();
      await reauthenticateWithPopup(user, provider, browserPopupRedirectResolver);

      // 2. 점유 중인 닉네임 해제 (안 하면 탈퇴 후에도 닉네임이 영구 점유됨)
      if (userProfile?.nickname) {
        try {
          await releaseNickname(userProfile.nickname);
        } catch {
          // 닉네임 해제 실패는 탈퇴를 막지 않음
        }
      }

      // 3. Firestore에서 사용자 데이터 삭제
      const { db } = await import('@/lib/firebase-firestore');
      const { doc, deleteDoc } = await import('firebase/firestore');
      const userRef = doc(db, 'users', user.uid);
      await deleteDoc(userRef);

      // 4. Firebase Auth 계정 삭제
      await user.delete();

      // 4. 상태 초기화
      setUser(null);
      setUserProfile(null);
      setNeedsConsent(false);
      setNeedsNickname(false);
    } catch (err: any) {
      console.error('계정 삭제 실패:', err);
      setError(err.message || '계정 삭제에 실패했습니다.');
      throw err;
    }
  };

  // 인증 상태 변화 감지
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      try {
        if (firebaseUser) {
          setUser(firebaseUser);
          const profile = await fetchUserProfile(firebaseUser);

          if (profile) {
            setUserProfile(profile);
            setNeedsConsent(false);
          } else {
            // 신규 사용자 (동의 화면에서 이탈했다가 다시 온 경우)
            setNeedsConsent(true);
          }
        } else {
          setUser(null);
          setUserProfile(null);
          setNeedsConsent(false);
        }
      } catch (err) {
        console.error('인증 상태 처리 오류:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
        error,
        needsConsent,
        needsNickname,
        signInWithGoogle,
        signInWithApple,
        signOut,
        refreshUserProfile,
        deleteAccount,
        completeRegistration,
        cancelRegistration,
        setNickname: setNicknameFunc,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
