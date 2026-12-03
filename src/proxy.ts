import { NextRequest, NextResponse } from 'next/server';
import { 인증_쿠키_이름, 인증_토큰_검증 } from '@/lib/사이트_인증';

// 서버 측 접근 제어 (2026-10-24 재결정: 대국민 화면을 포함한 모든 화면·API는 로그인 후 사용)
// - 유효한 인증 쿠키가 없으면 페이지는 /login 으로, API는 401
// - 제외: 로그인 화면, 인증 API, 배포 버전 확인(버전 문자열만 응답), 정적 자산
// (Next 16부터 middleware → proxy 로 이름이 바뀜)
export async function proxy(req: NextRequest) {
  if (await 인증_토큰_검증(req.cookies.get(인증_쿠키_이름)?.value)) {
    return NextResponse.next();
  }
  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ ok: false, message: '로그인이 필요합니다.' }, { status: 401 });
  }
  const login = req.nextUrl.clone();
  login.pathname = '/login';
  login.search = '';
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/((?!login|api/auth|api/version|api/automation/cron|_next/static|_next/image|favicon.ico).*)'],
};
