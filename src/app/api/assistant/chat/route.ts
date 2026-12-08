import { NextRequest, NextResponse } from 'next/server';
import { 지침_검색 } from '@/lib/책임의료기관_지침_검색';
import { Gemini_순차_호출 } from '@/lib/Gemini_모델_탐색';
import { Gemini_키_정리, 요청_허용 } from '@/lib/대국민_AI_요약';
import {
  대상_인식,
  채팅_프롬프트_생성,
  내장_답변_생성,
  후속_제안_생성,
  type 어시스턴트_채팅_응답,
  type 어시스턴트_페르소나,
  type 채팅_이력_항목,
  type 도구_호출,
} from '@/lib/AI_어시스턴트_엔진';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const 질문_최대 = 600;

/**
 * POST /api/assistant/chat — 2-9·3-7 AI 어시스턴트 채팅
 * 1. 질문에서 시군구·공공병원 인식 → 250개 시군구 실데이터 필수의료 진단
 * 2. 서버 전용 331쪽 「2026 책임의료기관 통합 사업 안내」 원문 검색
 * 3. Gemini 키(요청 헤더 또는 서버 환경변수)가 있으면 위 근거만으로 답변 생성, 없거나 실패하면 내장 엔진 답변
 */
export async function POST(req: NextRequest) {
  const 시작 = Date.now();
  let body: { 질문?: unknown; 이력?: unknown; 페르소나?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: '요청 형식 오류' }, { status: 400 });
  }

  const 질문 = typeof body.질문 === 'string' ? body.질문.trim().slice(0, 질문_최대) : '';
  if (!질문) return NextResponse.json({ ok: false, message: '질문을 입력해 주세요.' }, { status: 400 });

  const 페르소나: 어시스턴트_페르소나 = body.페르소나 === 'nmc' ? 'nmc' : 'hospital';
  const 이력: 채팅_이력_항목[] = Array.isArray(body.이력)
    ? (body.이력 as unknown[])
        .filter(
          (m): m is 채팅_이력_항목 =>
            !!m &&
            typeof m === 'object' &&
            ((m as 채팅_이력_항목).role === 'user' || (m as 채팅_이력_항목).role === 'assistant') &&
            typeof (m as 채팅_이력_항목).content === 'string'
        )
        .slice(-6)
    : [];

  const 도구: 도구_호출[] = [];

  // 1. 대상 지역·기관 인식 + 실데이터 진단 (직전 사용자 발화도 함께 보아 "거기", "그 병원" 같은 후속 질문 대응)
  const 직전_사용자 = [...이력].reverse().find((m) => m.role === 'user')?.content ?? '';
  let 대상 = 대상_인식(질문);
  if (!대상.명시 && 직전_사용자) {
    const 이전 = 대상_인식(직전_사용자);
    if (이전.명시) 대상 = 이전;
  }
  도구.push({
    이름: '대상 인식',
    설명: '질문에서 시군구·공공병원 추출',
    결과: 대상.명시
      ? `${대상.시도명} ${대상.시군구명}${대상.기관명 ? ` · ${대상.기관명}` : ''}`
      : `언급 없음 → 기본 시연 지역 ${대상.시군구명}`,
    상태: 'done',
  });
  도구.push({
    이름: '필수의료 진단 엔진',
    설명: '헬스맵 250개 시군구 실데이터 진단',
    결과: `종합 취약도 '${대상.진단.종합_취약도_등급}' · 취약 분야 ${대상.진단.취약분야_수}개`,
    상태: 'done',
  });

  // 2. 331쪽 지침 원문 검색
  let 찾은: ReturnType<typeof 지침_검색> = [];
  try {
    찾은 = 지침_검색(질문, 3);
  } catch {
    찾은 = [];
  }
  const 근거 = 찾은.map(({ 번호, 쪽_표시, 구분, 발췌 }) => ({ 번호, 쪽_표시, 구분, 발췌 }));
  도구.push({
    이름: '지침 원문 검색 (RAG)',
    설명: '2026 책임의료기관 통합 사업 안내 331쪽',
    결과: 근거.length ? `${근거.length}개 쪽 발견 · ${근거.map((g) => g.쪽_표시).join(', ')}` : '관련 쪽 없음',
    상태: 근거.length ? 'done' : 'skip',
  });

  // 3. 답변 생성
  const 헤더키 = req.headers.get('x-gemini-api-key')?.trim();
  const key = Gemini_키_정리(헤더키 || process.env.GEMINI_API_KEY);
  let 답변 = '';
  let 실행엔진: 어시스턴트_채팅_응답['실행엔진'] = 'builtin';
  let 모델 = '내장 AI 엔진 (실데이터·지침 근거 조합)';
  let 사유: string | undefined;

  if (key) {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
    if (!요청_허용(`assistant:${ip}`)) {
      사유 = '요청이 많아 내장 엔진으로 답변했습니다 (1분 10회 · 1시간 60회)';
    } else {
      try {
        const 결과 = await Gemini_순차_호출(key, 채팅_프롬프트_생성(질문, 이력, 대상, 찾은, 페르소나), {
          temperature: 0.3,
          maxOutputTokens: 1400,
          시간제한_ms: 20000,
          최대_시도: 3,
        });
        if (결과.성공 && 결과.본문.trim()) {
          답변 = 결과.본문.trim();
          실행엔진 = 'gemini';
          모델 = 결과.모델.name;
        } else if (!결과.성공) {
          사유 = 결과.키_오류 ? 'Gemini API 키 오류 → 내장 엔진 답변' : 'Gemini 응답 실패 → 내장 엔진 답변';
        }
      } catch {
        사유 = 'Gemini 호출 예외 → 내장 엔진 답변';
      }
    }
  } else {
    사유 = 'Gemini API 키 미연결 → 내장 엔진 답변';
  }

  if (!답변) 답변 = 내장_답변_생성(질문, 대상, 근거);
  도구.push({
    이름: '답변 생성',
    설명: 실행엔진 === 'gemini' ? '근거 발췌만 넘겨 Gemini 요약' : '실데이터·지침 근거 조합',
    결과: 모델,
    상태: 'done',
  });

  return NextResponse.json<어시스턴트_채팅_응답>({
    ok: true,
    답변,
    실행엔진,
    모델,
    도구,
    근거,
    대상: {
      명시: 대상.명시,
      시도명: 대상.시도명,
      시군구명: 대상.시군구명,
      기관명: 대상.기관명,
      종합_취약도_등급: 대상.진단.종합_취약도_등급,
    },
    후속_제안: 후속_제안_생성(질문, 대상, 페르소나),
    소요시간_ms: Date.now() - 시작,
    사유,
  });
}
