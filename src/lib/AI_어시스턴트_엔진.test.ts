import { describe, it, expect } from 'vitest';
import {
  의도_분류,
  대상_인식,
  미션_추천,
  내장_답변_생성,
  채팅_프롬프트_생성,
  후속_제안_생성,
  추천_프롬프트_목록,
  대화_제목_생성,
} from './AI_어시스턴트_엔진';
import { 자연어_예약_해석 } from './업무자동화_엔진';

describe('AI 어시스턴트 의도 분류', () => {
  it('시간 표현 + 실행 요청이면 예약으로 분류한다', () => {
    expect(의도_분류('매주 월요일 8시 30분에 전국 취약지 주간 브리핑을 예약해줘')).toBe('schedule');
    expect(의도_분류('30초 후에 영월의료원 알리미 공시 회계 사전검증을 실행해줘')).toBe('schedule');
    expect(의도_분류('매일 오전 9시 응급 병상 혼잡 감시')).toBe('schedule');
  });

  it('종합 보고서·원스톱 요청은 에이전트 실행으로 분류한다', () => {
    expect(의도_분류('삼척의료원 경영개선·공시 사전검증·신포괄 통합 진단 보고서를 작성해줘')).toBe('agent');
    expect(의도_분류('기능보강 공모 대응 원스톱 패키지 만들어줘')).toBe('agent');
  });

  it('일반 질문은 채팅으로 분류한다', () => {
    expect(의도_분류('영월군의 응급·분만 취약 수준과 주요 원인을 알려줘')).toBe('chat');
    expect(의도_분류('퇴원환자 지역사회 연계 사업에서 책임의료기관이 해야 할 일은?')).toBe('chat');
    expect(의도_분류('')).toBe('chat');
  });

  it('예약으로 분류된 추천 문장은 기존 스케줄러 자연어 파서로 해석된다', () => {
    const 예약 = 추천_프롬프트_목록('hospital').find((p) => p.종류 === 'schedule')!;
    const 해석 = 자연어_예약_해석(예약.입력문);
    expect(해석.주기유형).toBe('once');
    expect(해석.초후).toBe(30);
    expect(해석.업무유형).toBe('alimi_accounting_audit');
  });
});

describe('AI 어시스턴트 대상 인식', () => {
  it('시군구명을 인식하고 실데이터 진단을 붙인다', () => {
    const r = 대상_인식('진안군 필수의료 취약 현황 알려줘');
    expect(r.명시).toBe(true);
    expect(r.시군구명).toBe('진안군');
    expect(r.진단.시군구명).toBe('진안군');
  });

  it('기관명만 있어도 소재 시군구를 찾는다', () => {
    const r = 대상_인식('삼척의료원 경영 현황은?');
    expect(r.명시).toBe(true);
    expect(r.기관명).toContain('삼척');
    expect(r.시군구명).toBe('삼척시');
  });

  it('언급이 없으면 기본 시연 지역(영월군)을 쓰되 명시=false로 표시한다', () => {
    const r = 대상_인식('책임의료기관 평가 기준이 뭐야?');
    expect(r.명시).toBe(false);
    expect(r.시군구명).toBe('영월군');
  });
});

describe('AI 어시스턴트 답변 구성', () => {
  it('미션 추천은 키워드에 맞는 멀티 에이전트 프리셋을 고른다', () => {
    expect(미션_추천('삼척의료원 경영개선 보고서', 'hospital')).toBe('hospital_turnaround');
    expect(미션_추천('투자 우선순위 TOP 10', 'nmc')).toBe('nmc_investment_brief');
    expect(미션_추천('아무 말', 'nmc')).toBe('nmc_investment_brief');
    expect(미션_추천('아무 말', 'hospital')).toBe('grant_package');
  });

  it('내장 답변은 지역 실데이터와 지침 근거 번호를 담는다', () => {
    const 대상 = 대상_인식('영월군 응급 취약 수준');
    const 답 = 내장_답변_생성('영월군 응급 취약 수준', 대상, [
      { 번호: 1, 쪽_표시: '본문 16쪽', 구분: 'PART Ⅱ', 발췌: '…필수보건의료 협력사업은 응급·심뇌혈관…' },
    ]);
    expect(답).toContain('영월군');
    expect(답).toContain('[1]');
    expect(답).toContain('내장 AI 엔진');
  });

  it('근거가 전혀 없으면 다시 묻는 방법을 안내한다', () => {
    const 대상 = 대상_인식('오늘 점심 메뉴');
    expect(내장_답변_생성('오늘 점심 메뉴', 대상, [])).toContain('찾지 못했습니다');
  });

  it('Gemini 프롬프트는 수치 창작 금지 규칙과 실데이터·이력을 포함한다', () => {
    const 대상 = 대상_인식('영월군');
    const p = 채팅_프롬프트_생성('영월군 분만 현황', [{ role: 'user', content: '이전 질문' }], 대상, [], 'nmc');
    expect(p).toContain('만들지 마세요');
    expect(p).toContain('영월군');
    expect(p).toContain('이전 질문');
    expect(p).toContain('국립중앙의료원');
  });

  it('후속 제안은 에이전트·예약 버튼을 포함하고, 그 입력문은 각각 해당 의도로 분류된다', () => {
    const 대상 = 대상_인식('삼척의료원 경영');
    const 제안 = 후속_제안_생성('삼척의료원 경영 현황', 대상, 'hospital');
    const agent = 제안.find((s) => s.종류 === 'agent')!;
    const schedule = 제안.find((s) => s.종류 === 'schedule')!;
    expect(의도_분류(agent.입력문)).toBe('agent');
    expect(의도_분류(schedule.입력문)).toBe('schedule');
  });

  it('추천 프롬프트는 역할별 4종이며 표시 종류와 실제 의도 분류가 일치한다', () => {
    for (const persona of ['hospital', 'nmc'] as const) {
      const list = 추천_프롬프트_목록(persona);
      expect(list).toHaveLength(4);
      list.forEach((p) => expect(의도_분류(p.입력문), p.입력문).toBe(p.종류));
    }
  });

  it('대화 제목은 28자에서 자른다', () => {
    expect(대화_제목_생성('가'.repeat(40))).toHaveLength(29);
    expect(대화_제목_생성('  ')).toBe('새 대화');
  });
});
