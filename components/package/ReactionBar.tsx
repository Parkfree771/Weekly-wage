'use client';

// 반응(따봉·흠) — 비로그인 포함 1글 1표, 둘 중 하나만. 갤러리 카드와 상세(댓글 위)가 같이 쓴다.
//
// 저장 구조:
// 카운트는 Firestore packageStats/all(서버만 씀 — /api/package/stats, react 응답의 stats). 부모가 넘기는 likeCount/sosoCount 는
// ISR 스냅샷 → 최신 집계 순으로 바뀔 수 있고, 여기서는 "가장 최근에 받은 서버 값(base)" 위에
// "아직 서버에 안 보낸 내 표의 증감" 만 더해 그린다. 서버 값에는 이미 보낸 내 표가 들어 있으므로
// 이 둘을 섞어도 이중 계산이 안 난다.
// "내가 뭘 눌렀는지"는 서버에 묻지 않는다 — 화면용은 localStorage, 중복 방지용 진실은 서버의
// httpOnly 쿠키(/api/package/react).
// 클릭은 즉시 화면에 반영하고, 연타가 멎은 뒤(REACT_FLUSH_MS) 최종 상태 한 번만 보낸다 —
// "따봉→취소→따봉" 이 요청 1회·쓰기 0회가 된다.

import { useEffect, useRef, useState } from 'react';
import { getStats, publishOwnStats, subscribeStats } from '@/lib/package-stats-client';
import ReactionLottie, { type ReactionLottieHandle } from '@/components/package/ReactionLottie';
import styles from './ReactionBar.module.css';

// 순서 고정: 따봉 → 흠. title 은 마우스 올렸을 때 뜨는 말풍선
const REACTIONS = [
  { key: 'like', label: '따봉', tip: '살 만하다', path: '/lottie/react-like.json' },
  { key: 'soso', label: '흠', tip: '글쎄', path: '/lottie/react-soso.json' },
] as const;
export type ReactionKey = (typeof REACTIONS)[number]['key'];

// 로티 색 통일 — "노란 이모지" 한 가지 톤. 선은 글자색(라이트 남색 / 다크 밝은색), 채움은 전부 이모지 노랑.
// 따봉(wired 267)·흠(wired 2340) 두 파일의 원본색을 같은 두 값으로 모은다.
export const EMOJI_YELLOW = '#ffc738';
// 24px 로 줄이면 원본 선이 실처럼 얇아져 표정이 안 읽힌다 — 선만 1.6배 굵힌다
const REACTION_STROKE = 1.6;
const REACTION_RECOLOR: Record<string, string> = {
  // 선 — 카드 안에서는 --gc-text, 밖(상세)에서는 --text-primary
  'rgb(18,19,49)': 'var(--gc-text, var(--text-primary))',
  // 채움
  'rgb(255,199,56)': EMOJI_YELLOW,          // 흠 얼굴
  'rgb(44,165,141)': EMOJI_YELLOW,          // 따봉 엄지
  'rgb(249,201,192)': EMOJI_YELLOW,         // 따봉 손
};

const LS_KEY = 'pkgRx';
const REACT_FLUSH_MS = 250;
type ReactionDelta = { like: number; soso: number };
type Counts = { like: number; soso: number };

function readMyReactions(): Record<string, ReactionKey> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}
function writeMyReaction(postId: string, r: ReactionKey | null) {
  try {
    const all = readMyReactions();
    if (r) all[postId] = r;
    else delete all[postId];
    localStorage.setItem(LS_KEY, JSON.stringify(all));
  } catch {
    /* 사생활 모드 등 — 화면 상태만으로 동작 */
  }
}
// a 표에서 b 표로 바뀔 때 카운트 증감
const reactionDiff = (a: ReactionKey | null, b: ReactionKey | null): ReactionDelta => ({
  like: Number(b === 'like') - Number(a === 'like'),
  soso: Number(b === 'soso') - Number(a === 'soso'),
});

type Props = {
  postId: string;
  likeCount: number;
  sosoCount: number;
  /** 로티 한 변(px). 기본 24 — 갤러리 카드 알약 크기 */
  size?: number;
  /** 알약 안에 "따봉"/"흠" 글자를 같이 쓴다 (상세처럼 여유가 있는 곳) */
  showLabels?: boolean;
  /** 따봉만 — 아바타 글은 '흠' 을 두지 않는다(남의 착장에 부정 반응은 상처라서) */
  likeOnly?: boolean;
  className?: string;
};

export default function ReactionBar({ postId, likeCount, sosoCount, size = 24, showLabels = false, likeOnly = false, className }: Props) {
  // 상세는 SSR 이라 localStorage 를 초기값에서 읽으면 서버/클라 첫 화면이 어긋난다 — 마운트 뒤에 읽는다
  const [mine, setMine] = useState<ReactionKey | null>(null);
  // 세션 캐시(package-stats-client)가 아는 최신 서버값. prop 은 ISR 스냅샷이거나 CDN 캐시(최대 30분)라
  // 내 표가 빠진 낡은 값일 수 있어, 버전(updatedAt)이 더 새로운 쪽인 캐시를 우선한다.
  const [known, setKnown] = useState<Counts | null>(null);
  // 아직 서버에 반영 안 된 내 표의 증감 = diff(보낸 표, 지금 표). 서버 값 위에 이것만 더한다.
  const [pending, setPending] = useState<ReactionDelta>({ like: 0, soso: 0 });
  const mineRef = useRef<ReactionKey | null>(null);
  const syncedRef = useRef<ReactionKey | null>(null); // 서버에 보냈다고 믿는 표
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const lottieRefs = useRef<Partial<Record<ReactionKey, ReactionLottieHandle | null>>>({});

  const flush = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const from = syncedRef.current;
    const target = mineRef.current;
    if (from === target) return;
    syncedRef.current = target;
    // pending 을 여기서 0 으로 만들지 않는다 — 응답이 오기 전에 지우면 방금 누른 표가
    // 낡은 base 로 잠깐 되돌아갔다가(숫자가 사라졌다가) 응답이 오면 다시 오른다.
    // keepalive — 페이지를 떠나는 중이어도 요청은 살아남는다
    fetch('/api/package/react', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postId, reaction: target }),
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json?.ok) throw new Error('reject');
        // 서버 최신값 — 내 표(target)까지 이미 들어 있는 숫자다. 세션 캐시에 올려
        // 이 글을 그리는 다른 곳(갤러리 카드·상세)도 같은 숫자를 즉시 쓰게 한다.
        if (!json.stats) return;
        publishOwnStats(postId, json.stats);
        // 서버 값에 내 표가 들어갔으니 이제 "아직 안 보낸 몫" 만 남긴다(대개 0).
        if (mountedRef.current) setPending(reactionDiff(syncedRef.current, mineRef.current));
      })
      .catch(() => {
        // 못 보냈다 — 보냈다고 믿지 않는다. 다음 클릭이나 언마운트 때 다시 나가고,
        // 그동안 화면에는 내 표가 그대로 남는다(pending 유지).
        if (syncedRef.current === target) syncedRef.current = from;
      });
  };

  useEffect(() => {
    mountedRef.current = true;
    // 내 표 복원 — 글이 바뀌면(클라이언트 내비게이션) 그 글의 표로
    const saved = readMyReactions()[postId] ?? null;
    mineRef.current = saved;
    syncedRef.current = saved;
    setMine(saved);
    setPending({ like: 0, soso: 0 });
    const cached = getStats(postId);
    setKnown(cached ? { like: cached.likeCount, soso: cached.sosoCount } : null);
    // 다른 곳에서 같은 글의 값이 갱신되면(같은 글의 다른 ReactionBar, 집계 조회) 같이 따라간다
    const unsubscribe = subscribeStats((id, st) => {
      if (id !== postId || !mountedRef.current) return;
      setKnown({ like: st.likeCount, soso: st.sosoCount });
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
      // 보내지 못한 표가 남아 있으면(페이지 이동·언마운트) 바로 보낸다
      if (timerRef.current) flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  const handleClick = (key: ReactionKey) => {
    const prev = mineRef.current;
    const next = prev === key ? null : key;
    mineRef.current = next;
    setMine(next);
    setPending(reactionDiff(syncedRef.current, next));
    writeMyReaction(postId, next);
    // 로티는 알약 채움·숫자가 먼저 그려진 다음 프레임에 돌린다.
    // 같은 프레임에 시작하면 로티 첫 프레임 계산(수십 개 도형)이 앞에 끼어들어
    // 눌렀는데 한 박자 늦게 채워지는 것처럼 보인다(버벅임의 정체).
    if (next) requestAnimationFrame(() => lottieRefs.current[key]?.play());
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, REACT_FLUSH_MS);
  };

  // 세션 캐시가 아는 값이 있으면 그게 최신이다(낡은 스냅샷은 캐시가 이미 걸러냈다).
  // 아직 아무것도 못 받았으면 prop(ISR 스냅샷)으로 그린다.
  const base: Counts = known ?? { like: likeCount, soso: sosoCount };
  const counts: Record<ReactionKey, number> = {
    like: Math.max(0, base.like + pending.like),
    soso: Math.max(0, base.soso + pending.soso),
  };

  return (
    <div className={`${styles.reactions} ${className ?? ''}`} data-nonav>
      {REACTIONS.filter((r) => !likeOnly || r.key === 'like').map((r) => {
        const on = mine === r.key;
        const count = counts[r.key];
        return (
          <button
            key={r.key}
            type="button"
            className={`${styles.reactionBtn} ${on ? styles.reactionBtnOn : ''}`}
            onClick={() => handleClick(r.key)}
            aria-pressed={on}
            aria-label={`${r.label} ${count}`}
            title={r.tip}
          >
            {/* 평소엔 첫 프레임에 멈춰 있고 누를 때만 한 번 재생 — 카드 여럿이 동시에 움직이지 않게 */}
            <ReactionLottie
              ref={(h) => { lottieRefs.current[r.key] = h; }}
              path={r.path}
              size={size}
              recolor={REACTION_RECOLOR}
              strokeScale={REACTION_STROKE}
            />
            {showLabels && <span className={styles.reactionLabel}>{r.label}</span>}
            <span className={styles.reactionCount}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}
