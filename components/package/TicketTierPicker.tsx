'use client';

// 티켓 층 선택 — 네이티브 <select> 는 항목 안을 꾸밀 수 없어(층·가격 열 정렬 불가) 직접 그린다.
// 알약 버튼을 누르면 포털로 목록을 띄운다. 카드가 overflow 를 자르거나 격자 안에 있어도
// 목록이 잘리지 않게 body 에 fixed 로 붙이고, 열 때 버튼 위치를 재서 화면 아래가 모자라면 위로 편다.
// 스크롤·리사이즈·바깥 클릭·ESC 로 닫는다 (좌표가 어긋난 채 떠 있지 않게).

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './TicketTierPicker.module.css';

type Props = {
  /** 층 라벨 목록 (index = 단계) */
  labels: readonly string[];
  /** 단계별 1장 가치 (골드). 시세 전이면 빈 배열/0 — 가격 열을 비운다 */
  prices: number[];
  value: number;
  onChange: (tier: number) => void;
  /** 버튼에 붙는 짧은 이름 (툴팁·접근성) */
  name: string;
  className?: string;
  /** 아래 넷은 층이 아닌 것(전투력 구간)을 고를 때만 넘긴다. 안 넘기면 층 선택 그대로다 */
  /** 라벨 뒤에 붙는 말 (기본 '층') */
  unit?: string;
  /** 알약 라벨 앞에 붙는 말 (예: '전투력 ') */
  prefix?: string;
  /** 목록 첫 열 머리 · 접근성 이름 (기본 '층' / '층수') */
  head?: string;
  /** 알약에 가격을 같이 적을지 (기본 true) */
  pillPrice?: boolean;
  title?: string;
  /** 목록의 최소 폭(px) — 라벨이 길어 기본 폭(132 · 가격 열이 있으면 200)에 안 들어갈 때만 넘긴다 */
  minWidth?: number;
};

const fmt = (n: number) => Math.floor(n).toLocaleString('ko-KR');
const ROW_H = 32;
const PAD = 8;
const GAP = 4;

export default function TicketTierPicker({ labels, prices, value, onChange, name, className, unit = '층', prefix = '', head = '층', pillPrice = true, title = '층마다 지옥 보상 기댓값이 다르다 — 이 티켓을 쓸 층', minWidth }: Props) {
  const what = head === '층' ? '층수' : head;
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; width: number; up: boolean } | null>(null);
  const hasPrice = prices.length === labels.length && prices.some((p) => p > 0);

  // 열릴 때 버튼 위치로 목록 좌표 계산 — 아래 공간이 모자라면 위로
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    // rect 는 배율이 반영된 화면 px 인데, body 에 붙는 fixed 목록의 top · left · width 는 body zoom(데스크톱 0.85)만큼
    // 다시 줄어든다. 화면 px 로 자리를 잡은 뒤 누적 zoom 으로 나눠 넘긴다 (재련 계산기 메뉴와 같은 보정)
    let zoom = 1;
    for (let node: Element | null = document.body; node; node = node.parentElement) {
      const z = parseFloat(getComputedStyle(node).zoom || '1');
      if (!isNaN(z) && z > 0) zoom *= z;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(r.width / zoom, minWidth ?? (hasPrice ? 200 : 132));
    const shownW = width * zoom;
    const shownH = (labels.length * ROW_H + PAD * 2) * zoom;
    const up = r.bottom + GAP + shownH > vh - PAD && r.top - GAP - shownH >= PAD;
    const left = Math.min(Math.max(r.left, PAD), Math.max(PAD, vw - shownW - PAD)) / zoom;
    // 위로 펼 때는 목록의 아래 끝을 버튼 위에 붙인다 — 어림한 높이(shownH)는 좁은 화면의 실제 줄 높이보다 낮아, top 으로 잡으면 그만큼 버튼을 덮는다
    setPos(up ? { bottom: (vh - r.top + GAP) / zoom, left, width, up } : { top: (r.bottom + GAP) / zoom, left, width, up });
  }, [open, labels.length, hasPrice, minWidth]);

  // 바깥 클릭·ESC·스크롤·리사이즈 → 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); }
    };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  // 열리면 현재 값 행에 포커스 — 키보드로 위아래 이동 가능
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLButtonElement>('[data-selected="true"]');
    el?.focus();
  }, [open, pos]);

  const pick = (i: number) => {
    onChange(i);
    setOpen(false);
    btnRef.current?.focus();
  };

  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, idx + 1) : Math.max(0, idx - 1);
    items[next]?.focus();
  };

  return (
    <div className={`${styles.wrap} ${className ?? ''}`} onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        className={`${styles.pill} ${open ? styles.pillOpen : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${name} ${what} 선택`}
        title={title}
      >
        <span className={styles.pillTier}>{prefix}{labels[value]}{unit}</span>
        {hasPrice && pillPrice && <span className={styles.pillPrice}>{fmt(prices[value])}G</span>}
        <span className={styles.chevron} aria-hidden="true" />
      </button>

      {open && pos && createPortal(
        <div
          ref={listRef}
          className={`${styles.list} ${pos.up ? styles.listUp : ''}`}
          style={{ top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width }}
          role="listbox"
          aria-label={`${name} ${what}`}
          onKeyDown={onListKey}
        >
          <div className={styles.head}>
            <span>{head}</span>
            {hasPrice && <span>1장 가치</span>}
          </div>
          {labels.map((label, i) => {
            const selected = i === value;
            return (
              <button
                key={i}
                type="button"
                role="option"
                aria-selected={selected}
                data-selected={selected ? 'true' : undefined}
                className={`${styles.row} ${selected ? styles.rowOn : ''}`}
                onClick={() => pick(i)}
              >
                <span className={styles.rowTier}>{label}{unit}</span>
                {hasPrice && <span className={styles.rowPrice}>{fmt(prices[i])}G</span>}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
