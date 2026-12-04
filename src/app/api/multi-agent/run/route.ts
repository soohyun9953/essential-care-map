import { NextRequest, NextResponse } from 'next/server';
import {
  멀티에이전트_오케스트레이션_실행,
  멀티에이전트_미션_프리셋_목록,
  type 멀티에이전트_실행_요청,
  type 지침_발췌_요약,
} from '@/lib/멀티에이전트_엔진';
import { 지침_검색 } from '@/lib/책임의료기관_지침_검색';
import { Gemini_순차_호출 } from '@/lib/Gemini_모델_탐색';
import { Gemini_키_정리 } from '@/lib/대국민_AI_요약';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST /api/multi-agent/run
 * 4개 전문 에이전트 협업 워크플로우 서버 실행 엔드포인트:
 * 1. 서버 전용 331쪽 「2026 책임의료기관 통합 사업 안내」 원문 RAG 검색 수행
 * 2. Gemini API 키 가용 시 3개 에이전트 산출물 기반 정책·실무 종합 전략 제언 보강
 * 3. 4단계 에이전트 실행 결과·핸드오프 로그·최종 마크다운 보고서 반환
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<멀티에이전트_실행_요청> & {
      use_ai?: boolean;
    };

    const 목표 = (body.목표_지시문 ?? '').trim();
    if (!목표) {
      return NextResponse.json(
        { ok: false, message: '협업 목표 지시문을 입력해 주세요.' },
        { status: 400 }
      );
    }

    const requestPayload: 멀티에이전트_실행_요청 = {
      미션유형: body.미션유형 ?? 'custom_mission',
      페르소나: body.페르소나 ?? 'hospital',
      대상_시군구코드: body.대상_시군구코드,
      대상_기관명: body.대상_기관명,
      목표_지시문: 목표,
    };

    // 1. 서버 전용 331쪽 책임의료기관 통합지침 RAG 검색
    const preset = 멀티에이전트_미션_프리셋_목록.find((p) => p.id === requestPayload.미션유형);
    const 검색질의 = preset ? `${preset.지침_검색질의} ${목표}` : 목표;
    let 지침근거목록: 지침_발췌_요약[] = [];
    try {
      const 검색결과 = 지침_검색(검색질의, 3);
      지침근거목록 = 검색결과.map((g) => ({
        번호: g.번호,
        쪽_표시: g.쪽_표시,
        구분: g.구분,
        발췌: g.발췌,
        점수: g.점수,
      }));
    } catch {
      지침근거목록 = [];
    }

    // 2. 1차 실데이터 코어 실행으로 객관적 근거 확보
    const 기초결과 = 멀티에이전트_오케스트레이션_실행(requestPayload, {
      실행엔진: 'server_api',
      지침근거목록,
    });

    // 3. Gemini API 키가 있는 경우, 앞선 3개 에이전트의 실데이터 요약만 근거로 종합 전략 제언 보강
    let ai전략요약: string | undefined;
    let ai모델명: string | undefined;
    const headerKey = req.headers.get('x-gemini-api-key')?.trim();
    const geminiKey = Gemini_키_정리(headerKey || process.env.GEMINI_API_KEY);

    if (body.use_ai !== false && geminiKey) {
      try {
        const prompt = [
          '당신은 대한민국 보건복지부·국립중앙의료원(NMC) 공공보건의료 ISP 멀티 에이전트 총괄 코디네이터입니다.',
          '아래 3개 전문 에이전트가 실제 탑재 데이터로 산출한 [분석 근거]만 사용하여, 실무 보고서에 바로 쓸 수 있는 핵심 정책·실행 제언 3가지를 한국어 개조식 불릿(-)으로 작성하세요.',
          '규칙: 근거에 없는 숫자·예산·지표를 임의로 만들지 말고, 공식 보고서 어조로 400자 이내로 간결하게 작성하세요.',
          '',
          `[목표] ${requestPayload.목표_지시문}`,
          `[대상] ${기초결과.대상_지역라벨} / ${기초결과.대상_기관명}`,
          '',
          '[분석 근거]',
          `- Agent 1 (${기초결과.단계결과[0].agentName}): ${기초결과.단계결과[0].핵심요약}`,
          `- Agent 2 (${기초결과.단계결과[1].agentName}): ${기초결과.단계결과[1].핵심요약}`,
          `- Agent 3 (${기초결과.단계결과[2].agentName}): ${기초결과.단계결과[2].핵심요약}`,
        ].join('\n');

        const aiRes = await Gemini_순차_호출(geminiKey, prompt, {
          temperature: 0.2,
          maxOutputTokens: 512,
          시간제한_ms: 9000,
          최대_시도: 3,
        });

        if (aiRes.성공 && aiRes.본문.trim()) {
          ai전략요약 = aiRes.본문.trim();
          ai모델명 = aiRes.모델.name;
        }
      } catch {
        // Gemini 호출 실패 시 실데이터 코어 결과 유지
      }
    }

    const 최종결과 = ai전략요약
      ? 멀티에이전트_오케스트레이션_실행(requestPayload, {
          실행엔진: 'server_api',
          지침근거목록,
          ai전략요약,
          ai모델명,
        })
      : 기초결과;

    return NextResponse.json({
      ok: true,
      result: 최종결과,
    });
  } catch (err) {
    console.error('[multi-agent/run 예외]', err);
    return NextResponse.json(
      { ok: false, message: '멀티 에이전트 협업 실행 중 오류가 발생했습니다.', detail: String(err) },
      { status: 500 }
    );
  }
}
