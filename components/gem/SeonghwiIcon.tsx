// 성휘의 보석 임시 아이콘 — 공식 그림이 공개되기 전까지 쓰는 자체 SVG.
// 광휘 아이콘(public/gem-radiance-8.png)과 같은 금테 + 보석 구성에, 이름(星輝)대로 별 모양 면을 얹었다.
// 공식 그림이 나오면 public/ 에 넣고 GemIcon 에서 이 컴포넌트 대신 img 로 바꾼다.
export default function SeonghwiIcon({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="shFrame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6d77c" />
          <stop offset="0.5" stopColor="#c99a3a" />
          <stop offset="1" stopColor="#8a6418" />
        </linearGradient>
        <linearGradient id="shGem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4c5fd5" />
          <stop offset="0.55" stopColor="#2a2f86" />
          <stop offset="1" stopColor="#151a52" />
        </linearGradient>
        <linearGradient id="shStar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#c7d2fe" />
        </linearGradient>
      </defs>
      {/* 금테 — 팔각 */}
      <polygon points="20,3 44,3 61,20 61,44 44,61 20,61 3,44 3,20" fill="url(#shFrame)" />
      {/* 보석 몸체 */}
      <polygon points="22,9 42,9 55,22 55,42 42,55 22,55 9,42 9,22" fill="url(#shGem)" />
      {/* 면 나눔 선 */}
      <path d="M22,9 L32,32 L42,9 M55,22 L32,32 L55,42 M42,55 L32,32 L22,55 M9,42 L32,32 L9,22" stroke="#6f7fe0" strokeOpacity="0.45" strokeWidth="0.8" fill="none" />
      {/* 팔방 별 */}
      <polygon
        points="32,13 35.4,26.6 45.4,18.6 37.4,28.6 51,32 37.4,35.4 45.4,45.4 35.4,37.4 32,51 28.6,37.4 18.6,45.4 26.6,35.4 13,32 26.6,28.6 18.6,18.6 28.6,26.6"
        fill="url(#shStar)"
      />
      <circle cx="32" cy="32" r="3.2" fill="#fde68a" />
    </svg>
  );
}
