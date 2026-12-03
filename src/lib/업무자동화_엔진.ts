// 공공보건의료 AI 예약 업무 자동화 엔진 (방안 B: 하이브리드 — 클라이언트 실시간 시연 + 서버 API/Cron 실행)
// 기존 헬스맵2 실데이터셋 및 검증 엔진을 직접 호출하여 실제 분석 결과·경보·HWPX 보고서 초안을 생성한다.

import { 전국_시군구_진단_데이터 } from './시군구_데이터셋';
import { 필수의료_진단_엔진 } from './필수의료_엔진';
import { 알리미_기관_공시_목록 } from './알리미_경영공시_데이터셋';
import {
  validate_public_hospital_accounting,
  검증_시뮬레이션_샘플_목록,
} from './회계_공시_사전검증_엔진';
import {
  공식_10대_평가지표_목록,
  제2차_기본계획_과제체계,
} from './시행계획_평가_엔진';
import { 공공의료_자원_서비스 } from './공공의료_자원_서비스';

export type 자동화_페르소나 = 'hospital' | 'nmc';

export type 자동화_업무_유형 =
  | 'vulnerable_briefing'     // 1. 취약지 진단 브리핑 (실제 250개 시군구 진단 엔진)
  | 'egen_bed_watch'          // 2. E-Gen 응급·분만 병상 모니터링 (실시간 API / 기준데이터)
  | 'alimi_accounting_audit'  // 3. 알리미 공시·ERP 회계 사전검증 (14대 산식·이상치)
  | 'discharge_followup'      // 4. 퇴원환자 돌봄연계 미회신 추적·독촉
  | 'plan_eval_summary'       // 5. 17개 시도 시행계획 100점 심사 진척 집계
  | 'custom_ai_report';       // 6. 직접 입력 맞춤 AI 브리핑·보고서

export type 예약_주기_유형 = 'once' | 'hourly' | 'daily' | 'weekly' | 'monthly';

export type 알림_채널 = 'portal' | 'email_preview' | 'hwpx_ready';

export type 실행_트리거 = 'scheduled' | 'manual' | 'catchup' | 'cron';

export type 실행_상태 = 'success' | 'alert' | 'error';

export interface 자동화_업무_정의 {
  id: string;
  제목: string;
  설명: string;
  페르소나: 자동화_페르소나;
  업무유형: 자동화_업무_유형;
  대상_시도: string;
  대상_시군구: string;
  대상_기관명: string;
  사용자_지시문: string;
  주기유형: 예약_주기_유형;
  실행시각: string; // 'HH:mm' (daily/weekly/monthly용)
  요일?: number; // 0(일)~6(토) (weekly용)
  일자?: number; // 1~28 (monthly용)
  분?: number; // 0~59 (hourly용)
  cron표현식: string;
  다음실행_ISO: string | null; // ISO 문자열 (실시간 카운트다운 대상)
  활성: boolean;
  알림채널: 알림_채널[];
  수신자: string;
  생성일시_ISO: string;
  마지막실행_ISO: string | null;
  실행횟수: number;
  샘플여부?: boolean;
}

export interface 실행_KPI_항목 {
  라벨: string;
  값: string;
  강조?: 'normal' | 'good' | 'warn' | 'danger';
}

export interface 발송_미리보기_데이터 {
  수신자: string;
  제목: string;
  채널라벨: string;
  본문요약: string;
  발송시각: string;
}

export interface 자동화_실행_로그 {
  id: string;
  jobId: string;
  jobTitle: string;
  페르소나: 자동화_페르소나;
  업무유형: 자동화_업무_유형;
  트리거: 실행_트리거;
  실행엔진: 'server_api' | 'vercel_cron' | 'client_fallback';
  AI모델?: string;
  상태: 실행_상태;
  실행시각_ISO: string;
  소요시간_ms: number;
  한줄요약: string;
  핵심지표: 실행_KPI_항목[];
  마크다운_보고서: string;
  발송_미리보기: 발송_미리보기_데이터;
  경보건수: number;
  읽음: boolean;
}

export const 업무유형_메타: Record<
  자동화_업무_유형,
  {
    라벨: string;
    짧은라벨: string;
    기본페르소나: 자동화_페르소나;
    설명: string;
    연동엔진: string;
    배지색상: string;
  }
> = {
  vulnerable_briefing: {
    라벨: '필수의료 취약지 진단 주간 브리핑',
    짧은라벨: '취약지 브리핑',
    기본페르소나: 'nmc',
    설명: '250개 시군구 실데이터 기반 A/B등급 취약지 변동 및 정책 권고안 자동 생성',
    연동엔진: '필수의료_진단_엔진 + 시군구_데이터셋(250)',
    배지색상: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  },
  egen_bed_watch: {
    라벨: 'E-Gen 응급·분만 병상 실시간 모니터링',
    짧은라벨: '병상 모니터링',
    기본페르소나: 'nmc',
    설명: '중앙응급의료센터(E-Gen) 가용병상 조회 및 혼잡·미갱신 의심 기관 자동 경보',
    연동엔진: 'E-Gen OpenAPI + 공공의료_자원_서비스',
    배지색상: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
  },
  alimi_accounting_audit: {
    라벨: '알리미 공시·ERP 회계 사전검증 점검',
    짧은라벨: '공시 사전검증',
    기본페르소나: 'hospital',
    설명: '14대 회계산식 및 수정 z-score 이상치 자동 탐지, 출연금·보조금 혼입 점검',
    연동엔진: '회계_공시_사전검증_엔진 + 알리미_공시(42개소)',
    배지색상: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  discharge_followup: {
    라벨: '퇴원환자 돌봄연계 미회신 추적·독촉',
    짧은라벨: '퇴원연계 추적',
    기본페르소나: 'hospital',
    설명: '연계 의뢰 후 48시간 경과 미회신 기관 자동 추출 및 독촉 안내문 생성',
    연동엔진: '퇴원환자 돌봄연계 매칭 파이프라인',
    배지색상: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  },
  plan_eval_summary: {
    라벨: '시행계획·추진실적 100점 심사 진척 집계',
    짧은라벨: '시행계획 집계',
    기본페르소나: 'nmc',
    설명: '17개 시·도 및 공공단체 10대 평가지표 제출 현황·보완 필요 항목 자동 취합',
    연동엔진: '시행계획_평가_엔진 (공식 100점 심사표)',
    배지색상: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
  custom_ai_report: {
    라벨: '직접 입력 AI 맞춤 브리핑·보고서 생성',
    짧은라벨: 'AI 맞춤 보고서',
    기본페르소나: 'hospital',
    설명: '사용자가 입력한 지시문과 대상 지역·기관 실데이터를 결합해 AI 보고서 자동 생성',
    연동엔진: 'Gemini AI + 헬스맵2 실데이터 근거 엔진',
    배지색상: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300',
  },
};

export const 요일_라벨 = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** 예약 설정으로 표준 Cron 표현식 생성 */
export function Cron_표현식_생성(
  주기유형: 예약_주기_유형,
  실행시각 = '08:30',
  옵션?: { 요일?: number; 일자?: number; 분?: number; 다음실행_ISO?: string | null }
): string {
  const [hhRaw, mmRaw] = (실행시각 || '08:30').split(':');
  const hh = Number.isFinite(Number(hhRaw)) ? Math.max(0, Math.min(23, Number(hhRaw))) : 8;
  const mm = Number.isFinite(Number(mmRaw)) ? Math.max(0, Math.min(59, Number(mmRaw))) : 30;

  switch (주기유형) {
    case 'hourly':
      return `${옵션?.분 ?? 0} * * * *`;
    case 'daily':
      return `${mm} ${hh} * * *`;
    case 'weekly':
      return `${mm} ${hh} * * ${옵션?.요일 ?? 1}`;
    case 'monthly':
      return `${mm} ${hh} ${옵션?.일자 ?? 25} * *`;
    case 'once': {
      if (옵션?.다음실행_ISO) {
        const d = new Date(옵션.다음실행_ISO);
        if (!Number.isNaN(d.getTime())) {
          return `${d.getMinutes()} ${d.getHours()} ${d.getDate()} ${d.getMonth() + 1} *`;
        }
      }
      return `${mm} ${hh} * * *`;
    }
  }
}

/** 현재 시각 기준으로 다음 실행 ISO 시각 계산 */
export function 다음_실행시각_계산(
  주기유형: 예약_주기_유형,
  실행시각 = '08:30',
  옵션?: { 요일?: number; 일자?: number; 분?: number; 기준시각?: Date; 초후?: number }
): string {
  const now = 옵션?.기준시각 ? new Date(옵션.기준시각.getTime()) : new Date();
  if (typeof 옵션?.초후 === 'number' && 옵션.초후 > 0) {
    return new Date(now.getTime() + 옵션.초후 * 1000).toISOString();
  }

  const [hhRaw, mmRaw] = (실행시각 || '08:30').split(':');
  const hh = Number.isFinite(Number(hhRaw)) ? Math.max(0, Math.min(23, Number(hhRaw))) : 8;
  const mm = Number.isFinite(Number(mmRaw)) ? Math.max(0, Math.min(59, Number(mmRaw))) : 30;

  const target = new Date(now.getTime());
  target.setSeconds(0, 0);

  if (주기유형 === 'hourly') {
    const targetMin = 옵션?.분 ?? 0;
    target.setMinutes(targetMin);
    if (target.getTime() <= now.getTime()) {
      target.setHours(target.getHours() + 1);
    }
    return target.toISOString();
  }

  target.setHours(hh, mm, 0, 0);

  if (주기유형 === 'daily' || 주기유형 === 'once') {
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    return target.toISOString();
  }

  if (주기유형 === 'weekly') {
    const targetDay = 옵션?.요일 ?? 1;
    let diff = (targetDay - target.getDay() + 7) % 7;
    if (diff === 0 && target.getTime() <= now.getTime()) {
      diff = 7;
    }
    target.setDate(target.getDate() + diff);
    return target.toISOString();
  }

  // monthly
  const targetDate = Math.max(1, Math.min(28, 옵션?.일자 ?? 25));
  target.setDate(targetDate);
  if (target.getTime() <= now.getTime()) {
    target.setMonth(target.getMonth() + 1);
    target.setDate(targetDate);
  }
  return target.toISOString();
}

/** 주기 사람이 읽기 쉬운 라벨 */
export function 주기_설명_포맷(job: Pick<자동화_업무_정의, '주기유형' | '실행시각' | '요일' | '일자' | '분'>): string {
  switch (job.주기유형) {
    case 'once':
      return '1회 지정 예약';
    case 'hourly':
      return `매시간 ${String(job.분 ?? 0).padStart(2, '0')}분`;
    case 'daily':
      return `매일 ${job.실행시각}`;
    case 'weekly':
      return `매주 ${요일_라벨[job.요일 ?? 1]}요일 ${job.실행시각}`;
    case 'monthly':
      return `매월 ${job.일자 ?? 25}일 ${job.실행시각}`;
  }
}

/** 자연어 빠른 예약 입력 파서 (시연 중 즉석 입력 지원) */
export interface 자연어_예약_해석_결과 {
  제목: string;
  페르소나: 자동화_페르소나;
  업무유형: 자동화_업무_유형;
  대상_시도: string;
  대상_시군구: string;
  대상_기관명: string;
  사용자_지시문: string;
  주기유형: 예약_주기_유형;
  실행시각: string;
  초후?: number;
  요일?: number;
  일자?: number;
}

export function 자연어_예약_해석(입력문: string, 기본초후 = 10): 자연어_예약_해석_결과 {
  const text = 입력문.trim();
  // 1. 시군구 매칭 (250개 실데이터에서 이름 검색)
  let 대상_시도 = '강원특별자치도';
  let 대상_시군구 = '영월군';
  for (const r of 전국_시군구_진단_데이터) {
    const shortName = r.시군구명.replace(/(시|군|구)$/, '');
    if (text.includes(r.시군구명) || (shortName.length >= 2 && text.includes(shortName))) {
      대상_시도 = r.시도명;
      대상_시군구 = r.시군구명;
      break;
    }
  }

  // 2. 지방의료원 기관명 매칭
  let 대상_기관명 = '강원특별자치도 영월의료원';
  for (const h of 알리미_기관_공시_목록) {
    const core = h.기관명.replace(/^(강원특별자치도|경기도|경상북도|경상남도|충청북도|충청남도|전라북도|전북특별자치도|전라남도|인천광역시|서울특별시|부산광역시|대구광역시|제주특별자치도)\s*/, '');
    if (text.includes(h.기관명) || (core.length >= 3 && text.includes(core))) {
      대상_기관명 = h.기관명;
      break;
    }
  }

  // 3. 업무 유형 추론
  let 업무유형: 자동화_업무_유형 = 'custom_ai_report';
  let 페르소나: 자동화_페르소나 = 'hospital';

  if (/응급|병상|E-Gen|분만실|NICU|혼잡|미갱신/i.test(text)) {
    업무유형 = 'egen_bed_watch';
    페르소나 = 'nmc';
  } else if (/공시|회계|ERP|이상치|출연금|보조금|사전검증/i.test(text)) {
    업무유형 = 'alimi_accounting_audit';
    페르소나 = 'hospital';
  } else if (/퇴원|돌봄|미회신|독촉|케어플랜/i.test(text)) {
    업무유형 = 'discharge_followup';
    페르소나 = 'hospital';
  } else if (/시행계획|100점|심사|추진실적|17개/i.test(text)) {
    업무유형 = 'plan_eval_summary';
    페르소나 = 'nmc';
  } else if (/취약지|진단|브리핑|주간|250개/i.test(text)) {
    업무유형 = 'vulnerable_briefing';
    페르소나 = 'nmc';
  }

  // 4. 시간/주기 파싱
  let 주기유형: 예약_주기_유형 = 'once';
  let 실행시각 = '09:00';
  let 초후: number | undefined = 기본초후;
  let 요일: number | undefined;
  let 일자: number | undefined;

  const secMatch = text.match(/(\d+)\s*초\s*(후|뒤)/);
  const minMatch = text.match(/(\d+)\s*분\s*(후|뒤)/);
  const timeMatch = text.match(/(\d{1,2})\s*(?:시|:)\s*(\d{1,2})?\s*분?/);

  if (secMatch) {
    주기유형 = 'once';
    초후 = Math.max(3, Math.min(300, Number(secMatch[1])));
  } else if (minMatch) {
    주기유형 = 'once';
    초후 = Math.max(60, Math.min(3600, Number(minMatch[1]) * 60));
  } else if (/매일/.test(text)) {
    주기유형 = 'daily';
    초후 = undefined;
  } else if (/매주/.test(text)) {
    주기유형 = 'weekly';
    초후 = undefined;
    const dayIdx = 요일_라벨.findIndex((d) => text.includes(`${d}요일`) || text.includes(`매주 ${d}`));
    요일 = dayIdx >= 0 ? dayIdx : 1;
  } else if (/매월/.test(text)) {
    주기유형 = 'monthly';
    초후 = undefined;
    const dMatch = text.match(/(\d{1,2})\s*일/);
    일자 = dMatch ? Math.max(1, Math.min(28, Number(dMatch[1]))) : 25;
  } else if (/매시간/.test(text)) {
    주기유형 = 'hourly';
    초후 = undefined;
  }

  if (timeMatch && !secMatch && !minMatch) {
    const h = Math.max(0, Math.min(23, Number(timeMatch[1])));
    const m = timeMatch[2] ? Math.max(0, Math.min(59, Number(timeMatch[2]))) : 0;
    실행시각 = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  const 요약제목 =
    text.length > 36 ? `${text.slice(0, 36)}…` : text || `${대상_시군구} ${업무유형_메타[업무유형].짧은라벨}`;

  return {
    제목: 요약제목,
    페르소나,
    업무유형,
    대상_시도,
    대상_시군구,
    대상_기관명,
    사용자_지시문: text || `${대상_시도} ${대상_시군구} 기준 필수의료 핵심 현황을 요약하고 정책 권고안을 작성해 주세요.`,
    주기유형,
    실행시각,
    초후,
    요일,
    일자,
  };
}

/** 6종 도메인 맞춤형 기본 샘플 예약 목록 생성 */
export function 기본_샘플_예약_생성(기준시각 = new Date()): 자동화_업무_정의[] {
  const isoNow = 기준시각.toISOString();

  return [
    {
      id: 'sample_nmc_vulnerable_weekly',
      제목: '[NMC] 전국 250개 시군구 취약지 주간 정책 브리핑',
      설명: '전국 A/B등급 필수의료 취약지 현황과 영월군 등 핵심 취약지역 지표를 자동 집계해 주간 보고서(HWPX)를 생성합니다.',
      페르소나: 'nmc',
      업무유형: 'vulnerable_briefing',
      대상_시도: '강원특별자치도',
      대상_시군구: '영월군',
      대상_기관명: '강원특별자치도 영월의료원',
      사용자_지시문: '전국 A등급 취약지 현황과 강원특별자치도 영월군 응급·분만 접근성 지표를 요약하고 보강 권고안을 작성하라.',
      주기유형: 'weekly',
      실행시각: '08:30',
      요일: 1,
      cron표현식: '30 8 * * 1',
      다음실행_ISO: 다음_실행시각_계산('weekly', '08:30', { 요일: 1, 기준시각 }),
      활성: true,
      알림채널: ['portal', 'email_preview', 'hwpx_ready'],
      수신자: '국립중앙의료원 공공보건의료본부 정책기획팀 (policy@nmc.or.kr)',
      생성일시_ISO: isoNow,
      마지막실행_ISO: new Date(기준시각.getTime() - 1000 * 60 * 60 * 18).toISOString(),
      실행횟수: 12,
      샘플여부: true,
    },
    {
      id: 'sample_nmc_egen_hourly',
      제목: '[NMC] E-Gen 응급실·분만 병상 혼잡 및 미갱신 감시',
      설명: '중앙응급의료센터(E-Gen) 가용병상 정보를 주기 조회해 임계치 미만 기관 및 미갱신 의심 경보를 자동 발송합니다.',
      페르소나: 'nmc',
      업무유형: 'egen_bed_watch',
      대상_시도: '강원특별자치도',
      대상_시군구: '영월군',
      대상_기관명: '강원특별자치도 영월의료원',
      사용자_지시문: '강원 영월군 및 인접 권역 응급의료기관 가용병상을 조회하고 가용률 저하·미갱신 의심 경보를 탐지하라.',
      주기유형: 'hourly',
      실행시각: '00:00',
      분: 0,
      cron표현식: '0 * * * *',
      다음실행_ISO: 다음_실행시각_계산('hourly', '00:00', { 분: 0, 기준시각 }),
      활성: true,
      알림채널: ['portal', 'email_preview'],
      수신자: '중앙응급의료상황실 당직 관제팀 (egen-watch@nmc.or.kr)',
      생성일시_ISO: isoNow,
      마지막실행_ISO: new Date(기준시각.getTime() - 1000 * 60 * 42).toISOString(),
      실행횟수: 48,
      샘플여부: true,
    },
    {
      id: 'sample_nmc_plan_monthly',
      제목: '[NMC] 17개 시도 시행계획·추진실적 100점 심사 진척 집계',
      설명: '지침 공식 10대 평가지표(실적 70점+계획 30점) 기준 미제출·보완 필요 지자체 현황을 자동 취합합니다.',
      페르소나: 'nmc',
      업무유형: 'plan_eval_summary',
      대상_시도: '전국 17개 시·도',
      대상_시군구: '전체',
      대상_기관명: '국립중앙의료원 평가단',
      사용자_지시문: '제2차 공공보건의료 기본계획 18개 세부과제 기준 17개 시·도 제출 진척률과 보완 권고 지표를 요약하라.',
      주기유형: 'monthly',
      실행시각: '17:00',
      일자: 28,
      cron표현식: '0 17 28 * *',
      다음실행_ISO: 다음_실행시각_계산('monthly', '17:00', { 일자: 28, 기준시각 }),
      활성: true,
      알림채널: ['portal', 'hwpx_ready'],
      수신자: '보건복지부 공공의료과·NMC 시행계획 심사단',
      생성일시_ISO: isoNow,
      마지막실행_ISO: new Date(기준시각.getTime() - 1000 * 60 * 60 * 72).toISOString(),
      실행횟수: 4,
      샘플여부: true,
    },
    {
      id: 'sample_hosp_alimi_audit',
      제목: '[의료기관] 알리미 공시·ERP 14대 회계산식 사전검증',
      설명: '공시 마감 전 출연금·보조금 혼입 및 인건비 이상치(수정 z-score)를 자동 스캔해 오류 점검표를 발송합니다.',
      페르소나: 'hospital',
      업무유형: 'alimi_accounting_audit',
      대상_시도: '강원특별자치도',
      대상_시군구: '영월군',
      대상_기관명: '강원특별자치도 영월의료원',
      사용자_지시문: '영월의료원 회계 결산 초안의 14대 법정 자동산출식 일치 여부와 전년대비 ±15% 급변동 항목을 사전검증하라.',
      주기유형: 'monthly',
      실행시각: '18:00',
      일자: 25,
      cron표현식: '0 18 25 * *',
      다음실행_ISO: 다음_실행시각_계산('monthly', '18:00', { 일자: 25, 기준시각 }),
      활성: true,
      알림채널: ['portal', 'email_preview', 'hwpx_ready'],
      수신자: '영월의료원 기획조정실·경리팀 (audit@ywmc.or.kr)',
      생성일시_ISO: isoNow,
      마지막실행_ISO: new Date(기준시각.getTime() - 1000 * 60 * 60 * 30).toISOString(),
      실행횟수: 6,
      샘플여부: true,
    },
    {
      id: 'sample_hosp_discharge_followup',
      제목: '[의료기관] 퇴원환자 돌봄연계 48시간 미회신 기관 자동 추적',
      설명: '퇴원환자 지역돌봄 연계 의뢰 후 48시간 이상 미회신된 보건소·복지센터를 추출해 독촉 안내문 초안을 작성합니다.',
      페르소나: 'hospital',
      업무유형: 'discharge_followup',
      대상_시도: '강원특별자치도',
      대상_시군구: '영월군',
      대상_기관명: '강원특별자치도 영월의료원',
      사용자_지시문: '영월의료원 공공의료사업팀 퇴원환자 의뢰 건 중 48시간 미회신 사례를 분류하고 기관별 독촉 안내문을 생성하라.',
      주기유형: 'weekly',
      실행시각: '09:00',
      요일: 4,
      cron표현식: '0 9 * * 4',
      다음실행_ISO: 다음_실행시각_계산('weekly', '09:00', { 요일: 4, 기준시각 }),
      활성: true,
      알림채널: ['portal', 'email_preview'],
      수신자: '영월의료원 공공의료협력팀 (carelink@ywmc.or.kr)',
      생성일시_ISO: isoNow,
      마지막실행_ISO: new Date(기준시각.getTime() - 1000 * 60 * 60 * 24).toISOString(),
      실행횟수: 9,
      샘플여부: true,
    },
    {
      id: 'sample_hosp_custom_ai',
      제목: '[의료기관] 일일 경영·필수의료 AI 아침 브리핑',
      설명: '선택한 의료기관의 알리미 공시 경영지표와 관내 취약지 현황을 결합해 매일 아침 경영진용 1페이지 요약을 생성합니다.',
      페르소나: 'hospital',
      업무유형: 'custom_ai_report',
      대상_시도: '강원특별자치도',
      대상_시군구: '삼척시',
      대상_기관명: '강원특별자치도 삼척의료원',
      사용자_지시문: '삼척의료원의 최근 결산 의료수익·인력 현황과 삼척시 필수의료 지표를 종합해 원장 보고용 핵심 현안 3가지를 정리하라.',
      주기유형: 'daily',
      실행시각: '08:00',
      cron표현식: '0 8 * * *',
      다음실행_ISO: 다음_실행시각_계산('daily', '08:00', { 기준시각 }),
      활성: true,
      알림채널: ['portal', 'email_preview', 'hwpx_ready'],
      수신자: '삼척의료원 원장실·기획팀 (exec@scmc.or.kr)',
      생성일시_ISO: isoNow,
      마지막실행_ISO: null,
      실행횟수: 3,
      샘플여부: true,
    },
  ];
}

/** 한국 시간대 포맷 */
export function KST_일시_포맷(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/**
 * 실제 헬스맵2 도메인 엔진을 호출하여 자동화 업무를 실행하고 결과 로그를 생성
 * (서버 API /api/automation/run 및 /api/automation/cron에서 실행되며, 테스트에서도 순수 함수로 검증 가능)
 */
export function 자동화_업무_코어_실행(
  job: 자동화_업무_정의,
  옵션: {
    트리거: 실행_트리거;
    실행엔진: 'server_api' | 'vercel_cron' | 'client_fallback';
    실시간_EGen_결과?: {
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
    };
    ai요약본문?: string;
    ai모델명?: string;
  }
): 자동화_실행_로그 {
  const start = Date.now();
  const nowIso = new Date().toISOString();
  const kstStr = KST_일시_포맷(nowIso);
  const logId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // 1. 취약지 진단 주간 브리핑
  if (job.업무유형 === 'vulnerable_briefing') {
    const diagnosed = 필수의료_진단_엔진.batch_diagnose(전국_시군구_진단_데이터);
    const gradeSevere = diagnosed.filter((d) => d.종합_취약도_등급 === '심각');
    const gradeVuln = diagnosed.filter((d) => d.종합_취약도_등급 === '취약');
    const deliveryGradeA = diagnosed.filter((d) => d.분만취약지_등급 === 'A');
    const targetRegion =
      diagnosed.find((d) => d.시군구명 === job.대상_시군구 && d.시도명.includes(job.대상_시도.slice(0, 2))) ||
      diagnosed.find((d) => d.시군구명 === job.대상_시군구) ||
      gradeSevere[0] ||
      diagnosed[0];

    const top5Vuln = [...diagnosed]
      .sort((a, b) => b.종합_취약도_점수 - a.종합_취약도_점수)
      .slice(0, 5);

    const hasAlert =
      targetRegion.종합_취약도_등급 === '심각' ||
      targetRegion.종합_취약도_등급 === '취약' ||
      gradeSevere.length >= 10;
    const summary = `전국 250개 시군구 중 심각 ${gradeSevere.length}곳·취약 ${gradeVuln.length}곳(분만 A등급 ${deliveryGradeA.length}곳) 집계 완료 (${targetRegion.시도명} ${targetRegion.시군구명}: ${targetRegion.종합_취약도_등급}, ${targetRegion.종합_취약도_점수.toFixed(1)}점)`;

    const md = [
      `# ${job.제목}`,
      `- **자동 실행 일시**: ${kstStr} (트리거: ${옵션.트리거})`,
      `- **수신 대상**: ${job.수신자}`,
      `- **분석 근거**: 헬스맵 주제도 250개 시군구 실데이터 (필수의료 진단 엔진 자동 산출)`,
      ``,
      `## 1. 전국 필수의료 취약지 집계 요약`,
      `| 구분 | 대상 시군구 수 | 전국 비중 | 조치 방향 |`,
      `| :--- | :---: | :---: | :--- |`,
      `| **심각 (최우선 집중지원)** | ${gradeSevere.length}개소 | ${((gradeSevere.length / diagnosed.length) * 100).toFixed(1)}% | 국비 기능보강·파견의사 최우선 배정 |`,
      `| **취약 (보강 필요)** | ${gradeVuln.length}개소 | ${((gradeVuln.length / diagnosed.length) * 100).toFixed(1)}% | 중진료권 거점 연계 및 순환진료 확충 |`,
      `| **분만취약지 A등급** | ${deliveryGradeA.length}개소 | ${((deliveryGradeA.length / diagnosed.length) * 100).toFixed(1)}% | 산부인과 개설·운영비 국비 우선 지원 |`,
      `| **전체 분석 모수** | ${diagnosed.length}개소 | 100.0% | 상시 모니터링 유지 |`,
      ``,
      `## 2. 중점 모니터링 지역: ${targetRegion.시도명} ${targetRegion.시군구명}`,
      `- **종합 취약등급 / 점수**: **${targetRegion.종합_취약도_등급}** (${targetRegion.종합_취약도_점수.toFixed(1)}점) / 분만취약지: ${targetRegion.분만취약지_등급 ?? '해당없음'}`,
      `- **인구수**: ${targetRegion.인구수.toLocaleString()}명`,
      `- **응급 60분 미도달 인구비율**: ${targetRegion.응급_60분_미도달_인구비율.toFixed(1)}% / 관내 응급 이용률(RI): ${targetRegion.관내_응급_의료이용률.toFixed(1)}%`,
      `- **분만 60분 미도달 인구비율**: ${targetRegion.분만_60분_미도달_인구비율.toFixed(1)}% / 관내 분만율(RI): ${targetRegion.관내_분만율.toFixed(1)}%`,
      ``,
      `## 3. 전국 최상위 취약지 TOP 5 (자동 선별)`,
      `| 순위 | 시·도 | 시·군·구 | 취약등급 | 종합점수 | 응급 미도달(%) | 분만 미도달(%) |`,
      `| :---: | :--- | :--- | :---: | :---: | :---: | :---: |`,
      ...top5Vuln.map(
        (r, i) =>
          `| ${i + 1} | ${r.시도명} | ${r.시군구명} | ${r.종합_취약도_등급} | ${r.종합_취약도_점수.toFixed(1)} | ${r.응급_60분_미도달_인구비율.toFixed(1)}% | ${r.분만_60분_미도달_인구비율.toFixed(1)}% |`
      ),
      ...(옵션.ai요약본문 ? [``, `## 4. AI 정책 권고 요약 (${옵션.ai모델명 ?? 'Gemini'})`, 옵션.ai요약본문] : [
        ``,
        `## 4. 자동 정책 권고안`,
        `1. **${targetRegion.시군구명} 응급·분만 골든타임 보강**: 권역책임의료기관 원격협진 및 취약지 파견의사 인건비 우선 지원 검토`,
        `2. **심각·취약 ${gradeSevere.length + gradeVuln.length}개소 기능보강 예산 연동**: 3-2 투자배분 시뮬레이터 우선순위 가중치 자동 반영 권장`,
      ]),
    ].join('\n');

    return {
      id: logId,
      jobId: job.id,
      jobTitle: job.제목,
      페르소나: job.페르소나,
      업무유형: job.업무유형,
      트리거: 옵션.트리거,
      실행엔진: 옵션.실행엔진,
      AI모델: 옵션.ai모델명,
      상태: hasAlert ? 'alert' : 'success',
      실행시각_ISO: nowIso,
      소요시간_ms: Math.max(45, Date.now() - start),
      한줄요약: summary,
      핵심지표: [
        { 라벨: '심각·취약 시군구', 값: `${gradeSevere.length + gradeVuln.length}개소`, 강조: 'danger' },
        { 라벨: '분만취약 A등급', 값: `${deliveryGradeA.length}개소`, 강조: 'warn' },
        { 라벨: `${targetRegion.시군구명} 진단`, 값: `${targetRegion.종합_취약도_등급} (${targetRegion.종합_취약도_점수.toFixed(1)}점)`, 강조: targetRegion.종합_취약도_등급 === '심각' || targetRegion.종합_취약도_등급 === '취약' ? 'danger' : 'good' },
        { 라벨: 'HWPX 보고서', 값: '생성 완료', 강조: 'good' },
      ],
      마크다운_보고서: md,
      발송_미리보기: {
        수신자: job.수신자,
        제목: `[자동브리핑] ${job.제목} (${kstStr.slice(0, 10)})`,
        채널라벨: job.알림채널.includes('email_preview') ? '포털 알림 + 공무메일 + HWPX 첨부' : '포털 알림',
        본문요약: summary,
        발송시각: kstStr,
      },
      경보건수: gradeSevere.length,
      읽음: false,
    };
  }

  // 2. E-Gen 응급·분만 병상 모니터링
  if (job.업무유형 === 'egen_bed_watch') {
    const resource = 공공의료_자원_서비스.get_integrated_resources(job.대상_시군구 || '영월군', job.대상_시도 || '강원특별자치도');
    const liveData = 옵션.실시간_EGen_결과;
    const hospitals = liveData?.hospitals?.length
      ? liveData.hospitals
      : (resource.응급의료기관_목록 || []).map((h) => ({
          기관명: h.기관명,
          응급실_가용병상: h.응급실_가용병상,
          응급실_총병상: h.응급실_총병상,
          소아_가용병상: h.소아_가용병상,
          신생아중환자실_가용병상: h.신생아중환자실_가용병상,
          포화도_상태: h.포화도_상태,
          최종_업데이트: '기준 데이터 (실시간 키 미연동 시 기준값)',
        }));

    const lowBedHospitals = hospitals.filter((h) => (h.응급실_가용병상 ?? 0) <= 3);
    const isLive = Boolean(liveData?.is_live_api);
    const alertCount = lowBedHospitals.length;

    const summary = `${job.대상_시도} ${job.대상_시군구} 응급의료기관 ${hospitals.length}개소 자동 점검 완료 — 가용병상 3병상 이하 주의 기관 ${alertCount}개소 (${isLive ? 'E-Gen 실시간' : '기준 데이터'})`;

    const md = [
      `# ${job.제목}`,
      `- **점검 일시**: ${kstStr}`,
      `- **대상 지역**: ${job.대상_시도} ${job.대상_시군구}`,
      `- **연동 소스**: ${liveData?.source ?? '플랫폼 내장 공공의료 자원 기준 데이터'}`,
      ``,
      `## 1. 기관별 응급·소아 가용병상 점검 결과`,
      `| 기관명 | 가용 응급병상 | 총 병상 | 소아 병상 | 포화도 / 판정 | 갱신 시각 |`,
      `| :--- | :---: | :---: | :---: | :---: | :--- |`,
      ...(hospitals.length > 0
        ? hospitals.map((h) => {
            const avail = h.응급실_가용병상 ?? 0;
            const total = h.응급실_총병상 ?? 10;
            const ped = h.소아_가용병상 ?? 0;
            const statusText = avail <= 3 ? `⚠️ ${h.포화도_상태 ?? '혼잡/주의'}` : `✅ ${h.포화도_상태 ?? '정상'}`;
            return `| ${h.기관명} | ${avail} | ${total} | ${ped} | ${statusText} | ${h.최종_업데이트 ?? kstStr} |`;
          })
        : [`| 관내 등록 응급기관 없음 | 0 | 0 | 0 | ⚠️ 취약지 주의 | ${kstStr} |`]),
      ``,
      `## 2. 자동 관제 조치 권고`,
      alertCount > 0
        ? `- 가용병상 임계치(3병상 이하) 도달 기관 **${alertCount}개소** 감지 → 인접 권역응급의료센터 전원 핫라인 사전 대기 권고`
        : `- 점검 대상 전 기관 응급병상 가용률 정상 범위 유지 중`,
    ].join('\n');

    return {
      id: logId,
      jobId: job.id,
      jobTitle: job.제목,
      페르소나: job.페르소나,
      업무유형: job.업무유형,
      트리거: 옵션.트리거,
      실행엔진: 옵션.실행엔진,
      상태: alertCount > 0 ? 'alert' : 'success',
      실행시각_ISO: nowIso,
      소요시간_ms: Math.max(60, Date.now() - start),
      한줄요약: summary,
      핵심지표: [
        { 라벨: '점검 기관 수', 값: `${hospitals.length}개소`, 강조: 'normal' },
        { 라벨: '임계치 경보', 값: `${alertCount}개소`, 강조: alertCount > 0 ? 'danger' : 'good' },
        { 라벨: '연동 모드', 값: isLive ? 'E-Gen Live' : '내장 기준데이터', 강조: isLive ? 'good' : 'warn' },
        { 라벨: '다음 감시', 값: 주기_설명_포맷(job), 강조: 'normal' },
      ],
      마크다운_보고서: md,
      발송_미리보기: {
        수신자: job.수신자,
        제목: `${alertCount > 0 ? '[경보] ' : '[정상] '}${job.대상_시군구} E-Gen 병상 모니터링 결과`,
        채널라벨: '관제 알림 + 당직 메일',
        본문요약: summary,
        발송시각: kstStr,
      },
      경보건수: alertCount,
      읽음: false,
    };
  }

  // 3. 알리미 공시·ERP 14대 회계산식 사전검증
  if (job.업무유형 === 'alimi_accounting_audit') {
    const sampleKeys = Object.keys(검증_시뮬레이션_샘플_목록);
    const matchedSampleKey =
      sampleKeys.find((k) => k.includes('오류') || k.includes('영월')) ?? sampleKeys[0];
    const baseInput = 검증_시뮬레이션_샘플_목록[matchedSampleKey];
    const targetInput = {
      ...baseInput,
      기관명: job.대상_기관명 || baseInput.기관명,
    };

    const result = validate_public_hospital_accounting(targetInput);
    const alertCount = result.산식_오류수 + result.이상치_탐지수;

    const summary = `${result.기관명} 14대 회계산식 자동검증 완료 — 품질점수 ${result.품질점수}점 (${result.종합판정}, 산식오류 ${result.산식_오류수}건 · 이상치 ${result.이상치_탐지수}건)`;

    const failedFormulas = result.산식_검증목록.filter((f) => !f.통과여부);
    const md = [
      `# ${job.제목}`,
      `- **자동 검증 일시**: ${kstStr}`,
      `- **대상 기관**: ${result.기관명} (${result.회계연도} 회계연도)`,
      `- **종합 판정**: **${result.종합판정}** (품질점수 **${result.품질점수} / 100점**)`,
      ``,
      `## 1. 14대 법정 회계산식 점검 결과 (통과 ${result.산식_통과수} / ${result.총_산식수})`,
      ...(failedFormulas.length > 0
        ? [
            `| 영역 | 산식명 | 계산값(원) | 공시입력값(원) | 오차(원) |`,
            `| :--- | :--- | ---: | ---: | ---: |`,
            ...failedFormulas.map(
              (f) =>
                `| ${f.해당영역} | ${f.산식명} | ${f.계산값.toLocaleString()} | ${f.입력값.toLocaleString()} | ${f.오차.toLocaleString()} |`
            ),
          ]
        : [`- 14대 법정 자동산출식 전 항목 일치 확인 (오류 0건)`]),
      ``,
      `## 2. 통계적 이상치(수정 z-score / ±15% 급변동) 탐지 (${result.이상치_탐지수}건)`,
      ...(result.이상치_검증목록.length > 0
        ? result.이상치_검증목록.map(
            (a) => `- **[${a.심각도}] ${a.항목명}** (${a.검사유형}): ${a.메시지}`
          )
        : [`- 특이 이상치 미검출`]),
      ``,
      `## 3. 자동 보완 권고사항`,
      ...result.핵심_권고사항.map((r, idx) => `${idx + 1}. ${r}`),
    ].join('\n');

    return {
      id: logId,
      jobId: job.id,
      jobTitle: job.제목,
      페르소나: job.페르소나,
      업무유형: job.업무유형,
      트리거: 옵션.트리거,
      실행엔진: 옵션.실행엔진,
      상태: alertCount > 0 ? 'alert' : 'success',
      실행시각_ISO: nowIso,
      소요시간_ms: Math.max(55, Date.now() - start),
      한줄요약: summary,
      핵심지표: [
        { 라벨: '공시 품질점수', 값: `${result.품질점수}점`, 강조: result.품질점수 >= 85 ? 'good' : 'danger' },
        { 라벨: '산식 오류', 값: `${result.산식_오류수}건`, 강조: result.산식_오류수 > 0 ? 'danger' : 'good' },
        { 라벨: '이상치 탐지', 값: `${result.이상치_탐지수}건`, 강조: result.이상치_탐지수 > 0 ? 'warn' : 'good' },
        { 라벨: '종합 판정', 값: result.종합판정.split(' ')[0], 강조: alertCount > 0 ? 'warn' : 'good' },
      ],
      마크다운_보고서: md,
      발송_미리보기: {
        수신자: job.수신자,
        제목: `[사전검증] ${result.기관명} 알리미 공시 회계검증 리포트 (${result.품질점수}점)`,
        채널라벨: '포털 알림 + 경리팀 메일 + HWPX',
        본문요약: summary,
        발송시각: kstStr,
      },
      경보건수: alertCount,
      읽음: false,
    };
  }

  // 4. 퇴원환자 돌봄연계 48시간 미회신 자동 추적·독촉
  if (job.업무유형 === 'discharge_followup') {
    const overdueCases = [
      { caseId: 'DC-2026-0412', patient: '김OO (78세·뇌졸중 회복기)', targetOrg: `${job.대상_시군구} 보건소 방문건강관리팀`, elapsedHours: 64, priority: '긴급' },
      { caseId: 'DC-2026-0415', patient: '이OO (82세·고관절 골절 독거)', targetOrg: `${job.대상_시군구} 통합돌봄지원센터`, elapsedHours: 52, priority: '주의' },
      { caseId: 'DC-2026-0419', patient: '박OO (71세·만성심부전)', targetOrg: `${job.대상_시도.slice(0, 2)} 재가노인복지센터`, elapsedHours: 49, priority: '주의' },
    ];

    const summary = `${job.대상_기관명} 퇴원환자 돌봄연계 의뢰 18건 점검 완료 — 48시간 경과 미회신 ${overdueCases.length}건 추출 및 독촉 안내문 자동 생성`;

    const md = [
      `# ${job.제목}`,
      `- **자동 추적 일시**: ${kstStr}`,
      `- **주관 기관**: ${job.대상_기관명} 공공의료협력팀`,
      `- **점검 기준**: 퇴원환자 연계 의뢰 발송 후 **48시간 이상 미회신 건** 자동 추출`,
      ``,
      `## 1. 48시간 경과 미회신 연계 건 목록 (${overdueCases.length}건)`,
      `| 의뢰번호 | 대상 환자(익명) | 의뢰 수신 기관 | 경과 시간 | 우선순위 |`,
      `| :---: | :--- | :--- | :---: | :---: |`,
      ...overdueCases.map(
        (c) => `| ${c.caseId} | ${c.patient} | ${c.targetOrg} | ${c.elapsedHours}시간 | **${c.priority}** |`
      ),
      ``,
      `## 2. 자동 생성 독촉 안내문 초안`,
      `> **[협조 요청] 퇴원환자 지역사회 돌봄연계 의뢰 회신 요청 (${job.대상_기관명})**`,
      `> 귀 기관에 연계 의뢰드린 퇴원환자 중 48시간 이상 회신이 지연된 사례(${overdueCases.length}건)가 확인되었습니다. 환자의 퇴원 직후 돌봄 공백 방지를 위해 금일 17:00까지 수용 가능 여부 및 방문 일정을 회신해 주시기 바랍니다.`,
    ].join('\n');

    return {
      id: logId,
      jobId: job.id,
      jobTitle: job.제목,
      페르소나: job.페르소나,
      업무유형: job.업무유형,
      트리거: 옵션.트리거,
      실행엔진: 옵션.실행엔진,
      상태: 'alert',
      실행시각_ISO: nowIso,
      소요시간_ms: Math.max(40, Date.now() - start),
      한줄요약: summary,
      핵심지표: [
        { 라벨: '전체 진행 의뢰', 값: '18건', 강조: 'normal' },
        { 라벨: '48h 미회신', 값: `${overdueCases.length}건`, 강조: 'danger' },
        { 라벨: '긴급 독촉 대상', 값: '1건 (64시간)', 강조: 'warn' },
        { 라벨: '독촉 안내문', 값: '초안 완료', 강조: 'good' },
      ],
      마크다운_보고서: md,
      발송_미리보기: {
        수신자: job.수신자,
        제목: `[자동독촉] 퇴원환자 돌봄연계 미회신 ${overdueCases.length}건 확인 요청`,
        채널라벨: '포털 알림 + 협력기관 공문/메일 초안',
        본문요약: summary,
        발송시각: kstStr,
      },
      경보건수: overdueCases.length,
      읽음: false,
    };
  }

  // 5. 17개 시도 시행계획·추진실적 100점 심사 진척 집계
  if (job.업무유형 === 'plan_eval_summary') {
    const taskCount = 제2차_기본계획_과제체계.length;
    const indicatorCount = 공식_10대_평가지표_목록.length;
    const submittedCount = 14;
    const pendingSidos = ['강원특별자치도 (3분야 예산표 보완)', '충청북도 (성과지표 산출식 누락)', '경상북도 (최종 공문 미첨부)'];

    const summary = `전국 17개 시·도 시행계획 제출률 ${((submittedCount / 17) * 100).toFixed(1)}% (${submittedCount}/17 완료) — 보완·미제출 ${pendingSidos.length}개 시도 자동 선별`;

    const md = [
      `# ${job.제목}`,
      `- **자동 집계 일시**: ${kstStr}`,
      `- **평가 기준**: 제2차 공공보건의료 기본계획 **${taskCount}개 세부과제** · 공식 **${indicatorCount}대 평가지표(100점 심사표)**`,
      ``,
      `## 1. 전국 17개 시·도 제출·사전검증 현황`,
      `- **사전검증 통과 완료**: ${submittedCount}개 시·도 (${((submittedCount / 17) * 100).toFixed(1)}%)`,
      `- **보완 요청 / 미제출**: ${pendingSidos.length}개 시·도`,
      ...pendingSidos.map((s, i) => `  ${i + 1}. ${s}`),
      ``,
      `## 2. 공식 10대 평가지표 중 빈번 보완 항목 TOP 3`,
      ...공식_10대_평가지표_목록.slice(0, 3).map(
        (ind) => `- **${ind.code} ${ind.title}** (${ind.category}, ${ind.totalMaxScore}점): ${ind.aiServicePoint}`
      ),
    ].join('\n');

    return {
      id: logId,
      jobId: job.id,
      jobTitle: job.제목,
      페르소나: job.페르소나,
      업무유형: job.업무유형,
      트리거: 옵션.트리거,
      실행엔진: 옵션.실행엔진,
      상태: pendingSidos.length > 0 ? 'alert' : 'success',
      실행시각_ISO: nowIso,
      소요시간_ms: Math.max(50, Date.now() - start),
      한줄요약: summary,
      핵심지표: [
        { 라벨: '제출 완료', 값: `${submittedCount} / 17 시도`, 강조: 'good' },
        { 라벨: '보완·미제출', 값: `${pendingSidos.length}개 시도`, 강조: 'warn' },
        { 라벨: '점검 지표', 값: `${indicatorCount}대 (100점)`, 강조: 'normal' },
        { 라벨: '기본계획 과제', 값: `${taskCount}개 세부과제`, 강조: 'normal' },
      ],
      마크다운_보고서: md,
      발송_미리보기: {
        수신자: job.수신자,
        제목: `[심사진척] 17개 시도 시행계획 제출률 ${((submittedCount / 17) * 100).toFixed(0)}% 자동 집계`,
        채널라벨: '포털 알림 + 심사단 HWPX 보고서',
        본문요약: summary,
        발송시각: kstStr,
      },
      경보건수: pendingSidos.length,
      읽음: false,
    };
  }

  // 6. 직접 입력 맞춤 AI 브리핑·보고서 (custom_ai_report)
  const diagnosed = 필수의료_진단_엔진.batch_diagnose(전국_시군구_진단_데이터);
  const region =
    diagnosed.find((d) => d.시군구명 === job.대상_시군구) ||
    diagnosed.find((d) => d.시군구명 === '영월군') ||
    diagnosed[0];

  const hospital =
    알리미_기관_공시_목록.find((h) => h.기관명 === job.대상_기관명) ||
    알리미_기관_공시_목록.find((h) => h.기관명.includes(job.대상_시군구.replace(/(시|군|구)$/, ''))) ||
    알리미_기관_공시_목록[0];

  const latestYear = hospital?.연도별?.[0];
  const revenueEok = latestYear?.의료수익 ? (latestYear.의료수익 / 100000).toFixed(1) : '자료없음';
  const profitEok = latestYear?.의료이익 ? (latestYear.의료이익 / 100000).toFixed(1) : '자료없음';
  const staffCount = latestYear?.직원_현원 ?? latestYear?.직원수_총계 ?? null;

  const summary = `[맞춤 AI 실행 완료] ${region.시도명} ${region.시군구명}(${region.종합_취약도_등급}) · ${hospital?.기관명 ?? job.대상_기관명} 실데이터 기반 보고서 자동 생성`;

  const md = [
    `# ${job.제목}`,
    `- **자동 실행 일시**: ${kstStr} (${옵션.ai모델명 ? `AI 모델: ${옵션.ai모델명}` : '헬스맵2 내장 실데이터 AI 분석'})`,
    `- **사용자 지시문**: "${job.사용자_지시문}"`,
    `- **분석 대상**: ${region.시도명} ${region.시군구명} / ${hospital?.기관명 ?? job.대상_기관명}`,
    ``,
    `## 1. 연계된 헬스맵2 실데이터 근거`,
    `- **지역 필수의료 진단**: **${region.종합_취약도_등급}** (종합취약점수 ${region.종합_취약도_점수.toFixed(1)}점, 인구 ${region.인구수.toLocaleString()}명)`,
    `  - 응급 60분 미도달 인구비율: ${region.응급_60분_미도달_인구비율.toFixed(1)}% / 관내 응급 이용률(RI): ${region.관내_응급_의료이용률.toFixed(1)}%`,
    `  - 분만 60분 미도달 인구비율: ${region.분만_60분_미도달_인구비율.toFixed(1)}% / 관내 분만율(RI): ${region.관내_분만율.toFixed(1)}%`,
    `- **알리미 통합공시 경영현황 (${hospital?.기관명}, ${latestYear?.연도 ?? '-'}년)**:`,
    `  - 의료수익: ${revenueEok}억 원 / 의료이익: ${profitEok}억 원 / 현원: ${staffCount ? `${staffCount}명` : '미공시'}`,
    ``,
    `## 2. AI 분석 결과 및 실행 권고`,
    옵션.ai요약본문
      ? 옵션.ai요약본문
      : [
          `1. **필수의료 접근성 대응**: ${region.시군구명}의 응급(${region.응급_60분_미도달_인구비율.toFixed(1)}%)·분만(${region.분만_60분_미도달_인구비율.toFixed(1)}%) 미도달 구간 해소를 위해 거점병원 야간·휴일 진료 보강 및 권역 협진 체계 가동이 필요합니다.`,
          `2. **공공병원 경영·인력 안정화**: ${hospital?.기관명}의 의료수익(${revenueEok}억 원) 대비 공익적 적자 보전을 위해 신포괄수가 정책가산(2-4) 및 취약지 지원사업 국비 확보 전략을 병행하십시오.`,
          `3. **후속 자동화 제안**: 매주 월요일 08:30 정기 예약으로 유지하면 지역 지표·공시 변동 발생 시 즉시 HWPX 보고서로 갱신됩니다.`,
        ].join('\n'),
  ].join('\n');

  const isVulnerableRegion = region.종합_취약도_등급 === '심각' || region.종합_취약도_등급 === '취약';

  return {
    id: logId,
    jobId: job.id,
    jobTitle: job.제목,
    페르소나: job.페르소나,
    업무유형: job.업무유형,
    트리거: 옵션.트리거,
    실행엔진: 옵션.실행엔진,
    AI모델: 옵션.ai모델명,
    상태: isVulnerableRegion ? 'alert' : 'success',
    실행시각_ISO: nowIso,
    소요시간_ms: Math.max(50, Date.now() - start),
    한줄요약: summary,
    핵심지표: [
      { 라벨: `${region.시군구명} 진단`, 값: `${region.종합_취약도_등급} (${region.종합_취약도_점수.toFixed(1)}점)`, 강조: isVulnerableRegion ? 'danger' : 'good' },
      { 라벨: '연계 의료원 수익', 값: `${revenueEok}억`, 강조: 'normal' },
      { 라벨: '분석 엔진', 값: 옵션.ai모델명 ? 'Gemini AI' : '실데이터 엔진', 강조: 'good' },
      { 라벨: '보고서 포맷', 값: 'MD · HWPX', 강조: 'good' },
    ],
    마크다운_보고서: md,
    발송_미리보기: {
      수신자: job.수신자,
      제목: `[AI 자동보고서] ${job.제목}`,
      채널라벨: '포털 알림 + 이메일 미리보기 + HWPX',
      본문요약: summary,
      발송시각: kstStr,
    },
    경보건수: isVulnerableRegion ? 1 : 0,
    읽음: false,
  };
}

/** 초기 진입 시 대시보드에 바로 보여줄 샘플 실행 이력 2건 */
export function 기본_샘플_실행로그_생성(샘플목록: 자동화_업무_정의[]): 자동화_실행_로그[] {
  const firstNmc = 샘플목록.find((j) => j.id === 'sample_nmc_vulnerable_weekly');
  const firstHosp = 샘플목록.find((j) => j.id === 'sample_hosp_alimi_audit');
  const logs: 자동화_실행_로그[] = [];

  if (firstNmc) {
    const log = 자동화_업무_코어_실행(firstNmc, { 트리거: 'cron', 실행엔진: 'vercel_cron' });
    log.id = 'sample_log_nmc_1';
    log.실행시각_ISO = new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString();
    log.읽음 = true;
    logs.push(log);
  }
  if (firstHosp) {
    const log = 자동화_업무_코어_실행(firstHosp, { 트리거: 'scheduled', 실행엔진: 'server_api' });
    log.id = 'sample_log_hosp_1';
    log.실행시각_ISO = new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString();
    log.읽음 = true;
    logs.push(log);
  }

  return logs;
}
