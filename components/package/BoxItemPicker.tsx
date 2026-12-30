'use client';

// 선택 상자 내용물 · 영지 제작 제작법 고르기 — 그림이 붙은 목록이라 네이티브 <select> 로는 못 그린다.
// 모양과 뜨는 방식은 티켓 층 선택(TicketTierPicker)과 같다: 알약 버튼을 누르면 포털로 목록을 띄운다.
// 카드(.detailCard)가 overflow 를 자르므로 목록은 body 에 fixed 로 붙이고, 열 때 버튼 위치를 재서
// 화면 아래가 모자라면 위로, 오른쪽이 모자라면 왼쪽으로 당긴다. 스크롤·리사이즈·바깥 클릭·ESC 로 닫는다.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import t from './TicketTierPicker.module.css';
import s from './BoxItemPicker.module.css';

export type BoxItemOption = {
  id: string;
  name: string;
  /** 개수 — 없으면 적지 않는다 (제작법처럼 개수가 없는 목록) */
  amount?: number;
  icon: string;
  gold: number;
  /** 계산에서 뺀 것(0골드) — 흐리게 그리고 골드 대신 offNote(기본 '제외')를 적는다 */
  off?: boolean;
  offNote?: string;
};

type Props = {
  options: BoxItemOption[];
  /** 지금 고른 내용물의 id */
  value: string;
  onChange: (id: string) => void;
  /** 상자 이름 (툴팁·접근성) */
  name: string;
  /** 목록 머리글 — 왼쪽(기본 '내용물') · 오른쪽 골드 열(기본 '1개 가치') */
  head?: string;
  valueHead?: string;
};

const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
// 목록 한 줄 높이(줄 사이 2px 포함) — 넓은 화면 36 + 2, 좁은 화면(768px 이하)은 손가락에 맞춰 44 + 2. BoxItemPicker.module.css 의 .row 와 같은 값
const ROW_H = 38;
const ROW_H_TOUCH = 46;
const HEAD_H = 24;
const PAD = 8;
const GAP = 4;
const LIST_W = 248;

export default function BoxItemPicker({ options, value, onChange, name, head = '내용물', valueHead = '1개 가치' }: Props) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; width: number; up: boolean } | null>(null);
  const picked = options.find((o) => o.id === value) ?? options[0];

  // 열릴 때 버튼 위치로 목록 좌표 계산 — 아래 공간이 모자라면 위로
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    // rect 는 배율이 반영된 화면 px 인데, body 에 붙는 fixed 목록의 top · left · width 는 body zoom(데스크톱 0.85)만큼
    // 다시 줄어든다. 화면 px 로 자리를 잡은 뒤 누적 zoom 으로 나눠 넘긴다 (TicketTierPicker 와 같은 보정)
    let zoom = 1;
    for (let node: Element | null = document.body; node; node = node.parentElement) {
      const z = parseFloat(getComputedStyle(node).zoom || '1');
      if (!isNaN(z) && z > 0) zoom *= z;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(Math.max(r.width / zoom, LIST_W), (vw - PAD * 2) / zoom);
    const shownW = width * zoom;
    const rowH = window.matchMedia('(max-width: 768px)').matches ? ROW_H_TOUCH : ROW_H;
    const shownH = (options.length * rowH + HEAD_H + PAD * 2) * zoom;
    const up = r.bottom + GAP + shownH > vh - PAD && r.top - GAP - shownH >= PAD;
    // 버튼 가운데에 맞추되 화면 밖으로 나가지 않게 당긴다 (카드 안에서 버튼이 가운데 정렬이다)
    const centered = r.left + r.width / 2 - shownW / 2;
    const left = Math.min(Math.max(centered, PAD), Math.max(PAD, vw - shownW - PAD)) / zoom;
    // 위로 펼 때는 목록의 아래 끝을 버튼 위에 붙인다 — 어림한 높이로 top 을 잡으면 실제 높이와 어긋난 만큼 버튼을 덮는다
    setPos(up ? { bottom: (vh - r.top + GAP) / zoom, left, width, up } : { top: (r.bottom + GAP) / zoom, left, width, up });
  }, [open, options.length]);

  // 바깥 클릭·ESC·스크롤·리사이즈 → 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || listRef.current?.contains(target)) return;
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
    listRef.current.querySelector<HTMLButtonElement>('[data-selected="true"]')?.focus();
  }, [open, pos]);

  const pick = (id: string) => {
    onChange(id);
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

  if (!picked) return null;

  return (
    <div className={`${t.wrap} ${s.wrap}`} onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        className={`${t.pill} ${s.pill} ${open ? t.pillOpen : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${name} ${head} 선택 — 지금 ${picked.name}${picked.amount != null ? ` ${picked.amount}개` : ''}`}
        title={`${name} ${head} · ${picked.name}${picked.amount != null ? ` ×${picked.amount}` : ''}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picked.icon} alt="" className={s.pillIcon} />
        <span className={s.pillName}>{picked.name}</span>
        {picked.amount != null && <span className={s.pillAmount}>×{picked.amount}</span>}
        <span className={t.chevron} aria-hidden="true" />
      </button>

      {open && pos && createPortal(
        <div
          ref={listRef}
          className={`${t.list} ${pos.up ? t.listUp : ''}`}
          style={{ top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width }}
          role="listbox"
          aria-label={`${name} ${head}`}
          onKeyDown={onListKey}
        >
          <div className={t.head}>
            <span>{head}</span>
            <span>{valueHead}</span>
          </div>
          {options.map((o) => {
            const selected = o.id === picked.id;
            return (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-selected={selected ? 'true' : undefined}
                className={`${t.row} ${s.row} ${selected ? t.rowOn : ''} ${o.off ? s.rowOff : ''}`}
                onClick={() => pick(o.id)}
              >
                <span className={s.rowMain}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.icon} alt="" className={s.rowIcon} />
                  <span className={s.rowName}>{o.name}</span>
                  {o.amount != null && <span className={s.rowAmount}>×{o.amount}</span>}
                </span>
                {o.off ? <span className={s.rowNote}>{o.offNote ?? '제외'}</span> : <span className={t.rowPrice}>{fmt(o.gold)}G</span>}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
