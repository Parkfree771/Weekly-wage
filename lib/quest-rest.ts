// 모험가 의뢰 휴식 보너스 — 기본 0개. 사용자가 − + 로 직접 넣은 값에서, 의뢰를 체크할 때마다 1개씩 줄어든다.
//
//   · 캐릭터 단위, 최대 10개. 1개 이상 있을 때 의뢰를 끝내면 1개를 쓴다 (기간제 추가분인 하루 6번째 의뢰는 제외)
//   · 게임에서는 안 한 의뢰 1회당 0.5개가 다음 날 차지만, 여기서는 자동으로 채우지 않는다 (2026-12-26 결정).
//     사이트가 실제 값을 알 수 없어 근거 없는 숫자가 쌓이기 때문 — 찬 만큼은 사용자가 직접 올린다.
//
// 저장하는 값은 기준점 하나뿐이다: "이번 주 day 번째 날(0 = 수)에 value 개".
// 이 파일은 아무것도 import 하지 않는다 (types/user.ts 의 주간 초기화가 쓴다).

export const QUEST_REST_MAX = 10;
export const QUEST_REST_STEP = 0.5;
const REST_DAILY = 5; // 휴식 보너스가 세는 하루 의뢰 수 (기간제 추가분 제외)

export type QuestRestBase = { day: number; value: number };

export type QuestRestTimeline = {
  start: number[]; // 요일별 그날 시작할 때의 휴식 보너스 (기준점 이전 날은 0)
  used: number[];  // 요일별 휴식 보너스를 쓴 의뢰 수
  next: number;    // 이번 주에 쓰고 남은 휴식 보너스 (다음 주로 넘어간다)
};

const clampRest = (v: number) => Math.max(0, Math.min(QUEST_REST_MAX, v));

/** counts = 요일별(수 ~ 화) 그날 한 의뢰 수 */
export function questRestTimeline(base: QuestRestBase | undefined, counts: number[] | undefined): QuestRestTimeline {
  const start: number[] = new Array(7).fill(0);
  const used: number[] = new Array(7).fill(0);
  const from = Math.max(0, Math.min(6, base?.day ?? 0));
  let rest = clampRest(Number(base?.value) || 0);
  for (let d = from; d < 7; d++) {
    const done = Math.max(0, Math.min(REST_DAILY, Number(counts?.[d]) || 0));
    start[d] = rest;
    used[d] = Math.min(done, Math.floor(rest));
    rest = clampRest(rest - used[d]);
  }
  return { start, used, next: rest };
}

/** 주간 초기화 때 넘길 기준점 — 지난 주에 쓰고 남은 값 그대로 */
export function carryQuestRest(base: QuestRestBase | undefined, counts: number[] | undefined): QuestRestBase {
  return { day: 0, value: questRestTimeline(base, counts).next };
}
