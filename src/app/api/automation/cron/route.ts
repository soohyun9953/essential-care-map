import { NextRequest, NextResponse } from 'next/server';
import {
  기본_샘플_예약_생성,
  자동화_업무_코어_실행,
  KST_일시_포맷,
} from '@/lib/업무자동화_엔진';
import { 인증_쿠키_이름, 인증_토큰_검증 } from '@/lib/사이트_인증';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET /api/automation/cron
 * Vercel Cron (매일 08:00 KST = 0 23 * * * UTC) 정기 배치 엔드포인트
 * - 인가 검증: (1) 유효한 로그인 세션 쿠키 OR (2) CRON_SECRET Bearer 토큰 OR (3) Vercel Cron 내부 호출
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization')?.trim();
  const isVercelCronHeader = req.headers.get('x-vercel-cron') === '1';
  const hasValidSession = await 인증_토큰_검증(req.cookies.get(인증_쿠키_이름)?.value);

  const authorizedByCron = cronSecret
    ? authHeader === `Bearer ${cronSecret}`
    : isVercelCronHeader;

  if (!hasValidSession && !authorizedByCron) {
    return NextResponse.json(
      { ok: false, message: 'Cron 실행 권한이 없습니다. 로그인 또는 CRON_SECRET 인증이 필요합니다.' },
      { status: 401 }
    );
  }

  const now = new Date();
  const samples = 기본_샘플_예약_생성(now);
  // 정기 서버 배치 대표 업무 2건 (전국 취약지 브리핑 + 알리미 회계 사전검증) 실행
  const batchTargets = samples.filter(
    (j) => j.id === 'sample_nmc_vulnerable_weekly' || j.id === 'sample_hosp_alimi_audit'
  );

  const results = batchTargets.map((job) =>
    자동화_업무_코어_실행(job, {
      트리거: 'cron',
      실행엔진: 'vercel_cron',
    })
  );

  return NextResponse.json({
    ok: true,
    mode: hasValidSession && !authorizedByCron ? 'manual_cron_test' : 'vercel_cron_scheduled',
    schedule: '0 23 * * * (매일 08:00 KST)',
    executed_at_kst: KST_일시_포맷(now),
    executed_count: results.length,
    alert_total: results.reduce((sum, r) => sum + r.경보건수, 0),
    logs: results,
  });
}
