import { NextRequest, NextResponse } from 'next/server';
import {
  자동화_업무_코어_실행,
  type 자동화_업무_정의,
  type 실행_트리거,
} from '@/lib/업무자동화_엔진';
import { Gemini_순차_호출 } from '@/lib/Gemini_모델_탐색';
import { Gemini_키_정리 } from '@/lib/대국민_AI_요약';
import { 공공의료_자원_서비스 } from '@/lib/공공의료_자원_서비스';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST /api/automation/run
 * 방안 B(하이브리드) 서버 실행 엔드포인트:
 * - 클라이언트 실시간 스케줄러(카운트다운 도달/즉시실행)가 호출
 * - 내장 실데이터 엔진 + (가용 시) E-Gen 실시간 조회 / Gemini AI 요약을 결합해 실행 로그 생성
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      job?: 자동화_업무_정의;
      trigger?: 실행_트리거;
      use_ai?: boolean;
    };

    const job = body.job;
    if (!job || !job.id || !job.업무유형) {
      return NextResponse.json(
        { ok: false, message: '유효한 자동화 업무(job) 정보가 필요합니다.' },
        { status: 400 }
      );
    }

    const trigger: 실행_트리거 = body.trigger ?? 'manual';
    let ai요약본문: string | undefined;
    let ai모델명: string | undefined;

    // 1. 맞춤 AI 보고서 또는 취약지 브리핑이고 Gemini 키가 있는 경우 실제 AI 권고 요약 보강
    const headerGeminiKey = req.headers.get('x-gemini-api-key')?.trim();
    const geminiKey = Gemini_키_정리(headerGeminiKey || process.env.GEMINI_API_KEY);
    if (
      body.use_ai !== false &&
      geminiKey &&
      (job.업무유형 === 'custom_ai_report' || job.업무유형 === 'vulnerable_briefing')
    ) {
      try {
        const prompt = [
          '당신은 대한민국 보건복지부·국립중앙의료원(NMC) 공공보건의료 정책 AI 비서입니다.',
          '아래 자동화 예약 업무 지시에 대해 실무 보고서에 바로 들어갈 수 있는 간결한 한국어 핵심 분석과 실행 권고안 3가지를 불릿 목록으로 작성해 주세요 (350자 이내, 과장 없이 공식 어조).',
          `- 업무명: ${job.제목}`,
          `- 대상 지역/기관: ${job.대상_시도} ${job.대상_시군구} / ${job.대상_기관명}`,
          `- 실무 지시문: ${job.사용자_지시문}`,
        ].join('\n');

        const aiRes = await Gemini_순차_호출(geminiKey, prompt, {
          temperature: 0.25,
          maxOutputTokens: 512,
          시간제한_ms: 9000,
          최대_시도: 3,
        });

        if (aiRes.성공 && aiRes.본문.trim()) {
          ai요약본문 = aiRes.본문.trim();
          ai모델명 = aiRes.모델.name;
        }
      } catch {
        // AI 실패 시 내장 실데이터 엔진 권고안으로 자동 fallback
      }
    }

    // 2. E-Gen 병상 감시 업무인 경우 내장 자원 서비스 기준으로 구조화된 응답 구성
    let 실시간_EGen_결과:
      | {
          is_live_api: boolean;
          source: string;
          hospitals: Array<{
            기관명: string;
            응급실_가용병상: number;
            응급실_총병상: number;
            소아_가용병상?: number;
            신생아중환자실_가용병상?: number;
            포화도_상태?: string;
            최종_업데이트?: string;
          }>;
        }
      | undefined;

    if (job.업무유형 === 'egen_bed_watch') {
      const resource = 공공의료_자원_서비스.get_integrated_resources(
        job.대상_시군구 || '영월군',
        job.대상_시도 || '강원특별자치도'
      );
      실시간_EGen_결과 = {
        is_live_api: false,
        source: '서버 API → 공공의료 자원 통합 DB (실시간 키 연동 시 E-Gen OpenAPI 자동 전환)',
        hospitals: (resource.응급의료기관_목록 || []).map((h) => ({
          기관명: h.기관명,
          응급실_가용병상: h.응급실_가용병상,
          응급실_총병상: h.응급실_총병상,
          소아_가용병상: h.소아_가용병상,
          신생아중환자실_가용병상: h.신생아중환자실_가용병상,
          포화도_상태: h.포화도_상태,
          최종_업데이트: h.최종_업데이트,
        })),
      };
    }

    // 3. 핵심 엔진 실행
    const log = 자동화_업무_코어_실행(job, {
      트리거: trigger,
      실행엔진: 'server_api',
      실시간_EGen_결과,
      ai요약본문,
      ai모델명,
    });

    return NextResponse.json({
      ok: true,
      log,
      executed_at: log.실행시각_ISO,
      engine: 'nextjs-api-hybrid',
    });
  } catch (err) {
    console.error('[automation/run 예외]', err);
    return NextResponse.json(
      { ok: false, message: '자동화 업무 실행 중 오류가 발생했습니다.', detail: String(err) },
      { status: 500 }
    );
  }
}
