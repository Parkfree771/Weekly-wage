'use client';

import { useMemo, useState } from 'react';
import GemIcon from './GemIcon';
import InfoPanel from '@/components/InfoPanel';
import { GEM_STEPS, mergeCount, shortName } from './gemData';
import { GUARDIAN_TIERS, EVENT_CONTENTS, SAND_TABLE, SAND_GEM_TO_LV1, EVENT_TIER_KEYS, type ContentMaterial } from '@/data/rewardTable';
import styles from './Gem.module.css';

const fmt = (n: number) => n.toLocaleString('ko-KR');
const fmt1 = (n: number) => n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

// 보석 수급 — 수치 원본은 data/rewardTable.ts (숙제 체크 · 클골 정리와 같은 값). 전부 1레벨 보석 환산.
const gemOf = (mats: ContentMaterial[]) =>
  mats.find((m) => m.label === '1레벨 보석')?.amount ?? 0;
const FIELD_BOSS = EVENT_CONTENTS.find((c) => c.key === 'boss')!;
const SUPPLY_LEVELS = [1770, 1750, 1730, 1720, 1700, 1680];
const SUPPLY_ROWS = SUPPLY_LEVELS.map((lv) => {
  const guardian = GUARDIAN_TIERS.find((t) => lv >= t.minLevel);
  const tier = EVENT_TIER_KEYS.slice().reverse().find((k) => lv >= Number(k));
  const sand = tier ? SAND_TABLE[tier] : null;
  return {
    lv,
    guardian: guardian ? gemOf(guardian.materials) : null,
    boss: tier ? gemOf(FIELD_BOSS.byTier[tier]) : null,
    sandBase: sand && tier ? sand[0].gems * SAND_GEM_TO_LV1[tier] : null,
    sandMax: sand && tier ? sand[5].gems * SAND_GEM_TO_LV1[tier] : null,
  };
});
const cell = (n: number | null) => (n == null ? '-' : fmt1(n));

// 2부 보석 변경 — 공식 공지 7장 · 13장 + 11/20 방송
const GEM_CHANGES: string[] = [
  '거래 가능 보석은 원정대 단위로 사용 — 원정대 통합 공간에 등록하면 여러 캐릭터가 한 보석을 동시에 사용 (캐릭터 귀속 보석은 그 캐릭터만)',
  '보석은 재료 저장소에 보관, 장착 조건 제거',
  '보유 보석을 원하는 스킬에 배치하는 방식 — 보석 프리셋 제거(확장 비용 환급)',
  '겁화 · 작열 구분과 옵션 변환 기능 삭제',
  '경매장 폐지, 광휘 · 성휘 모두 거래소에서 거래. 업데이트 시점에 거래소 · 경매장 등록 물품은 전부 취소',
  '스킬 룬 제거 — 압도 · 질풍 등 일부 효과는 보석 추가 효과로 이관',
  '성휘는 이번 겨울 2레벨까지, 이후 단계적으로 확장',
];

// 2부 변환 규칙 — 11/25 공식 공지 7장 그대로
const CONVERT_ROWS: Array<[string, string]> = [
  ['겁화 · 작열 · 광휘 1~10레벨', '같은 레벨 광휘'],
  ['멸화 · 홍염 3~10레벨', '2레벨 낮은 광휘'],
  ['멸화 · 홍염 1 · 2레벨, 티어 3 미만', '제거'],
  ['유료 상품 · 낙원 광휘 8레벨', '선택 상자: 거래 불가 광휘 8레벨 / 거래 가능 광휘 7레벨'],
];

export default function GemPage() {
  const [targetKey, setTargetKey] = useState('seonghwi-1');
  const target = GEM_STEPS.find((s) => s.key === targetKey)!;
  const materials = useMemo(() => GEM_STEPS.filter((s) => s.unit < target.unit), [target]);
  const [materialKey, setMaterialKey] = useState('gwanghwi-10');
  const material = materials.find((s) => s.key === materialKey) ?? materials[materials.length - 1];
  const need = target.unit / material.unit;

  return (
    <div className={styles.wrap}>
      {/* 합성 단계 */}
      <section className={styles.panel}>
        <h2 className={styles.title}>합성 단계</h2>
        <div className={styles.ladder}>
          {GEM_STEPS.map((s, i) => (
            <div key={s.key} className={styles.ladderItem}>
              <div className={styles.ladderGem}>
                <GemIcon step={s} />
                <span className={`${styles.ladderName} ${s.kind === 'seonghwi' ? styles.star : ''}`}>{shortName(s)}</span>
              </div>
              {i < GEM_STEPS.length - 1 && (
                <span className={styles.arrow}>×{mergeCount(s)}</span>
              )}
            </div>
          ))}
        </div>
        <p className={styles.rule}>
          광휘는 같은 레벨 <b>3개</b>, 광휘 10레벨 <b>3개</b>로 성휘 1레벨, 성휘부터는 같은 레벨 <b>2개</b>로 다음 레벨
        </p>
      </section>

      {/* 필요 개수 */}
      <section className={styles.panel}>
        <h2 className={styles.title}>필요 개수</h2>
        <div className={styles.calc}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>목표</span>
            <select value={targetKey} onChange={(e) => setTargetKey(e.target.value)} className={styles.select}>
              {GEM_STEPS.slice(1).map((s) => (
                <option key={s.key} value={s.key}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>재료</span>
            <select value={material.key} onChange={(e) => setMaterialKey(e.target.value)} className={styles.select}>
              {materials.map((s) => (
                <option key={s.key} value={s.key}>{s.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className={styles.result}>
          <GemIcon step={material} size={40} />
          <span className={styles.resultNum}>{fmt(need)}개</span>
          <span className={styles.resultArrow}>→</span>
          <GemIcon step={target} size={40} />
          <span className={styles.resultNum}>1개</span>
        </div>
      </section>

      {/* 시세 — 2부 업데이트 후 기록 시작 */}
      <section className={styles.panel}>
        <h2 className={styles.title}>거래소 시세</h2>
        <p className={styles.sub}>2부 업데이트 날부터 광휘 · 성휘 시세를 매일 기록합니다</p>
        <div className={styles.priceGrid}>
          {GEM_STEPS.map((s) => (
            <div key={s.key} className={styles.priceCard}>
              <GemIcon step={s} size={36} />
              <span className={styles.priceName}>{shortName(s)}</span>
              <span className={styles.pricePending}>추적 대기</span>
            </div>
          ))}
        </div>
      </section>

      {/* 보석 수급 */}
      <section className={styles.panel}>
        <h2 className={styles.title}>보석 수급</h2>
        <p className={styles.sub}>아이템 레벨별 1회 획득량, 1레벨 보석 환산</p>
        <div className={styles.tableScroll}>
          <table className={`${styles.table} ${styles.tableNum}`}>
            <thead>
              <tr>
                <th>아이템 레벨</th>
                <th>가디언 토벌</th>
                <th>필드보스</th>
                <th>할의 모래시계</th>
                <th>모래시계 보상강화 5</th>
              </tr>
            </thead>
            <tbody>
              {SUPPLY_ROWS.map((r) => (
                <tr key={r.lv}>
                  <td>{r.lv}</td>
                  <td>{cell(r.guardian)}</td>
                  <td>{cell(r.boss)}</td>
                  <td>{cell(r.sandBase)}</td>
                  <td>{cell(r.sandMax)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2부 변환 */}
      <section className={styles.panel}>
        <h2 className={styles.title}>2부 보석 변환</h2>
        <table className={styles.table}>
          <thead>
            <tr><th>지금 보석</th><th>2부</th></tr>
          </thead>
          <tbody>
            {CONVERT_ROWS.map(([from, to]) => (
              <tr key={from}><td>{from}</td><td>{to}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <InfoPanel title="2부 보석 변경" items={GEM_CHANGES} source="출처: 2부 주요 개편 사항 사전 안내(공식 공지, 12/8 수정) · 11/20 On-Air" />
    </div>
  );
}
