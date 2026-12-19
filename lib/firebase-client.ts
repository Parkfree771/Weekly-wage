// Firebase 클라이언트 SDK 설정 (브라우저 전용)
// ⚠️ 여기서는 app + auth 만 초기화한다.
//    firestore 는 로그인 기능에서만 필요하므로 lib/firebase-firestore.ts 로 분리해
//    글로벌 번들(모든 페이지)에 firestore(~250KB)가 딸려오지 않게 한다.
//    storage(클라이언트 SDK)는 사용처가 없어 제거함. 가격 데이터(latest.json)는
//    /api/price-data/* (서버 firebase-admin)로 받으므로 클라이언트 storage 와 무관하다.
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  Auth,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Firebase 앱 초기화 (중복 방지)
let app: FirebaseApp;
let auth: Auth;

if (typeof window !== 'undefined') {
  if (getApps().length === 0) {
    app = initializeApp(firebaseConfig);
    // getAuth 대신 initializeAuth — getAuth 는 팝업 처리기(popupRedirectResolver)를 같이 걸어서
    // 모바일·사파리에서 로그인 팝업용 iframe(authDomain/__/auth/iframe)과 구글 API 스크립트를
    // 모든 페이지에서 미리 받는다. 로그인 안 하는 방문자에겐 쓸모없는 로딩이라 빼고,
    // 팝업 처리기는 로그인 버튼을 누를 때만 넘긴다(AuthContext 의 signInWithPopup 세 번째 인자).
    // persistence 는 getAuth 기본값과 같은 순서 — 기존 로그인 세션이 그대로 이어진다.
    auth = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
  } else {
    app = getApps()[0];
    auth = getAuth(app);
  }
}

export { app, auth };
