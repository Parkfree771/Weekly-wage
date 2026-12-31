'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useTheme } from './ThemeProvider';
import { Container, Navbar as BSNavbar, Nav, Offcanvas } from 'react-bootstrap';
import LoginButton from './auth/LoginButton';
import ZoomControl from './ZoomControl';
import InquiryButton from './InquiryButton';
import AppSidebarPromo from './AppSidebarPromo';
import { NAV_HIDDEN_PATHS } from '@/lib/site-config';

type NavItem = {
  href: string;
  label: string;
  badge?: string;
  badgeClass?: string; // 전용 배지 스타일 (미지정 시 badge 텍스트 기준 기본 스타일)
  icon?: string;       // 메뉴 아이콘 (public/nav/*.webp, 64px)
  iconGrow?: number;   // 그림 둘레에 투명 여백이 있는 아이콘을 그만큼(px) 키워 그린다 — 줄 높이·글자 위치는 그대로
};

type NavGroup = {
  label: string;
  items: NavItem[];
  colorClass: string; // 드롭다운 트리거 색상
  href?: string;      // 있으면 드롭다운 대신 직접 링크로 렌더
  badge?: string;     // 직접 링크용 배지
  icon?: string;      // 그룹 아이콘 — 상위 메뉴는 패키지 효율만 쓴다(나머지는 하위 페이지에만 아이콘)
};

// 2026-10-30 개편 — "무엇을 알고 싶은가" 기준 5칸. 자주 쓰는 둘(패키지 효율·직업 각인)은 드롭다운 없이 바로가기.
// (예전: 골드 계산 / 숙제 계산 / 시뮬 / 조회 — 패키지 효율이 드롭다운 안에 숨어 있었고 조회는 항목이 하나뿐이었다)
// 바로가기 그룹은 href 를 주고, items 에도 같은 주소를 하나 둔다 — 활성 표시·숨김 처리(NAV_HIDDEN_PATHS)가 items 를 본다.
// 메뉴 아이콘 — 64px 사본(public/nav)을 작게. 장식이라 alt 는 비운다(옆 글자가 이름)
// 그룹 아이콘(지금은 패키지 효율 크리스탈만)은 하위 메뉴 아이콘보다 크게 — 크기를 키워도 줄 높이는 그대로(.nav-icon-group 음수 여백)
// 하위 메뉴 아이콘은 loading="lazy" — 드롭다운은 닫혀 있어도 서버 HTML 에 들어 있어, eager 면 React 가
// 첫 화면에 안 보이는 아이콘까지 전부 <link rel="preload"> 로 앞당겨 받는다. 그룹 아이콘은 내비 줄에 바로 보여 그대로.
function NavIcon({ src, size, group, grow = 0 }: { src?: string; size: number; group?: boolean; grow?: number }) {
  if (!src) return null;
  const px = size + grow;
  // grow — 키운 만큼 음수 여백으로 되돌려, 옆 아이콘들과 차지하는 자리는 같게 둔다
  const growStyle = grow ? { margin: `${-grow / 2}px ${10 - grow / 2}px ${-grow / 2}px ${-grow / 2}px` } : undefined;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={px} height={px} className={`nav-icon ${group ? 'nav-icon-group' : ''}`} style={{ width: px, height: px, ...growStyle }} loading={group ? undefined : 'lazy'} decoding="async" />;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: '패키지 효율',
    colorClass: 'nav-package',
    href: '/package',
    badge: 'NEW',
    items: [{ href: '/package', label: '패키지 효율' }],
  },
  {
    label: '콘텐츠 보상',
    colorClass: 'nav-weekly',
    items: [
      { href: '/raid-gold', label: '레이드 클골 정리', icon: '/nav/gold.webp', badge: 'NEW' },
      { href: '/life-master', label: '생활 제작', icon: '/nav/life-crystal.webp', iconGrow: 10, badge: 'NEW' },
      { href: '/hell-reward', label: '지옥 보상', icon: '/nav/hell.webp', badge: 'NEW' },
      { href: '/world-boss', label: '월드보스', icon: '/nav/world-boss.webp', badge: 'NEW' },
      { href: '/guardian-frontier', label: '가디언 프론티어', icon: '/nav/guardian-frontier.webp', badge: 'NEW' },
    ],
  },
  {
    label: '레이드 상점',
    colorClass: 'nav-hell',
    items: [
      { href: '/sharnier', label: '샤르니에', icon: '/nav/sharnier.webp' },
      { href: '/belgardin', label: '벨가르딘', icon: '/nav/belgardin.webp' },
      { href: '/cerka', label: '세르카', icon: '/nav/cerka.webp' },
      { href: '/cathedral', label: '지평의 성당', icon: '/nav/cathedral.webp' },
      { href: '/extreme', label: '익스트림', icon: '/nav/extreme.webp' },
    ],
  },
  {
    label: '성장',
    colorClass: 'nav-refining',
    items: [
      { href: '/refining', label: '성장', icon: '/nav/growth.webp', badge: 'NEW' },
      { href: '/companion', label: '동료', icon: '/nav/companion.webp', badge: 'NEW' },
    ],
  },
  {
    label: '직업 각인',
    colorClass: 'nav-character',
    href: '/engraving',
    items: [{ href: '/engraving', label: '직업별 각인' }],
  },
];

/**
 * 실제로 그리는 메뉴. 항목 자체는 위 NAV_GROUPS 에 그대로 두고 여기서만 걸러낸다 —
 * 되돌릴 때 site-config 의 NAV_HIDDEN_PATHS 만 비우면 메뉴가 그대로 돌아온다.
 */
const VISIBLE_NAV_GROUPS: NavGroup[] = NAV_GROUPS
  .map((g) => ({ ...g, items: g.items.filter((i) => !NAV_HIDDEN_PATHS.includes(i.href)) }))
  .filter((g) => g.items.length > 0);

export default function Navbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [showOffcanvas, setShowOffcanvas] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const dropdownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = () => {
    setShowOffcanvas(false);
    setOpenMobileGroup(null);
  };
  const handleShow = () => setShowOffcanvas(true);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  const isGroupActive = (group: NavGroup) => {
    return group.items.some(item => isActive(item.href));
  };

  // 그룹 내 첫 배지 항목을 그룹 헤더에도 노출 (텍스트·전용 스타일 그대로)
  const getGroupBadge = (group: NavGroup) => {
    return group.items.find(item => item.badge);
  };


  // 항목 전용 스타일(badgeClass) 우선, 없으면 BETA 전용 / 기본(NEW 등) 스타일
  const badgeClass = (badge: string, custom?: string) =>
    custom ?? (badge === 'BETA' ? 'nav-badge-beta' : 'nav-badge-new');

  const getNavClass = (href: string) => {
    const pageClass = href === '/refining' ? 'nav-refining' :
                      href === '/companion' ? 'nav-refining' :
                      href === '/life-master' ? 'nav-life' :
                      href === '/hell-reward' ? 'nav-hell' :
                      href === '/package' ? 'nav-package' :
                      href === '/cathedral' ? 'nav-weekly' :
                      href === '/cerka' ? 'nav-weekly' :
                      href === '/extreme' ? 'nav-extreme' :
                      href === '/engraving' ? 'nav-character' : 'nav-weekly';
    const activeClass = isActive(href) ? 'active' : '';
    return `${pageClass} ${activeClass}`.trim();
  };

  // 드롭다운 열기/닫기 (호버)
  const handleDropdownEnter = (label: string) => {
    if (dropdownTimerRef.current) clearTimeout(dropdownTimerRef.current);
    setOpenDropdown(label);
  };

  const handleDropdownLeave = () => {
    dropdownTimerRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 150);
  };

  // 외부 클릭 시 드롭다운 닫기
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.nav-dropdown-wrapper')) {
        setOpenDropdown(null);
      }
      if (!target.closest('.settings-dropdown-wrapper')) {
        setShowSettings(false);
      }
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, []);

  return (
    <BSNavbar
      expand="lg"
      className="main-navbar"
      fixed="top"
    >
      <Container fluid style={{ maxWidth: '1400px', padding: '0 12px' }}>
        {/* 로고 + 데스크톱 메뉴 */}
        <div className="d-flex align-items-center">
          <Link prefetch={false} href="/" className="navbar-brand d-flex align-items-center gap-2 text-decoration-none">
            <Image
              src="/icon.png"
              alt="로아로골"
              width={32}
              height={32}
              style={{ borderRadius: '6px' }}
            />
            <span className="navbar-brand-text">로아로골</span>
          </Link>

          {/* 데스크톱 메뉴 */}
          <Nav className="d-none d-lg-flex align-items-center gap-2 ms-4">
            {/* 드롭다운 그룹 + 직접 링크(href 있는 그룹) */}
            {VISIBLE_NAV_GROUPS.map((group) => (
              group.href ? (
                <Link prefetch={false}
                  key={group.label}
                  href={group.href}
                  className={`navbar-nav-link ${group.colorClass} ${isActive(group.href) ? 'active' : ''}`}
                >
                  <NavIcon src={group.icon} size={30} group />
                  {group.label}
                  {group.badge && <span className={badgeClass(group.badge)}>{group.badge}</span>}
                </Link>
              ) : (
              <div
                key={group.label}
                className="nav-dropdown-wrapper"
                onMouseEnter={() => handleDropdownEnter(group.label)}
                onMouseLeave={handleDropdownLeave}
                style={{ position: 'relative' }}
              >
                <button
                  className={`navbar-nav-link ${group.colorClass} ${isGroupActive(group) ? 'active' : ''}`}
                  onClick={() => setOpenDropdown(openDropdown === group.label ? null : group.label)}
                  style={{ cursor: 'pointer' }}
                >
                  <NavIcon src={group.icon} size={30} group />
                  {group.label}
                  {(() => { const b = getGroupBadge(group); return b?.badge ? <span className={badgeClass(b.badge, b.badgeClass)}>{b.badge}</span> : null; })()}
                  <svg width="10" height="10" viewBox="0 0 10 10" style={{ marginLeft: '4px', opacity: 0.6 }}>
                    <path d="M2 4L5 7L8 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                <div
                  className="nav-dropdown-menu"
                  style={{ display: openDropdown === group.label ? 'block' : 'none' }}
                >
                  {group.items.map((item) => (
                    <Link prefetch={false}
                      key={item.href}
                      href={item.href}
                      className={`nav-dropdown-item ${getNavClass(item.href)}`}
                      onClick={() => setOpenDropdown(null)}
                    >
                      <NavIcon src={item.icon} size={32} grow={item.iconGrow} />
                      {item.label}
                      {item.badge && <span className={badgeClass(item.badge, item.badgeClass)}>{item.badge}</span>}
                    </Link>
                  ))}
                </div>
              </div>
              )
            ))}
          </Nav>
        </div>

        {/* 모바일 버튼들 — 문의하기·홈은 메뉴(계정 섹션)·로고와 중복이라 제거, 다크모드만 유지 */}
        <div className="d-flex align-items-center gap-2 d-lg-none">
          <button
            className="navbar-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            <Image
              src={theme === 'light' ? '/icon-moon.svg' : '/icon-sun.svg'}
              alt={theme === 'light' ? 'Dark mode' : 'Light mode'}
              width={20}
              height={20}
            />
          </button>
          <button
            className="navbar-toggler border-0"
            type="button"
            onClick={handleShow}
            aria-label="Toggle navigation"
          >
            <span className="navbar-toggler-icon"></span>
          </button>
        </div>

        {/* 데스크톱 테마 토글 + 홈버튼 + 로그인 */}
        <div className="d-none d-lg-flex align-items-center gap-2">
          <Link prefetch={false}
            href="/app"
            className="navbar-feedback-btn navbar-app-btn"
          >
            앱 다운로드
          </Link>
          {/* prefetch 끔: /mypage 는 force-dynamic 이라 프리페치 응답이 CDN 에 안 얹힌다.
              네비는 모든 페이지에 뜨므로 켜두면 페이지뷰마다 서버리스 함수가 한 번씩 깨어난다. */}
          <Link
            href="/mypage"
            className="navbar-feedback-btn navbar-app-btn"
            prefetch={false}
          >
            숙제 체크
          </Link>
          <div
            className="nav-dropdown-wrapper settings-dropdown-wrapper"
            style={{ position: 'relative' }}
          >
            <button
              type="button"
              className="navbar-theme-toggle"
              onClick={() => setShowSettings(v => !v)}
              aria-label="설정"
              aria-expanded={showSettings}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                <path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z" />
                <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
              </svg>
            </button>

            <div
              className="nav-dropdown-menu settings-dropdown-menu"
              style={{ display: showSettings ? 'flex' : 'none' }}
            >
              <InquiryButton className="nav-dropdown-item settings-menu-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path stroke="none" d="M0 0h24v24H0z" fill="none" />
                  <path d="M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10" />
                  <path d="M3 7l9 6l9 -6" />
                </svg>
                <span>문의하기</span>
              </InquiryButton>

              <Link prefetch={false}
                href="/"
                className="nav-dropdown-item settings-menu-item"
                onClick={() => setShowSettings(false)}
              >
                <Image src="/home.webp" alt="" width={18} height={18} style={{ borderRadius: '4px' }} />
                <span>홈</span>
              </Link>

              <button
                type="button"
                className="nav-dropdown-item settings-menu-item"
                onClick={toggleTheme}
              >
                <Image
                  src={theme === 'light' ? '/icon-moon.svg' : '/icon-sun.svg'}
                  alt=""
                  width={18}
                  height={18}
                />
                <span>{theme === 'light' ? '다크모드' : '라이트모드'}</span>
              </button>

              <div className="settings-menu-divider" />

              <div className="settings-menu-zoom-row">
                <ZoomControl withLabel />
              </div>
            </div>
          </div>

          <LoginButton />
        </div>

        {/* 모바일 Offcanvas 메뉴 */}
        <Offcanvas
          show={showOffcanvas}
          onHide={handleClose}
          placement="end"
          className="navbar-offcanvas"
        >
          <Offcanvas.Header closeButton className="navbar-offcanvas-header">
            <Offcanvas.Title>
              <div className="d-flex align-items-center gap-2">
                <Image
                  src="/icon.png"
                  alt="로아로골"
                  width={28}
                  height={28}
                  style={{ borderRadius: '6px' }}
                />
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>로아로골</span>
              </div>
            </Offcanvas.Title>
          </Offcanvas.Header>
          <Offcanvas.Body className="navbar-offcanvas-body">
            {/* ── 메뉴 ── */}
            <div className="navbar-offcanvas-group-label">메뉴</div>
            <Nav className="flex-column gap-2">
              {VISIBLE_NAV_GROUPS.map((group) => (
                group.href ? (
                  // 바로가기(패키지 효율·직업 각인)도 펼침 그룹과 같은 상자로 — 예전엔 상자 없는 글자 줄이라
                  // 상자 사이에서 혼자 떠 보였다. 오른쪽 화살표(›)가 "펼치지 않고 바로 이동"을 알린다.
                  <Link prefetch={false}
                    key={group.label}
                    href={group.href}
                    className={`navbar-offcanvas-trigger navbar-offcanvas-direct ${isActive(group.href) ? 'active' : ''}`}
                    onClick={handleClose}
                  >
                    <span className="navbar-offcanvas-trigger-label">
                      <NavIcon src={group.icon} size={34} group />
                      {group.label}
                      {group.badge && <span className={badgeClass(group.badge)}>{group.badge}</span>}
                    </span>
                    <svg className="navbar-offcanvas-chevron" width="14" height="14" viewBox="0 0 10 10" aria-hidden>
                      <path d="M4 2L7 5L4 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                ) : (
                <div key={group.label} className="navbar-offcanvas-group">
                  <button
                    type="button"
                    className={`navbar-offcanvas-trigger ${isGroupActive(group) ? 'active' : ''}`}
                    onClick={() =>
                      setOpenMobileGroup(
                        openMobileGroup === group.label ? null : group.label,
                      )
                    }
                    aria-expanded={openMobileGroup === group.label}
                  >
                    <span className="navbar-offcanvas-trigger-label">
                      <NavIcon src={group.icon} size={34} group />
                      {group.label}
                      {(() => { const b = getGroupBadge(group); return b?.badge ? <span className={badgeClass(b.badge, b.badgeClass)}>{b.badge}</span> : null; })()}
                    </span>
                    <svg
                      className={`navbar-offcanvas-chevron ${openMobileGroup === group.label ? 'open' : ''}`}
                      width="14"
                      height="14"
                      viewBox="0 0 10 10"
                      aria-hidden
                    >
                      <path
                        d="M2 4L5 7L8 4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  {openMobileGroup === group.label && (
                    <div className="navbar-offcanvas-submenu">
                      {group.items.map((item) => (
                        <Link prefetch={false}
                          key={item.href}
                          href={item.href}
                          className={`navbar-offcanvas-link navbar-offcanvas-subitem ${getNavClass(item.href)}`}
                          onClick={handleClose}
                        >
                          <NavIcon src={item.icon} size={28} grow={item.iconGrow} />
                          {item.label}
                          {item.badge && <span className={badgeClass(item.badge, item.badgeClass)}>{item.badge}</span>}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                )
              ))}
            </Nav>
            {/* 인기 페이지 상자는 뺐다(2026-10-30) — 가장 많이 가던 패키지 효율이 메뉴 맨 위 바로가기로 나와 겹쳤다 */}

            {/* ── 숙제 체크·문의하기 + Google/Apple 로그인 — 2×2 같은 크기 버튼 ── */}
            <div className="navbar-offcanvas-section">
              <div className="d-flex gap-2">
                {/* 위 데스크톱 버튼과 같은 이유로 prefetch 끔 (오프캔버스가 열리면 링크가 보여 프리페치가 돈다) */}
                <Link
                  href="/mypage"
                  className="navbar-feedback-btn navbar-app-btn flex-fill text-center py-2"
                  onClick={handleClose}
                  prefetch={false}
                >
                  숙제 체크
                </Link>
                <InquiryButton className="navbar-feedback-btn navbar-app-btn flex-fill text-center py-2">
                  문의하기
                </InquiryButton>
              </div>
              {/* 비로그인 시 Google/Apple 반반 분할 — 위 숙제 체크·문의하기 줄과 같은 한 줄 채움 */}
              <div className="d-flex justify-content-center mt-2">
                <LoginButton variant="split" />
              </div>
            </div>

            {/* ── 로아로골 앱 — 데스크톱 사이드바 프로모와 동일 디자인 (구글/iOS 배지). 서랍 맨 아래 고정 ── */}
            <div className="navbar-offcanvas-spacer" />
            <div className="navbar-offcanvas-section">
              <AppSidebarPromo />
            </div>

            {/* 드로어 광고 제거(2026-07-28) — 드로어 가용 폭이 248px(280 - Body 패딩 32)인데
                애드핏 최소 규격이 320px 이라 잘린다. 넣으려면 드로어를 352px 로 넓혀야 해서
                메뉴 UX 를 광고에 맞추는 꼴이 되고, 메뉴를 연 사용자만 보는 저노출 자리라 뺐다. */}
          </Offcanvas.Body>
        </Offcanvas>
      </Container>
    </BSNavbar>
  );
}
