// 새해 테마의 일출 표시 — 수평선 위로 반쯤 올라온 해와 햇살. 해는 주황, 햇살·수평선은 금빛(붉은 원은 쓰지 않는다)
export function SunriseMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 13" width="20" height="13" aria-hidden focusable="false">
      <path d="M5 11a5 5 0 0 1 10 0z" fill="#f2994a" />
      <path d="M3.76 7.40L1.69 6.20M6.40 4.76L5.20 2.69M10.00 3.80L10.00 1.40M13.60 4.76L14.80 2.69M16.24 7.40L18.31 6.20" stroke="#e9b53a" strokeWidth="1.3" strokeLinecap="round" fill="none" />
      <path d="M1 11.6H19" stroke="#e9b53a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
