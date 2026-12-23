'use client';
/* eslint-disable @next/next/no-img-element */

// 동료 페이지의 계산 도구 두 개 — 게임의 "동료 성장" 창과 "타이틀 관리" 창을 따라 만든다.
//  1) 동료 성장: 현재 레벨 → 목표 레벨까지 드는 성장의 비약
//  2) 타이틀 변환: 줄마다 원하는 등급을 정하면 그게 나올 때까지 평균 변환 횟수 · 비약 · 골드 · 잠금권
//
// 값의 출처
//  · 성장의 비약 필요량 — [화면] 전설 Lv.1→2 = 134개(2026-12-23 인게임), 전설 Lv.65→66 = 46,336개(업데이트 내역 화면).
//    이 두 점만 확인됐다. 그 사이 · 바깥 레벨은 두 점을 지나는 거듭제곱 곡선으로 채운 [추정]이다. 레벨별 표를 얻으면 GROWTH_COST 를 표로 바꿀 것.
//    전설 외 등급의 필요량은 모른다.
//  · 타이틀 — [공식] 확률 정보 공개 "동료 원정대": 슬롯당 등급 확률. [화면] 변환 1회 = 성장의 비약 1,700개 + 500골드,
//    잠금권은 1줄 1개 / 2줄 3개 / 3줄 7개(변환 1회마다 든다고 봤다). 동료 레벨 125부터.

import { useMemo, useState } from 'react';
import styles from './CompanionTools.module.css';

const ELIXIR = '/companion/growth-elixir.png';
const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');

// ---------- 동료 성장 ----------
const KNOWN_COST: Record<number, number> = { 1: 134, 65: 46336 };   // 그 레벨에서 다음 레벨로 올릴 때
const COST_EXP = Math.log(KNOWN_COST[65] / KNOWN_COST[1]) / Math.log(65);
// 레벨 lv → lv+1 에 드는 성장의 비약 (전설 등급)
const growthCost = (lv: number) => KNOWN_COST[lv] ?? Math.round(KNOWN_COST[1] * Math.pow(lv, COST_EXP));
const MAX_LEVEL = 150;        // 최대 레벨 미확인 — 타이틀이 125에 열려서 그보다 넉넉히 잡았다
const TITLE_LEVEL = 125;

// ---------- 타이틀 ----------
const GRADES = ['일반', '고급', '희귀', '영웅', '전설', '유물', '고대'] as const;
const GRADE_CHANCE = [0.24, 0.21, 0.18, 0.16, 0.12, 0.05, 0.04];
const GRADE_COLORS = ['#8890a4', '#7fb0ff', '#58a6ff', '#c07cff', '#ffb43a', '#ff7a3d', '#e6d3a3'];
const TITLE_LINES = 4;
const REROLL_ELIXIR = 1700;
const REROLL_GOLD = 500;
const LOCK_TICKETS = [0, 1, 3, 7];   // 잠근 줄 수 → 변환 1회에 드는 잠금권
// 그 등급 이상이 나올 확률
const atLeast = (g: number) => GRADE_CHANCE.slice(g).reduce((a, x) => a + x, 0);

// 목표를 다 채울 때까지의 평균 변환 횟수와 잠금권.
// lock = false: 잠그지 않고 4줄이 한 번에 맞을 때까지 / true: 맞은 줄은 잠그고(최대 3줄) 나머지만 다시 뽑는다
function titleOdds(targets: number[], lock: boolean): { rolls: number; tickets: number; once: number } {
  const p = targets.filter(g => g >= 0).map(atLeast);
  const once = p.reduce((a, x) => a * x, 1);
  if (p.length === 0) return { rolls: 0, tickets: 0, once: 1 };
  if (!lock) return { rolls: 1 / once, tickets: 0, once };
  const n = p.length, full = (1 << n) - 1;
  const memo = new Map<number, [number, number]>();
  // done = 이미 맞아서 잠근 줄들(비트). 남은 줄이 이번 변환에 어떤 조합으로 맞는지에 따라 다음 상태로 간다
  const solve = (done: number): [number, number] => {
    if (done === full) return [0, 0];
    const hit = memo.get(done);
    if (hit) return hit;
    const rest = Array.from({ length: n }, (_, i) => i).filter(i => !(done & (1 << i)));
    const locked = n - rest.length;
    let miss = 1, rolls = 0, tickets = 0;
    for (const i of rest) miss *= 1 - p[i];
    for (let m = 1; m < 1 << rest.length; m++) {
      let pr = 1, next = done;
      rest.forEach((i, k) => { if (m & (1 << k)) { pr *= p[i]; next |= 1 << i; } else pr *= 1 - p[i]; });
      const r = solve(next);
      rolls += pr * r[0];
      tickets += pr * r[1];
    }
    // 이 상태에서 한 번 뽑을 때마다 잠금권 LOCK_TICKETS[locked] 개. 하나도 안 맞으면 제자리라 (1 - miss) 로 나눈다
    const out: [number, number] = [(1 + rolls) / (1 - miss), (LOCK_TICKETS[Math.min(locked, 3)] + tickets) / (1 - miss)];
    memo.set(done, out);
    return out;
  };
  const [rolls, tickets] = solve(0);
  return { rolls, tickets, once };
}

export default function CompanionTools() {
  // 동료 성장
  const [level, setLevel] = useState(1);
  const [target, setTarget] = useState(2);
  const clampLevel = (n: number) => Math.max(1, Math.min(MAX_LEVEL - 1, Math.round(n) || 1));
  const setCur = (n: number) => { const c = clampLevel(n); setLevel(c); setTarget(t => Math.max(c + 1, t)); };
  const move = (d: number) => setTarget(t => Math.max(level + 1, Math.min(MAX_LEVEL, t + d)));
  const need = useMemo(() => {
    let sum = 0;
    for (let lv = level; lv < target; lv++) sum += growthCost(lv);
    return sum;
  }, [level, target]);
  const exact = target === level + 1 && KNOWN_COST[level] != null;

  // 타이틀
  const [targets, setTargets] = useState<number[]>([-1, -1, -1, -1]);
  const [lock, setLock] = useState(true);
  const odds = useMemo(() => titleOdds(targets, lock), [targets, lock]);
  const hasTarget = targets.some(g => g >= 0);

  return (
    <>
      <section className={styles.card}>
        <div className={styles.head}>
          <h2>동료 성장 계산</h2>
          <span>전설 등급 기준 · 성장의 비약</span>
        </div>
        <div className={styles.grow}>
          <div className={styles.growPanel}>
            <div className={styles.growName}><em>[전설]</em> 동료</div>
            <div className={styles.growLevels}>
              <label>
                <span>현재</span>
                <input type="number" min={1} max={MAX_LEVEL - 1} value={level} aria-label="현재 레벨" onChange={e => setCur(Number(e.target.value))} />
              </label>
              <i aria-hidden="true">&rsaquo;&rsaquo;&rsaquo;</i>
              <b>Lv.{target}</b>
            </div>
            <div className={styles.growBtns}>
              {[-10, -1, 1, 10].map(d => (
                <button key={d} type="button" onClick={() => move(d)} disabled={d < 0 ? target <= level + 1 : target >= MAX_LEVEL}>{d > 0 ? `+${d}` : d}</button>
              ))}
            </div>
          </div>
          <div className={styles.growResult}>
            <img src={ELIXIR} alt="성장의 비약" />
            <div>
              <span>필요한 성장의 비약{exact ? '' : ' (추정)'}</span>
              <b>{fmt(need)}<em>개</em></b>
              <small>Lv.{level} → Lv.{target} · {target - level}레벨</small>
            </div>
          </div>
        </div>
        <p className={styles.note}>
          인게임에서 확인된 값은 전설 Lv.1 → 2 = 134개, Lv.65 → 66 = 46,336개 두 구간뿐입니다. 나머지 레벨은 이 두 값을 잇는 곡선으로 채운 추정이라 실제와 다를 수 있습니다.
          전설 외 등급의 필요량과 최대 레벨은 아직 확인되지 않았습니다. 동료 성장 효과(내 캐릭터 기본 공격력)는 전설 Lv.2에서 +0.10%, Lv.66에서 +0.20%가 확인됐습니다.
        </p>
      </section>

      <section className={styles.card}>
        <div className={styles.head}>
          <h2>타이틀 변환 기댓값</h2>
          <span>동료 레벨 {TITLE_LEVEL}부터 · 변환 1회 = 성장의 비약 {fmt(REROLL_ELIXIR)}개 + {fmt(REROLL_GOLD)}골드</span>
        </div>
        <div className={styles.titleRows}>
          {Array.from({ length: TITLE_LINES }).map((_, i) => (
            <label key={i} className={styles.titleRow}>
              <span>{i + 1}번째 줄</span>
              <select value={targets[i]} onChange={e => setTargets(t => t.map((g, k) => (k === i ? Number(e.target.value) : g)))} style={{ color: targets[i] >= 0 ? GRADE_COLORS[targets[i]] : undefined }}>
                <option value={-1}>목표 없음</option>
                {GRADES.map((g, k) => <option key={g} value={k}>{g}{k < GRADES.length - 1 ? ' 이상' : ''} ({(atLeast(k) * 100).toFixed(0)}%)</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className={styles.modes} role="group" aria-label="잠금 사용">
          <button type="button" className={lock ? styles.modeOn : ''} aria-pressed={lock} onClick={() => setLock(true)}>맞은 줄은 잠그기</button>
          <button type="button" className={!lock ? styles.modeOn : ''} aria-pressed={!lock} onClick={() => setLock(false)}>잠금 없이</button>
        </div>
        {hasTarget ? (
          <dl className={styles.stats}>
            <div><dt>한 번에 다 맞을 확률</dt><dd>{(odds.once * 100).toFixed(odds.once < 0.001 ? 4 : 2)}<em>%</em></dd></div>
            <div><dt>평균 변환</dt><dd>{odds.rolls.toFixed(1)}<em>회</em></dd></div>
            <div><dt><img src={ELIXIR} alt="" />성장의 비약</dt><dd>{fmt(odds.rolls * REROLL_ELIXIR)}<em>개</em></dd></div>
            <div><dt><img src="/gold.webp" alt="" />골드</dt><dd>{fmt(odds.rolls * REROLL_GOLD)}</dd></div>
            {lock && <div><dt>잠금권</dt><dd>{fmt(odds.tickets)}<em>개</em></dd></div>}
          </dl>
        ) : (
          <p className={styles.empty}>줄마다 원하는 등급을 고르면 평균 변환 횟수와 비용이 나옵니다</p>
        )}
        <div className={styles.gradeBar} aria-label="등급별 등장 확률">
          {GRADES.map((g, k) => (
            <span key={g} style={{ flex: GRADE_CHANCE[k], background: GRADE_COLORS[k] }} title={`${g} ${(GRADE_CHANCE[k] * 100).toFixed(0)}%`}>
              {g} {(GRADE_CHANCE[k] * 100).toFixed(0)}%
            </span>
          ))}
        </div>
        <p className={styles.note}>
          타이틀은 4줄이고 옵션 종류는 동료마다 정해져 있습니다. 변환하면 줄마다 등급(= 수치)만 위 확률로 다시 뽑히고, 결과는 4줄을 한꺼번에 적용하거나 버립니다.
          잠금권은 고정하는 줄 수에 따라 변환 1회마다 1줄 1개 · 2줄 3개 · 3줄 7개가 든다고 보고 계산했습니다. 고른 등급보다 높은 등급이 나와도 성공으로 칩니다.
        </p>
      </section>
    </>
  );
}
