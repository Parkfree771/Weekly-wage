import { NextResponse } from 'next/server';

// 조회수는 없앴다 (2027-01-01 — 함수 호출 절감).
//
// 상세를 열 때마다 이 라우트가 불려 함수 호출의 17% 를 썼다(하루 500회 남짓). 화면에서도 조회수를 뺐다.
// 새 코드는 이 주소를 부르지 않는다. 라우트를 남겨 둔 이유는 하나 — 배포 전에 열어 둔 탭과 업데이트 전 앱이
// 아직 여기로 POST 를 보내는데, 라우트가 없으면 404 페이지 렌더가 돌아 오히려 더 무겁다.
// DB 는 건드리지 않고 곧바로 답한다. 옛 화면이 사라지면(앱 업데이트 배포 후 몇 주) 이 파일을 지운다.
export async function POST() {
  return NextResponse.json({ ok: true, counted: false });
}
