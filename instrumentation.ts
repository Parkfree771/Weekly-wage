// [임시 진단 — 2027-01 함수 호출 원인 조사용. 조사가 끝나면 이 파일을 통째로 지운다]
//
// Netlify 함수 로그에는 요청 주소가 찍히지 않아(실행 시간 · 메모리만 나온다) 어떤 요청이 함수 호출을 쓰는지 알 수 없다.
// 함수까지 도달한 요청을 두 군데에 남긴다. CDN 캐시에서 끝난 요청은 함수에 오지 않으므로 여기 잡히지 않는다 —
// 즉 여기 잡힌 수가 곧 함수 호출 수다.
//
//   1) 함수 로그 한 줄 (console.warn) — 실제 경로까지. Netlify 가 24시간 보관.
//   2) Firestore diagHits/{YYYYMMDDHH} — 시간대별 집계(경로 묶음 · 종류 · 봇 · 압축 · 국가별 횟수).
//      로그 화면은 오래된 줄을 읽기 어려워서, 집계는 따로 쌓아 스크립트로 읽는다.
//      요청마다 쓰지 않고 20건(또는 30초)마다 한 번에 더한다 — 하루 쓰기 수백 회 수준.
//      쓰기는 그 차례 요청을 처리하기 전에 끝까지 기다린다(함수는 응답 뒤 멈추므로, 기다리지 않으면 쓰기가 유실된다).
//      인스턴스가 사라지면 마지막 20건 미만은 빠질 수 있다(비율을 보는 용도라 무방, 총량은 Netlify 지표가 정확).
//
// 남기는 것: 메서드 · 경로(쿼리 제외) · 요청 종류 · 봇 종류 · 압축 헤더 종류 · 접속 국가 코드.
// 남기지 않는 것: IP · 쿠키 · 쿼리(캐릭터 이름이 들어간다) · User-Agent 원문. 개인을 가릴 수 있는 값은 하나도 없다.
//
// console.warn 을 쓰는 이유: 프로덕션 빌드는 console.log 를 지운다(next.config removeConsole, error · warn 만 남김).

const BOTS: [RegExp, string][] = [
  [/Mediapartners-Google|AdsBot-Google|Google-Adwords/i, 'adsense'],
  [/Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google/i, 'google'],
  [/bingbot|msnbot/i, 'bing'],
  [/Yeti|NaverBot/i, 'naver'],
  [/Daum|kakaotalk-scrap/i, 'daum'],
  [/GPTBot|ChatGPT|OAI-SearchBot|ClaudeBot|Claude-Web|anthropic|PerplexityBot|CCBot|Bytespider|Amazonbot|meta-externalagent|Applebot|DuckAssistBot/i, 'ai'],
  [/AhrefsBot|SemrushBot|MJ12bot|DotBot|PetalBot|YandexBot|Baiduspider|DataForSeoBot|serpstat/i, 'seo'],
  [/facebookexternalhit|Twitterbot|Discordbot|Slackbot|TelegramBot|WhatsApp/i, 'preview'],
  [/curl|wget|python|Go-http-client|okhttp|axios|node-fetch|undici|Java\/|libwww|HeadlessChrome|PhantomJS|Scrapy/i, 'script'],
  [/bot|crawl|spider|slurp/i, 'otherbot'],
];

// 이 사이트에 실제로 있는 첫 경로 조각. 여기 없는 주소는 집계에서 (unknown) 한 묶음으로 센다(없는 주소 탐색이 키를 무한히 늘리지 않게).
const KNOWN = new Set([
  '', 'about', 'admin', 'api', 'app', 'belgardin', 'cathedral', 'cerka', 'companion', 'contact', 'dl', 'engraving', 'extreme',
  'guardian-frontier', 'hell-reward', 'life-master', 'mypage', 'package', 'privacy', 'raid-gold', 'refining', 'sharnier',
  'terms', 'world-boss', 'robots.txt', 'sitemap.xml', 'ads.txt', 'favicon.ico', '_next',
]);

function botKind(ua: string): string {
  if (!ua) return 'noua';
  for (const [re, name] of BOTS) if (re.test(ua)) return name;
  return '-';
}

function header(headers: Record<string, string | string[] | undefined>, name: string): string {
  const v = headers[name];
  return Array.isArray(v) ? v.join(',') : v ?? '';
}

/** 집계용 경로 묶음 — /package/글ID → /package/[id], /api 는 세 조각까지, 모르는 주소는 (unknown) */
function pathGroup(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  const first = parts[0] ?? '';
  if (!KNOWN.has(first)) return '(unknown)';
  if (first === 'api') return `/${parts.slice(0, 3).join('/')}`;
  if (first === '_next') return `/_next/${parts[1] ?? ''}`;
  if (first === 'package' && parts[1]) return parts[1] === 'register' ? '/package/register' : '/package/[id]';
  if (parts.length > 1) return `/${first}/*`;
  return `/${first}`;
}

// ── Firestore 집계 ──
const FLUSH_EVERY = 20;
const FLUSH_MS = 30_000;
let buffer = new Map<string, number>();
let buffered = 0;
let lastFlush = Date.now();
let flushing = false;

/** 한국 시간 기준 YYYYMMDDHH */
function hourKey(): string {
  const d = new Date(Date.now() + 9 * 3600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}`;
}

async function flush() {
  if (flushing || buffered === 0) return;
  flushing = true;
  const sending = buffer;
  const count = buffered;
  buffer = new Map();
  buffered = 0;
  lastFlush = Date.now();
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin');
    const { FieldValue } = await import('firebase-admin/firestore');
    const counts: Record<string, FirebaseFirestore.FieldValue> = {};
    for (const [key, n] of sending) counts[key] = FieldValue.increment(n);
    await getAdminFirestore().collection('diagHits').doc(hourKey()).set({ total: FieldValue.increment(count), counts }, { merge: true });
  } catch (error) {
    console.warn('[hit] 집계 저장 실패:', (error as Error)?.message);
  } finally {
    flushing = false;
  }
}

function record(key: string) {
  // Firestore 필드 이름에 쓸 수 없는 글자 정리 (점은 경로 구분자로 읽힌다)
  const safe = key.replace(/[.~*[\]`]/g, '_');
  buffer.set(safe, (buffer.get(safe) ?? 0) + 1);
  buffered += 1;
}

function shouldFlush(): boolean {
  return !flushing && buffered > 0 && (buffered >= FLUSH_EVERY || Date.now() - lastFlush >= FLUSH_MS);
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    // Next 서버가 쓰는 것과 같은 모듈 인스턴스를 잡아야 한다 — 번들러가 끌어안지 않도록 런타임 require 로 연다.
    // (process.getBuiltinModule 은 Node 20.16 부터라 쓰지 않는다 — 배포 환경은 Node 20)
    const { createRequire } = await import('node:module');
    const { join } = await import('node:path');
    const runtimeRequire = createRequire(join(process.cwd(), 'noop.js'));
    const loaded = runtimeRequire('next/dist/server/base-server');
    const BaseServer = loaded?.default ?? loaded;
    const proto = BaseServer?.prototype;
    if (!proto || typeof proto.handleRequest !== 'function') {
      console.warn('[hit] 요청 기록을 걸지 못했습니다: handleRequest 없음');
      return;
    }
    if (proto.__hitLogged) return;

    const original = proto.handleRequest;
    proto.handleRequest = function patched(this: unknown, req: any, ...rest: unknown[]) {
      try {
        const headers = (req?.headers ?? {}) as Record<string, string | string[] | undefined>;
        const method = String(req?.method ?? '?');
        const pathname = String(req?.url ?? '').split('?')[0];
        const segment = header(headers, 'next-router-segment-prefetch');
        // 종류: html(본문) · pf(세그먼트 미리 받기) · pf-full(통째 미리 받기) · nav(실제 이동) · api · next
        let kind = 'html';
        let kindDetail = '';
        if (pathname.startsWith('/api/')) kind = 'api';
        else if (pathname.startsWith('/_next/')) kind = 'next';
        else if (header(headers, 'rsc')) {
          kind = segment ? 'pf' : header(headers, 'next-router-prefetch') ? 'pf-full' : 'nav';
          kindDetail = segment ? `:${segment.slice(0, 40)}` : '';
        }
        const encoding = header(headers, 'accept-encoding');
        const enc = !encoding ? 'none' : /zstd/.test(encoding) ? 'zstd' : /br/.test(encoding) ? 'br' : /gzip/.test(encoding) ? 'gzip' : 'etc';
        const bot = botKind(header(headers, 'user-agent'));
        // 접속 국가(두 글자 코드) — Netlify 가 요청에 붙여 주는 값. 나라 단위라 개인을 가릴 수 없다
        let country = header(headers, 'x-country') || '-';
        const geo = header(headers, 'x-nf-geo');
        if (geo) {
          try {
            country = JSON.parse(Buffer.from(geo, 'base64').toString('utf8'))?.country?.code || country;
          } catch {
            // 형식이 다르면 x-country 값 그대로
          }
        }
        console.warn(`[hit] ${method} ${pathname} kind=${kind}${kindDetail} bot=${bot} enc=${enc} cc=${country}`);
        record(`${method} ${pathGroup(pathname)} | ${kind} | ${bot} | ${enc} | ${country}`);
      } catch {
        // 진단용 — 실패해도 요청 처리는 그대로 간다
      }
      // 집계를 쓸 차례면 다 쓴 뒤에 요청을 처리한다 (20건에 한 번, 수백 ms)
      if (shouldFlush()) return flush().then(() => original.call(this, req, ...rest));
      return original.call(this, req, ...rest);
    };
    proto.__hitLogged = true;
    console.warn('[hit] 요청 기록 시작');
  } catch (error) {
    console.warn('[hit] 요청 기록을 걸지 못했습니다:', (error as Error)?.message);
  }
}
