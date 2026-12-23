// 지금 착용 장비 읽기 — 2부(2026-12-23) 로아 API 응답 그대로.
// 장비 16종(무기 · 완갑 · 방어구 6 · 성물 · 인장 · 장신구 6)이 Type 으로 오고, 툴팁에 이렇게 들어 있다:
//   ItemTitle.leftStr2        "아이템 레벨 1815 (티어 4)"
//   ItemPartBox "[재련] 25단계"  — 무기 · 완갑 · 방어구. 0단계인 칸은 이 상자가 아예 없다
//   ItemPartBox "[연마] 3단계"   — 본문에 연마 효과가 <br> 로 한 줄씩(고대 · 에스더만, 유물 이하는 빈 문자열)
//   ItemPartBox "[마력 주입] 위상 5단계 / 위상 기본 효과" + ItemPartBox "마력 주입 효과" — 보구 · 장신구 칸에 주입을 저장했을 때만.
//     효과 3줄이 <br> 로 오고 값의 글자색이 등급이다(FFFFFF 최하급 · 91FE02 하급 · 00B5FF 중급 · CE43FC 상급 · FE9600 최상급).
//     위상 경험치(막대)와 저장 안 한 주입 결과는 오지 않는다.

export interface ApiEquip { Type: string; Name: string; Icon: string; Grade: string; Tooltip: string; }
export interface ApiProfile { CharacterName: string; CharacterClassName: string; ItemAvgLevel: string; }

export interface CurrentGear {
  name: string;
  icon: string;
  grade: string;                 // 고대 · 유물 · 에스더 …
  level: number | null;          // 아이템 레벨
  polish: number;                // 연마 단계
  refine: number;                // 슬롯 재련 단계 (상자가 없으면 0)
  effects: { name: string; value: number }[];   // 열린 연마 효과 줄 (순서대로)
  phase: number;                 // 마력 주입 위상 (상자가 없으면 1)
  infuse: { name: string; text: string; grade: number }[];   // 저장된 마력 주입 효과 (grade 0 = 최하급 … 4 = 최상급)
}

// API 의 Type → 판의 칸. 귀걸이 · 반지는 온 순서대로 1 · 2
const TYPE_KEYS: Record<string, string[]> = {
  무기: ['weapon'], 완갑: ['wangap'], 투구: ['helmet'], 견갑: ['shoulder'], 상의: ['chest'], 허리띠: ['belt'], 하의: ['pants'], 장갑: ['gloves'],
  성물: ['relic'], 인장: ['seal'], 목걸이: ['necklace'], 귀걸이: ['earring1', 'earring2'], 반지: ['ring1', 'ring2'], 팔찌: ['bracelet'],
};
// 툴팁은 캐릭터에 맞는 이름 하나만 보여 준다 → 확률표의 묶음 이름으로
const EFFECT_NAME: Record<string, string> = {
  힘: '힘 / 민첩 / 지능', 민첩: '힘 / 민첩 / 지능', 지능: '힘 / 민첩 / 지능',
  극대화: '극대화 / 가호', 가호: '극대화 / 가호', 숙련도: '숙련도 / 성흔', 성흔: '숙련도 / 성흔',
  '스킬 위력 지원': '스킬 위력', '스킬 피해 지원': '스킬 피해',
};
const INFUSE_GRADE_BY_COLOR: Record<string, number> = { FFFFFF: 0, '91FE02': 1, '00B5FF': 2, CE43FC: 3, FE9600: 4 };

type Tip = Record<string, { type?: string; value?: unknown } | null>;
const parseTip = (s: string): Tip => { try { return JSON.parse(s) as Tip; } catch { return {}; } };
const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function read(e: ApiEquip): CurrentGear {
  const tip = parseTip(e.Tooltip);
  const title = (tip.Element_001?.value ?? {}) as { leftStr2?: string };
  const level = Number(strip(title.leftStr2 ?? '').match(/아이템 레벨 (\d+)/)?.[1]) || null;
  let polish = 0, refine = 0, phase = 1;
  let infuse: CurrentGear['infuse'] = [];
  let effects: CurrentGear['effects'] = [];
  for (const el of Object.values(tip)) {
    if (el?.type !== 'ItemPartBox') continue;
    const v = el.value as { Element_000?: unknown; Element_001?: unknown };
    const head = strip(String(v.Element_000 ?? ''));
    const r = head.match(/\[재련\]\s*(\d+)단계/);
    if (r) refine = Number(r[1]);
    const ph = head.match(/\[마력 주입\]\s*위상\s*(\d+)단계/);
    if (ph) phase = Number(ph[1]);
    if (head === '마력 주입 효과') {
      infuse = String(v.Element_001 ?? '').split(/<br>/i).map(seg => {
        const m = strip(seg).match(/^(.+?) (\+[\d.,]+%?)$/);
        if (!m) return null;
        const color = seg.match(/COLOR='#?([0-9A-Fa-f]{6})'/)?.[1]?.toUpperCase() ?? '';
        return { name: EFFECT_NAME[m[1]] ?? m[1], text: m[2], grade: INFUSE_GRADE_BY_COLOR[color] ?? 2 };
      }).filter((x): x is CurrentGear['infuse'][number] => x !== null);
    }
    const p = head.match(/\[연마\]\s*(\d+)단계/);
    if (p) {
      polish = Number(p[1]);
      effects = String(v.Element_001 ?? '').split(/<br>/i).map(seg => {
        const m = strip(seg).match(/^(.+?) \+([\d.,]+)%?$/);
        return m ? { name: EFFECT_NAME[m[1]] ?? m[1], value: Number(m[2].replace(/,/g, '')) } : null;
      }).filter((x): x is { name: string; value: number } => x !== null);
    }
  }
  return { name: e.Name, icon: e.Icon, grade: e.Grade, level, polish, refine, effects, phase, infuse };
}

// 칸 키 → 지금 장비. 장비가 없는 칸은 빠진다
export function readGear(equipment: ApiEquip[]): Record<string, CurrentGear> {
  const out: Record<string, CurrentGear> = {};
  const seen: Record<string, number> = {};
  for (const e of equipment) {
    const keys = TYPE_KEYS[e.Type];
    if (!keys) continue;
    const key = keys[seen[e.Type] ?? 0];
    seen[e.Type] = (seen[e.Type] ?? 0) + 1;
    if (key) out[key] = read(e);
  }
  return out;
}
